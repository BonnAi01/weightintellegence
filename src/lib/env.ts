import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  DB_HOST: z.string().min(1, "DB_HOST is required"),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(1433),
  DB_NAME: z.string().min(1, "DB_NAME is required"),
  DB_USER: z.string().min(1, "DB_USER is required"),
  DB_PASSWORD: z.string().min(1, "DB_PASSWORD is required"),
  DB_ENCRYPT: z.enum(["true", "false"]).default("true"),
  DB_TRUST_SERVER_CERTIFICATE: z.enum(["true", "false"]).default("false"),
  DB_TLS_PIN_SHA256: z.string().optional().default(""),
  DB_TLS_CERT_PATH: z.string().optional().default(""),
  DB_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(5000).max(120000).default(45000),
  OUTLIER_WEIGHT_THRESHOLD_KG: z.coerce.number().positive().default(5),
  DEFAULT_SESSION_GAP_MINUTES: z.coerce.number().int().min(1).max(180).default(15),
});

export type ServerDbConfig = z.infer<typeof EnvSchema>;

let cached: ServerDbConfig | null = null;

export function getDbConfig(): ServerDbConfig {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse({
    DB_HOST: process.env.DB_HOST?.trim(),
    DB_PORT: process.env.DB_PORT?.trim(),
    DB_NAME: process.env.DB_NAME?.trim(),
    DB_USER: process.env.DB_USER?.trim(),
    DB_PASSWORD: process.env.DB_PASSWORD,
    DB_ENCRYPT: (process.env.DB_ENCRYPT?.trim().toLowerCase() || "true") as "true" | "false",
    DB_TRUST_SERVER_CERTIFICATE: (
      process.env.DB_TRUST_SERVER_CERTIFICATE?.trim().toLowerCase() || "false"
    ) as "true" | "false",
    DB_TLS_PIN_SHA256: process.env.DB_TLS_PIN_SHA256?.trim().replaceAll(":", "").toUpperCase() ?? "",
    DB_TLS_CERT_PATH: process.env.DB_TLS_CERT_PATH?.trim() ?? "",
    DB_REQUEST_TIMEOUT_MS: process.env.DB_REQUEST_TIMEOUT_MS?.trim() || "45000",
    OUTLIER_WEIGHT_THRESHOLD_KG: process.env.OUTLIER_WEIGHT_THRESHOLD_KG?.trim() || "5",
    DEFAULT_SESSION_GAP_MINUTES: process.env.DEFAULT_SESSION_GAP_MINUTES?.trim() || "15",
  });

  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid database configuration in environment: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}
