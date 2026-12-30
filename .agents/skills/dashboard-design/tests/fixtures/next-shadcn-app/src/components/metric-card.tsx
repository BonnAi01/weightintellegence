import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  delta?: number;
  deltaPeriod?: string;
  className?: string;
}

export function MetricCard({ label, value, delta, deltaPeriod, className }: MetricCardProps) {
  const positive = (delta ?? 0) >= 0;
  return (
    <div className={cn("rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4", className)}>
      <div className="text-xs font-medium text-[var(--text-secondary)]">{label}</div>
      <div className="mt-1 text-[26px] font-semibold tabular-nums text-[var(--text-primary)]" style={{ fontVariantNumeric: "tabular-nums" }}>
        {value}
      </div>
      {delta !== undefined && (
        <div className={cn("mt-0.5 text-xs", positive ? "text-[var(--success)]" : "text-[var(--danger)]")}>
          {positive ? "+" : ""}
          {delta.toFixed(1)}% <span className="text-[var(--text-muted)]">{deltaPeriod ?? "vs last period"}</span>
        </div>
      )}
    </div>
  );
}
