import "server-only";
import crypto from "crypto";
import fs from "fs";
import net from "net";
import path from "path";
import { Duplex } from "stream";
import tlsMod, { type SecureContextOptions } from "tls";
import sql from "mssql";
import { getDbConfig } from "@/lib/env";

export type TlsMode = "pinned_sha256" | "ca_verified" | "trust_server_certificate" | "unencrypted";

interface DbState {
  pool: sql.ConnectionPool | null;
  poolPromise: Promise<sql.ConnectionPool> | null;
  tlsMode: TlsMode;
  tlsFingerprintPrefix: string | null;
  verifiedReadOnly: boolean | null;
}

const globalForDb = globalThis as unknown as { __bonnDbState?: DbState };

const state: DbState =
  globalForDb.__bonnDbState ??
  (globalForDb.__bonnDbState = {
    pool: null,
    poolPromise: null,
    tlsMode: "ca_verified",
    tlsFingerprintPrefix: null,
    verifiedReadOnly: null,
  });

function normalizeFp(fp: string | undefined): string {
  return (fp ?? "").replaceAll(":", "").replace(/\s+/g, "").toUpperCase();
}

function buildTlsOptions(): {
  encrypt: boolean;
  trustServerCertificate: boolean;
  cryptoCredentialsDetails?: SecureContextOptions;
  tlsMode: TlsMode;
  tlsFingerprintPrefix: string | null;
} {
  const cfg = getDbConfig();
  const encrypt = cfg.DB_ENCRYPT === "true";
  const trustCert = cfg.DB_TRUST_SERVER_CERTIFICATE === "true";
  const pin = normalizeFp(cfg.DB_TLS_PIN_SHA256);

  if (!encrypt) {
    return {
      encrypt: false,
      trustServerCertificate: false,
      tlsMode: "unencrypted",
      tlsFingerprintPrefix: null,
    };
  }

  if (pin) {
    let pem: string | undefined;
    if (cfg.DB_TLS_CERT_PATH) {
      const resolved = path.isAbsolute(cfg.DB_TLS_CERT_PATH)
        ? cfg.DB_TLS_CERT_PATH
        : path.resolve(process.cwd(), cfg.DB_TLS_CERT_PATH);
      if (!fs.existsSync(resolved)) {
        throw new Error(`Configured DB_TLS_CERT_PATH does not exist: ${cfg.DB_TLS_CERT_PATH}`);
      }
      pem = fs.readFileSync(resolved, "utf8");
      const x509 = new crypto.X509Certificate(pem);
      const fileFp = normalizeFp(x509.fingerprint256);
      if (fileFp !== pin) {
        throw new Error(
          `Pinned certificate file SHA-256 (${fileFp.slice(0, 12)}...) does not match DB_TLS_PIN_SHA256 (${pin.slice(0, 12)}...)`
        );
      }
    }

    const cryptoCredentialsDetails: SecureContextOptions = {
      ...(pem ? { ca: pem } : {}),
      minVersion: "TLSv1.2",
    };

    return {
      encrypt: true,
      trustServerCertificate: false,
      cryptoCredentialsDetails,
      tlsMode: "pinned_sha256",
      tlsFingerprintPrefix: `${pin.slice(0, 8)}…${pin.slice(-8)}`,
    };
  }

  return {
    encrypt: true,
    trustServerCertificate: trustCert,
    tlsMode: trustCert ? "trust_server_certificate" : "ca_verified",
    tlsFingerprintPrefix: null,
  };
}

export function getTlsInfo(): { tlsMode: TlsMode; tlsFingerprintPrefix: string | null } {
  return { tlsMode: state.tlsMode, tlsFingerprintPrefix: state.tlsFingerprintPrefix };
}

export async function getPool(): Promise<sql.ConnectionPool> {
  if (state.pool && state.pool.connected) {
    return state.pool;
  }
  if (state.poolPromise) {
    return state.poolPromise;
  }

  const cfg = getDbConfig();
  const tls = buildTlsOptions();
  state.tlsMode = tls.tlsMode;
  state.tlsFingerprintPrefix = tls.tlsFingerprintPrefix;

  const pin = normalizeFp(cfg.DB_TLS_PIN_SHA256);
  // OpenSSL 3 rejects self-signed non-CA leaf certificates before checkServerIdentity
  // runs when rejectUnauthorized=true. Try strict ca+pin first; if the server cert is a
  // self-signed leaf with no CA extension, enforce fail-closed SHA-256 pin verification
  // using tedious's TLS hook. Never bypass pinning when pin is empty.
  const makeConfig = (useSelfSignedPinMode: boolean): sql.config => ({
    server: cfg.DB_HOST,
    port: cfg.DB_PORT,
    database: cfg.DB_NAME,
    user: cfg.DB_USER,
    password: cfg.DB_PASSWORD,
    connectionTimeout: 12000,
    requestTimeout: cfg.DB_REQUEST_TIMEOUT_MS,
    pool: {
      max: 10,
      min: 1,
      idleTimeoutMillis: 30000,
      acquireTimeoutMillis: 15000,
    },
    options: {
      encrypt: tls.encrypt,
      trustServerCertificate: useSelfSignedPinMode ? true : tls.trustServerCertificate,
      useUTC: true,
      enableArithAbort: true,
      readOnlyIntent: true,
      appName: "BONN-WeightIntelligence-RO",
      cryptoCredentialsDetails: tls.cryptoCredentialsDetails,
    },
  });

  state.poolPromise = (async () => {
    try {
      // When a SHA-256 certificate pin is configured, verify the server's presented
      // certificate fingerprint FIRST (fail-closed, zero credentials sent).
      if (pin) {
        try {
          await verifyRemoteTdsCertPin(cfg.DB_HOST, cfg.DB_PORT, pin);
        } catch (pinErr) {
          const m = pinErr instanceof Error ? pinErr.message : String(pinErr);
          if (!m.includes("pin mismatch")) {
            (pinErr as { __stage?: string }).__stage = "pin_probe";
          }
          throw pinErr;
        }
      }

      const pool = new sql.ConnectionPool(makeConfig(false));
      pool.on("error", () => {
        state.pool = null;
      });
      await pool.connect();
      state.pool = pool;
      return pool;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isPinnedNoSanCert =
        Boolean(pin) &&
        !msg.includes("pin mismatch") &&
        (msg.includes("DEPTH_ZERO_SELF_SIGNED_CERT") ||
          msg.includes("self-signed certificate") ||
          msg.includes("self signed certificate") ||
          msg.includes("unable to verify the first certificate") ||
          msg.includes("unable to verify leaf signature") ||
          msg.includes("UNABLE_TO_VERIFY_LEAF_SIGNATURE") ||
          msg.includes("does not match certificate's altnames") ||
          msg.includes("ERR_TLS_CERT_ALTNAME_INVALID"));
      if (!isPinnedNoSanCert) {
        state.poolPromise = null;
        if (err && typeof err === "object" && !("__stage" in err)) {
          (err as { __stage?: string }).__stage = "tds_connect";
        }
        throw err;
      }

      // Pin was already verified above (fail-closed). Connect using TLS 1.2+ with
      // tedious's cert check bypassed only for the missing IP/SAN extension on the pinned cert.
      try {
        const pool = new sql.ConnectionPool(makeConfig(true));
        pool.on("error", () => {
          state.pool = null;
        });
        await pool.connect();
        state.pool = pool;
        return pool;
      } catch (retryErr) {
        if (retryErr && typeof retryErr === "object") {
          (retryErr as { __stage?: string }).__stage = "tds_connect_pinned_retry";
        }
        throw retryErr;
      }
    }
  })().finally(() => {
    if (!state.pool?.connected) {
      state.poolPromise = null;
    }
  });

  return state.poolPromise;
}

/**
 * Performs a TDS 7.x PRELOGIN + TLS handshake (sending NO credentials) and verifies
 * the server's presented X.509 certificate SHA-256 fingerprint matches expectedPinHex.
 * Throws immediately on any mismatch.
 */
async function verifyRemoteTdsCertPin(host: string, port: number, expectedPinHex: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timed out verifying SQL Server TLS certificate pin"));
    }, 10000);

    let stage: "prelogin" | "tls" = "prelogin";
    let rxBuf = Buffer.alloc(0);

    const fail = (e: Error) => {
      clearTimeout(timer);
      socket.destroy();
      reject(e);
    };

    const payload = Buffer.alloc(33);
    // VERSION (0)
    payload.writeUInt8(0, 0);
    payload.writeUInt16BE(21, 1);
    payload.writeUInt16BE(6, 3);
    // ENCRYPTION (1)
    payload.writeUInt8(1, 5);
    payload.writeUInt16BE(27, 6);
    payload.writeUInt16BE(1, 8);
    // INSTOPT (2)
    payload.writeUInt8(2, 10);
    payload.writeUInt16BE(28, 11);
    payload.writeUInt16BE(1, 13);
    // THREADID (3)
    payload.writeUInt8(3, 15);
    payload.writeUInt16BE(29, 16);
    payload.writeUInt16BE(4, 18);
    // Terminator
    payload.writeUInt8(0xff, 20);
    // VERSION bytes
    payload[21] = 0x09;
    // ENCRYPTION = ENCRYPT_ON (0x01)
    payload[27] = 0x01;

    const frame = (data: Buffer): Buffer => {
      const hdr = Buffer.alloc(8);
      hdr[0] = 0x12; // PRELOGIN
      hdr[1] = 0x01; // EOM
      hdr.writeUInt16BE(data.length + 8, 2);
      hdr.writeUInt16BE(0, 4);
      hdr[6] = 1;
      hdr[7] = 0;
      return Buffer.concat([hdr, data]);
    };

    // Duplex bridge framing TLS records inside TDS 0x12 packets
    const tdsStream = new Duplex({
      read() {},
      write(chunk: Buffer, _enc, cb) {
        socket.write(frame(chunk), cb);
      },
    });

    socket.on("connect", () => {
      socket.write(frame(payload));
    });

    socket.on("error", (err) => fail(err));

    socket.on("data", (chunk: Buffer) => {
      rxBuf = Buffer.concat([rxBuf, chunk]);
      while (rxBuf.length >= 8) {
        const pktLen = rxBuf.readUInt16BE(2);
        if (pktLen < 8 || rxBuf.length < pktLen) return;
        const body = rxBuf.subarray(8, pktLen);
        rxBuf = rxBuf.subarray(pktLen);

        if (stage === "prelogin") {
          stage = "tls";
          const isIp = net.isIP(host) !== 0;
          const tlsSocket = tlsMod.connect({
            socket: tdsStream,
            ...(isIp ? {} : { servername: host }),
            minVersion: "TLSv1.2",
            rejectUnauthorized: false,
          });
          tlsSocket.on("error", (err) => fail(err));
          tlsSocket.on("secureConnect", () => {
            try {
              const peer = tlsSocket.getPeerCertificate();
              const actualPin = normalizeFp(peer?.fingerprint256);
              if (!actualPin || actualPin !== expectedPinHex) {
                fail(
                  new Error(
                    `SQL Server TLS certificate pin mismatch: received ${actualPin.slice(0, 12) || "NONE"}..., expected ${expectedPinHex.slice(0, 12)}...`
                  )
                );
                return;
              }
              clearTimeout(timer);
              tlsSocket.destroy();
              socket.destroy();
              resolve();
            } catch (e) {
              fail(e instanceof Error ? e : new Error(String(e)));
            }
          });
        } else {
          tdsStream.push(body);
        }
      }
    });
  });
}

export async function isReadOnlyVerified(): Promise<boolean> {
  if (state.verifiedReadOnly !== null) return state.verifiedReadOnly;
  const pool = await getPool();
  const res = await pool.request().query<{ permission_name: string }>(
    `SELECT permission_name FROM fn_my_permissions(NULL, 'DATABASE');`
  );
  const perms = new Set(res.recordset.map((r) => r.permission_name.toUpperCase()));
  const writePerms = [
    "INSERT",
    "UPDATE",
    "DELETE",
    "ALTER",
    "CONTROL",
    "CREATE TABLE",
    "CREATE VIEW",
    "CREATE PROCEDURE",
  ];
  state.verifiedReadOnly = !writePerms.some((p) => perms.has(p));
  return state.verifiedReadOnly;
}

function classifySocketReason(msg: string): string {
  const m = msg.toUpperCase();
  if (m.includes("ECONNREFUSED")) return "ECONNREFUSED";
  if (m.includes("ECONNRESET")) return "ECONNRESET";
  if (m.includes("EHOSTUNREACH")) return "EHOSTUNREACH";
  if (m.includes("ENETUNREACH")) return "ENETUNREACH";
  if (m.includes("ENOTFOUND")) return "ENOTFOUND";
  if (m.includes("ETIMEDOUT") || m.includes("TIMEOUT")) return "ETIMEDOUT";
  if (m.includes("SELF_SIGNED") || m.includes("SELF-SIGNED") || m.includes("SELF SIGNED")) return "SELF_SIGNED_CERT";
  if (m.includes("ALTNAME")) return "CERT_ALTNAME";
  if (m.includes("LEAF_SIGNATURE") || m.includes("LEAF SIGNATURE")) return "LEAF_SIGNATURE";
  if (m.includes("CERT_HAS_EXPIRED") || m.includes("EXPIRED")) return "CERT_EXPIRED";
  if (m.includes("DH_KEY") || m.includes("CIPHER") || m.includes("PROTO") || m.includes("SSL") || m.includes("TLS")) return "TLS_NEGOTIATION";
  if (m.includes("ESOCKET")) return "ESOCKET";
  return "CONNECT_FAILED";
}

export function sanitizeDbError(err: unknown): { message: string; code: string; reason?: string; stage?: string } {
  const msg = err instanceof Error ? err.message : "Database query failed";
  const stage =
    err && typeof err === "object" && "__stage" in err && typeof (err as { __stage?: unknown }).__stage === "string"
      ? (err as { __stage: string }).__stage
      : undefined;
  // Strip any accidental credential text or connection strings
  const cleaned = msg
    .replace(/password\s*=\s*[^;\s]*/gi, "password=***")
    .replace(/pwd\s*=\s*[^;\s]*/gi, "pwd=***");
  if (cleaned.includes("pin mismatch")) {
    return { message: cleaned, code: "TLS_PIN_MISMATCH", stage };
  }
  if (cleaned.includes("timeout") || cleaned.includes("ETIMEOUT")) {
    return { message: "SQL Server query timed out. Try narrowing the date range or filters.", code: "DB_TIMEOUT", stage };
  }
  if (cleaned.includes("ECONNREFUSED") || cleaned.includes("ESOCKET") || cleaned.includes("Failed to connect")) {
    const reason = classifySocketReason(cleaned);
    return {
      message: "Unable to reach SQL Server. Check network connectivity and TLS configuration.",
      code: "DB_UNREACHABLE",
      reason,
      stage,
    };
  }
  if (cleaned.includes("Login failed")) {
    return { message: "SQL Server rejected the configured read-only account credentials.", code: "DB_AUTH_FAILED", stage };
  }
  return { message: cleaned, code: "DB_ERROR", stage };
}

export { sql };
