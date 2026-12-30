"use client";

import React from "react";
import { Drawer, StatusBadge } from "@/components/ui/primitives";
import {
  batchLabel,
  empLabel,
  fmtDurationSec,
  fmtInt,
  fmtKg,
  fmtSignedKg,
  fmtSignedPct,
  fmtWallClock,
} from "@/lib/format";
import type { TransactionRow } from "@/lib/types";

export function TransactionDrawer({
  tx,
  onClose,
}: {
  tx: TransactionRow | null;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={Boolean(tx)}
      onClose={onClose}
      title={tx ? `Transaction WgtAid ${fmtInt(tx.wgtAid)}` : "Transaction Details"}
      subtitle={tx ? `${tx.prdCode} · ${tx.prdName ?? "Unmatched product"}` : undefined}
    >
      {tx ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge tone={tx.matched ? "success" : "danger"}>
              {tx.matched ? "Matched Active F" : "Unmatched Product"}
            </StatusBadge>
            {tx.isExtremeWeight ? <StatusBadge tone="danger">Extreme Weight</StatusBadge> : null}
            {!tx.empCode ? <StatusBadge tone="warning">Blank Employee</StatusBadge> : null}
            {!tx.batch ? <StatusBadge tone="warning">Blank Batch</StatusBadge> : null}
            {tx.ingestionDelaySec > 3600 ? (
              <StatusBadge tone="warning">Delayed Upload</StatusBadge>
            ) : null}
            {tx.ingestionDelaySec < 0 ? <StatusBadge tone="warning">Clock Skew</StatusBadge> : null}
          </div>

          <div className="grid grid-cols-2 divide-x divide-y divide-border-subtle rounded-[var(--radius-card)] border border-border bg-surface-elevated">
            <DetailCell label="Actual Weight" value={fmtKg(tx.actualWeight)} mono />
            <DetailCell label="Standard Weight" value={tx.stdWeight !== null ? fmtKg(tx.stdWeight) : "No master"} mono />
            <DetailCell label="Difference" value={tx.weightDiff !== null ? fmtSignedKg(tx.weightDiff) : "—"} mono />
            <DetailCell label="Deviation %" value={tx.weightDevPct !== null ? fmtSignedPct(tx.weightDevPct) : "—"} mono />
          </div>

          <dl className="divide-y divide-border-subtle rounded-[var(--radius-card)] border border-border">
            <RowItem label="WgtAid (Identity PK)" value={String(tx.wgtAid)} mono />
            <RowItem label="Employee Code" value={empLabel(tx.empCode)} mono />
            <RowItem label="Product Code" value={tx.prdCode} mono />
            <RowItem label="Product Name" value={tx.prdName ?? "Not in active V_PrdMstB10"} />
            <RowItem label="Assignment Code" value={tx.prdAsgnCode ?? "—"} mono />
            <RowItem label="Location" value={tx.locInfo ?? "—"} mono />
            <RowItem label="Batch" value={batchLabel(tx.batch)} mono />
            <RowItem label="Transaction Type" value={tx.prdType || "—"} mono />
            <RowItem label="App Event Time (WgtCreatedOnApp)" value={fmtWallClock(tx.appTime)} mono />
            <RowItem label="DB Insert Time (WgtCreatedOn)" value={fmtWallClock(tx.dbTime)} mono />
            <RowItem label="Ingestion Delay (DB − App)" value={fmtDurationSec(tx.ingestionDelaySec)} mono />
            <RowItem
              label="Device Battery (BtryPer)"
              value={tx.batteryPct !== null ? `${tx.batteryPct}%` : "Not reported"}
              mono
            />
          </dl>

          <p className="text-[11.78px] leading-4 text-text-muted">
            Operational time analyses use <span className="font-mono">WgtCreatedOnApp</span>. Upload lag is computed
            strictly as <span className="font-mono">WgtCreatedOn − WgtCreatedOnApp</span>. No pass/fail tolerance is
            applied unless supplied by an authorized business user.
          </p>
        </div>
      ) : null}
    </Drawer>
  );
}

function DetailCell({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-[11.25px] font-medium uppercase tracking-[0.04em] text-text-muted">{label}</div>
      <div className={`mt-0.5 text-[16.07px] font-semibold text-text-primary tabular ${mono ? "font-mono" : ""}`}>
        {value}
      </div>
    </div>
  );
}

function RowItem({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2 text-[12.85px]">
      <dt className="text-text-muted shrink-0">{label}</dt>
      <dd className={`text-right text-text-primary break-words min-w-0 ${mono ? "font-mono tabular" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
