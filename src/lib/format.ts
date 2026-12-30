import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const intFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const dec1Fmt = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dec3Fmt = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const signedDec3Fmt = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
  signDisplay: "always",
});
const signedPctFmt = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "always",
});
const pctFmt = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return intFmt.format(Math.round(n));
}

export function fmtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function fmtKg(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${dec3Fmt.format(n)} kg`;
}

export function fmtKgBare(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return dec3Fmt.format(n);
}

export function fmtSignedKg(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  if (Math.abs(n) < 0.0005) return "0.000 kg";
  return `${signedDec3Fmt.format(n)} kg`;
}

export function fmtSignedPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${signedPctFmt.format(n)}%`;
}

export function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${pctFmt.format(n)}%`;
}

export function fmtDec1(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return dec1Fmt.format(n);
}

/**
 * Formats SQL Server wall-clock datetime strings ("2026-12-29T15:42:22.000")
 * without shifting through the browser timezone.
 */
export function fmtWallClock(ts: string | null | undefined, includeDate = true, includeSeconds = true): string {
  if (!ts) return "—";
  const match = ts.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return ts;
  const [, y, m, d, hh, mm, ss = "00"] = match;
  const time = includeSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  if (!includeDate) return time;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mo = months[Number(m) - 1] ?? m;
  return `${Number(d)} ${mo} ${y}, ${time}`;
}

export function fmtTimeOnly(ts: string | null | undefined, includeSeconds = true): string {
  return fmtWallClock(ts, false, includeSeconds);
}

export function fmtDateOnly(ts: string | null | undefined): string {
  if (!ts) return "—";
  const match = ts.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return ts;
  const [, y, m, d] = match;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(d)} ${months[Number(m) - 1] ?? m} ${y}`;
}

export function fmtDurationSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return "—";
  const neg = sec < 0;
  const abs = Math.abs(Math.round(sec));
  let out: string;
  if (abs < 60) {
    out = `${abs}s`;
  } else if (abs < 3600) {
    const m = Math.floor(abs / 60);
    const s = abs % 60;
    out = s > 0 ? `${m}m ${s}s` : `${m}m`;
  } else if (abs < 86400) {
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    out = m > 0 ? `${h}h ${m}m` : `${h}h`;
  } else {
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    out = h > 0 ? `${d}d ${h}h` : `${d}d`;
  }
  return neg ? `-${out}` : out;
}

export function empLabel(code: string | null | undefined): string {
  const c = (code ?? "").trim();
  return c.length > 0 ? c : "Blank / Unassigned";
}

export function batchLabel(batch: string | null | undefined): string {
  const b = (batch ?? "").trim();
  return b.length > 0 ? b : "Blank Batch";
}

export function fmtDeltaPct(curr: number, prev: number | null | undefined): string | null {
  if (prev === null || prev === undefined || prev === 0 || !Number.isFinite(prev)) return null;
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  return signedPctFmt.format(pct) + "%";
}

export function todayIsoFromServer(serverTime: string | null | undefined): string {
  if (serverTime) {
    const m = serverTime.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  return new Date().toISOString().slice(0, 10);
}
