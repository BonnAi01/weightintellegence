"use client";

import React, { useState } from "react";
import { Check } from "lucide-react";
import { Button, Input, PageHeader, Panel, PanelHeader, Select } from "@/components/ui/primitives";
import { usePortal } from "@/components/providers/PortalContext";
import { KPI_DICTIONARY } from "@/lib/kpi-dictionary";
import { cn } from "@/lib/format";

const TOL_PRESETS = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

export default function SettingsPage() {
  const { settings, updateSettings } = usePortal();
  const [customTol, setCustomTol] = useState(String(settings.tolerancePercent));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const flashSaved = (msg: string) => {
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(null), 2000);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Central KPI Dictionary"
        description="Configure acceptable weight tolerance, operational shift timings, outlier handling, and live refresh cadence (saved locally in browser)."
        actions={
          savedMsg ? (
            <span className="inline-flex items-center gap-1.5 text-[12.85px] text-success-text font-medium">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> {savedMsg}
            </span>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Weight Tolerance Engine"
            description="Changes immediately recalculate Underweight, Within Range, Overweight, Deficit KG, and Excess KG everywhere."
          />
          <div className="p-4 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {TOL_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    updateSettings({ tolerancePercent: p });
                    setCustomTol(String(p));
                    flashSaved(`Tolerance set to ±${p.toFixed(1)}%`);
                  }}
                  className={cn(
                    "h-8 rounded-[var(--radius-control)] border px-3 font-mono text-[12.85px] font-medium cursor-pointer transition-colors",
                    Math.abs(settings.tolerancePercent - p) < 0.001
                      ? "border-accent bg-accent text-white"
                      : "border-border bg-surface-elevated text-text-secondary hover:bg-surface-hover"
                  )}
                >
                  ±{p.toFixed(1)}%
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2">
              <label className="flex flex-col gap-1 text-[12.32px] text-text-muted">
                Custom Tolerance (%)
                <Input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="50"
                  value={customTol}
                  onChange={(e) => setCustomTol(e.target.value)}
                  className="w-32 font-mono"
                />
              </label>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  const val = Number(customTol);
                  if (Number.isFinite(val) && val > 0 && val <= 50) {
                    updateSettings({ tolerancePercent: val });
                    flashSaved(`Custom tolerance ±${val}% saved`);
                  }
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Shift Boundaries & Telemetry Defaults"
            description="Confirm Morning/Night boundaries with plant operations before relying on official shift rankings."
          />
          <div className="p-4 grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1 text-[12.32px] text-text-muted">
              Morning Shift Start (IST)
              <Input
                type="time"
                value={settings.morningStart}
                onChange={(e) => {
                  updateSettings({ morningStart: e.target.value });
                  flashSaved("Morning shift updated");
                }}
                className="font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12.32px] text-text-muted">
              Night Shift Start (IST)
              <Input
                type="time"
                value={settings.nightStart}
                onChange={(e) => {
                  updateSettings({ nightStart: e.target.value });
                  flashSaved("Night shift updated");
                }}
                className="font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12.32px] text-text-muted">
              Live Polling Interval
              <Select
                value={settings.refreshSeconds}
                onChange={(e) => {
                  updateSettings({ refreshSeconds: Number(e.target.value) });
                  flashSaved("Refresh interval updated");
                }}
              >
                <option value={3}>3 seconds</option>
                <option value={4}>4 seconds (default)</option>
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={30}>30 seconds</option>
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-[12.32px] text-text-muted">
              Extreme Spikes (≥ 5 kg)
              <Select
                value={settings.excludeOutliers ? "exclude" : "include"}
                onChange={(e) => {
                  updateSettings({ excludeOutliers: e.target.value === "exclude" });
                  flashSaved("Outlier policy updated");
                }}
              >
                <option value="exclude">Exclude from avg & impact (recommended)</option>
                <option value="include">Include raw spikes</option>
              </Select>
            </label>
          </div>
        </Panel>
      </div>

      {/* Central KPI Dictionary */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Central KPI Dictionary (Phase 14)"
          description="Single source of truth for formulas, units, levels, and validation rules across every screen"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.85px]">
            <thead className="bg-surface-elevated border-b border-border text-[11.78px] font-medium text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-2">KPI Name</th>
                <th scope="col" className="px-2 py-2">Level</th>
                <th scope="col" className="px-2 py-2">Unit</th>
                <th scope="col" className="px-2 py-2">SQL Calculation</th>
                <th scope="col" className="px-4 py-2">Business Meaning & Validation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {KPI_DICTIONARY.map((kpi) => (
                <tr key={kpi.id} className="hover:bg-surface-hover align-top">
                  <td className="px-4 py-2 font-medium text-text-primary whitespace-nowrap">{kpi.name}</td>
                  <td className="px-2 py-2 text-text-secondary whitespace-nowrap">{kpi.level}</td>
                  <td className="px-2 py-2 font-mono text-text-muted whitespace-nowrap">{kpi.unit}</td>
                  <td className="px-2 py-2 font-mono text-[11.78px] text-accent-text">{kpi.sqlFormula}</td>
                  <td className="px-4 py-2 text-text-secondary">
                    <div>{kpi.meaning}</div>
                    <div className="text-[11.78px] text-text-muted mt-0.5">{kpi.validation}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
