import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Info, ShieldAlert } from 'lucide-react';
import type { BatteryHealthEstimate, BatterySample, WearableDevice } from '../types/battery';
import { getHealthStatusLabel } from '../utils/batteryColors';
import { DeviceGlyph } from './DeviceGlyph';

interface HealthViewProps {
  devices: WearableDevice[];
  health: Record<string, BatteryHealthEstimate>;
  latestSamples: Record<string, BatterySample | undefined>;
}

export function HealthView({ devices, health, latestSamples }: HealthViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    devices.find((d) => d.batterySupport !== 'unavailable')?.id ?? devices[0]?.id ?? ''
  );

  const selectedDevice = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;
  const selectedHealth = selectedDevice ? health[selectedDevice.id] : null;
  const currentCharge = selectedDevice ? latestSamples[selectedDevice.id]?.overallLevel ?? null : null;

  const curveData = useMemo(() => {
    if (!selectedHealth || selectedHealth.baselineCurve.length === 0) return [];
    return selectedHealth.baselineCurve.map((pt, i) => ({
      hour: `${pt.hour}h`,
      baseline: pt.pct,
      current: selectedHealth.currentCurve[i]?.pct ?? null,
    }));
  }, [selectedHealth]);

  return (
    <div className="space-y-6">
      {/* Honest Distinction Banner */}
      <section
        className="flex items-start gap-3 rounded-2xl border p-4 text-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <div className="space-y-1">
          <div className="font-semibold text-[var(--text)]">
            Current charge percentage is never battery health
          </div>
          <p className="leading-relaxed text-[var(--text-secondary)]">
            Most Bluetooth wearables do not expose chemical State of Health (SOH) or hardware cycle counts. Every score and capacity figure below is clearly marked as a{' '}
            <strong className="text-[var(--text)]">behavioral estimate</strong> calculated from observed discharge curves, drain consistency, and charging patterns over time.
          </p>
        </div>
      </section>

      {/* Device Health Selector Grid */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Wearable health overview">
        {devices.map((dev) => {
          const h = health[dev.id];
          const meta = getHealthStatusLabel(h?.status ?? 'insufficient_data');
          const active = dev.id === selectedDevice?.id;
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => setSelectedId(dev.id)}
              className="flex flex-col rounded-2xl border p-4 text-left transition-colors hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              style={{
                backgroundColor: active ? 'var(--surface-raised)' : 'var(--surface)',
                borderColor: active ? 'var(--accent)' : 'var(--border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-muted)]">
                  <DeviceGlyph category={dev.category} className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{dev.name}</span>
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  Estimate
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-2xl font-semibold tabular-nums" style={{ color: meta.color }}>
                    {h?.estimatedScore ?? '—'}
                  </span>
                  {h?.estimatedScore !== null && h?.estimatedScore !== undefined && (
                    <span className="font-mono text-xs text-[var(--text-muted)]">/100</span>
                  )}
                </div>
                <span className="text-xs font-medium" style={{ color: meta.color }}>
                  {meta.label}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                {h?.abnormalDrainCount
                  ? `${h.abnormalDrainCount} abnormal drain event${h.abnormalDrainCount > 1 ? 's' : ''}`
                  : h?.status === 'insufficient_data'
                    ? h.capacityNote
                    : 'Consistent discharge profile'}
              </div>
            </button>
          );
        })}
      </section>

      {/* Deep Health Analysis Panel */}
      {selectedDevice && selectedHealth && (
        <section
          className="rounded-2xl border p-5 space-y-5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text)]">
                {selectedDevice.name} · Behavioral health analysis
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Current charge: {currentCharge !== null ? `${Math.round(currentCharge)}%` : 'Unavailable'} ·{' '}
                {selectedHealth.totalValidDischargeHours}h analyzed ·{' '}
                {selectedHealth.cycleEquivalentCount} equivalent discharge cycles observed
              </p>
            </div>
            <span
              className="text-xs font-semibold"
              style={{ color: getHealthStatusLabel(selectedHealth.status).color }}
            >
              {getHealthStatusLabel(selectedHealth.status).label}
            </span>
          </div>

          {selectedHealth.status === 'insufficient_data' ? (
            <div
              className="flex items-start gap-3 rounded-xl p-4 text-xs text-[var(--text-secondary)]"
              style={{ backgroundColor: 'var(--surface-raised)' }}
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bat-mid)]" aria-hidden="true" />
              <span>{selectedHealth.capacityNote}</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Est. degradation</div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text)]">
                    {selectedHealth.degradationPctEstimate !== null
                      ? `-${selectedHealth.degradationPctEstimate.toFixed(1)}%`
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Relative to early baseline
                  </div>
                </div>

                <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Discharge consistency</div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text)]">
                    {selectedHealth.dischargeConsistencyPct ?? '—'}%
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                    σ = {selectedHealth.drainStdDev ?? 0}%/hr
                  </div>
                </div>

                <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Abnormal drain events</div>
                  <div
                    className="mt-1 font-mono text-xl font-semibold tabular-nums"
                    style={{
                      color:
                        selectedHealth.abnormalDrainCount > 0 ? 'var(--bat-mid)' : 'var(--bat-high)',
                    }}
                  >
                    {selectedHealth.abnormalDrainCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Baseline {selectedHealth.baselineDrainPerHour}%/hr → {selectedHealth.recentDrainPerHour}%/hr
                  </div>
                </div>

                <div className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <div className="text-[11px] text-[var(--text-muted)]">Est. effective capacity</div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text)]">
                    {selectedHealth.estimatedEffectiveCapacityMah !== null
                      ? `${selectedHealth.estimatedEffectiveCapacityMah} mAh`
                      : 'Insufficient'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Estimate only
                  </div>
                </div>
              </div>

              {/* Baseline vs Current Curve */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Baseline vs. recent discharge curve (Estimate)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Dashed line represents earliest recorded sessions; solid line represents most recent sessions.
                </p>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={curveData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="hour" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--surface-raised)',
                          borderColor: 'var(--border-strong)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: 'var(--text)',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="baseline"
                        name="Early baseline (%)"
                        stroke="var(--text-muted)"
                        strokeDasharray="5 4"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="current"
                        name="Recent sessions (%)"
                        stroke="var(--accent)"
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Charging Behavior Summary */}
              <div
                className="rounded-xl border p-4 text-xs space-y-1.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="font-semibold text-[var(--text)]">Observed charging behavior</div>
                <p className="text-[var(--text-secondary)]">
                  {selectedHealth.chargingHabits.summary}
                </p>
                <p className="text-[var(--text-muted)]">{selectedHealth.capacityNote}</p>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
