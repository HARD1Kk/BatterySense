import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download, Zap } from 'lucide-react';
import type {
  BatteryHealthEstimate,
  BatterySample,
  ConsumptionSummary,
  TimeRangePreset,
  WearableDevice,
} from '../types/battery';
import {
  buildDailyBuckets,
  buildHourlyBuckets,
  extractChargingSessions,
  formatDurationCompact,
} from '../engines/consumptionEngine';
import { exportAnalyticsJson, exportBatterySamplesCsv } from '../engines/exportEngine';

interface AnalyticsViewProps {
  devices: WearableDevice[];
  samples: BatterySample[];
  summaries: Record<string, ConsumptionSummary>;
  health: Record<string, BatteryHealthEstimate>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function AnalyticsView({ devices, samples, summaries, health }: AnalyticsViewProps) {
  const supportedDevices = useMemo(
    () => devices.filter((d) => d.batterySupport !== 'unavailable'),
    [devices]
  );

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    supportedDevices[0]?.id ?? ''
  );
  const [rangePreset, setRangePreset] = useState<TimeRangePreset>('7d');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date(Date.now() - 5 * DAY_MS);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const activeDevice =
    supportedDevices.find((d) => d.id === selectedDeviceId) ?? supportedDevices[0] ?? null;

  const { startTs, endTs, rangeLabel } = useMemo(() => {
    const now = Date.now();
    if (rangePreset === '24h') {
      return { startTs: now - DAY_MS, endTs: now, rangeLabel: 'Last 24 hours' };
    }
    if (rangePreset === '7d') {
      return { startTs: now - 7 * DAY_MS, endTs: now, rangeLabel: 'Last 7 days' };
    }
    if (rangePreset === '30d') {
      return { startTs: now - 30 * DAY_MS, endTs: now, rangeLabel: 'Last 30 days' };
    }
    const s = new Date(`${customStart}T00:00:00`).getTime();
    const e = new Date(`${customEnd}T23:59:59`).getTime();
    return {
      startTs: Number.isFinite(s) ? s : now - 7 * DAY_MS,
      endTs: Number.isFinite(e) ? e : now,
      rangeLabel: `${customStart} to ${customEnd}`,
    };
  }, [rangePreset, customStart, customEnd]);

  const filteredAllSamples = useMemo(
    () => samples.filter((s) => s.timestamp >= startTs && s.timestamp <= endTs),
    [samples, startTs, endTs]
  );

  const deviceSamples = useMemo(
    () =>
      activeDevice
        ? filteredAllSamples
            .filter((s) => s.deviceId === activeDevice.id && s.overallLevel !== null)
            .sort((a, b) => a.timestamp - b.timestamp)
        : [],
    [activeDevice, filteredAllSamples]
  );

  const timeSeriesData = useMemo(
    () =>
      deviceSamples.map((s) => ({
        time:
          rangePreset === '24h'
            ? new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : new Date(s.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        overall: s.overallLevel,
        left: s.leftLevel,
        right: s.rightLevel,
        caseLevel: s.caseLevel,
        charging: s.isCharging ? 100 : null,
      })),
    [deviceSamples, rangePreset]
  );

  const hourlyData = useMemo(
    () => buildHourlyBuckets(deviceSamples).slice(-24),
    [deviceSamples]
  );

  const dailyData = useMemo(() => buildDailyBuckets(deviceSamples), [deviceSamples]);

  const chargingSessions = useMemo(
    () => (activeDevice ? extractChargingSessions(activeDevice.id, deviceSamples) : []),
    [activeDevice, deviceSamples]
  );

  const comparisonData = useMemo(
    () =>
      supportedDevices
        .map((d) => ({
          name: d.name.length > 16 ? `${d.name.slice(0, 15)}…` : d.name,
          drainPerHour: summaries[d.id]?.avgDrainPerHour ?? 0,
        }))
        .filter((d) => d.drainPerHour > 0)
        .sort((a, b) => b.drainPerHour - a.drainPerHour),
    [supportedDevices, summaries]
  );

  const tooltipStyle = {
    backgroundColor: 'var(--surface-raised)',
    borderColor: 'var(--border-strong)',
    borderRadius: '12px',
    fontSize: '12px',
    color: 'var(--text)',
  };

  return (
    <div className="space-y-6">
      {/* Controls & Export Bar */}
      <section
        className="flex flex-col gap-4 rounded-2xl border p-4 lg:flex-row lg:items-center lg:justify-between"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl p-1"
            style={{ backgroundColor: 'var(--surface-raised)' }}
            role="tablist"
            aria-label="Analytics time range"
          >
            {(['24h', '7d', '30d', 'custom'] as TimeRangePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                role="tab"
                aria-selected={rangePreset === preset}
                onClick={() => setRangePreset(preset)}
                className="min-h-[34px] rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: rangePreset === preset ? 'var(--surface)' : 'transparent',
                  color: rangePreset === preset ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {preset === '24h'
                  ? '24h'
                  : preset === '7d'
                    ? '7 days'
                    : preset === '30d'
                      ? '30 days'
                      : 'Custom'}
              </button>
            ))}
          </div>

          {rangePreset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Custom start date"
                className="min-h-[36px] rounded-lg border px-2 font-mono text-xs text-[var(--text)]"
                style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
              />
              <span className="text-[var(--text-muted)]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Custom end date"
                className="min-h-[36px] rounded-lg border px-2 font-mono text-xs text-[var(--text)]"
                style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
              />
            </div>
          )}

          <select
            value={activeDevice?.id ?? ''}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            aria-label="Select wearable for charts"
            className="min-h-[38px] rounded-xl border px-3 text-xs font-medium text-[var(--text)]"
            style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
          >
            {supportedDevices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportBatterySamplesCsv({ devices, samples: filteredAllSamples, rangeLabel })
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportAnalyticsJson({
                devices,
                samples: filteredAllSamples,
                summaries,
                health,
                rangeLabel,
              })
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </section>

      {!activeDevice ? (
        <div
          className="rounded-2xl border p-8 text-center text-sm text-[var(--text-muted)]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          Connect a supported wearable to view historical analytics.
        </div>
      ) : (
        <>
          {/* Battery % Over Time */}
          <section
            className="rounded-2xl border p-5"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[var(--text)]">
                  Battery level over time · {activeDevice.name}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeDevice.isTws
                    ? 'Overlaying Left, Right, and Charging Case telemetry'
                    : `${deviceSamples.length} recorded samples in ${rangeLabel.toLowerCase()}`}
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                {deviceSamples.length} pts
              </span>
            </div>

            {timeSeriesData.length < 2 ? (
              <div className="flex h-60 items-center justify-center text-xs text-[var(--text-muted)]">
                Not enough samples in this range.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {activeDevice.isTws ? (
                    <LineChart data={timeSeriesData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="time" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} minTickGap={28} />
                      <YAxis domain={[0, 100]} stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line type="monotone" dataKey="left" name="Left earbud (%)" stroke="var(--accent)" strokeWidth={2} dot={false} connectNulls={false} />
                      <Line type="monotone" dataKey="right" name="Right earbud (%)" stroke="var(--bat-high)" strokeWidth={2} dot={false} connectNulls={false} />
                      <Line type="monotone" dataKey="caseLevel" name="Case (%)" stroke="var(--bat-mid)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls={false} />
                    </LineChart>
                  ) : (
                    <AreaChart data={timeSeriesData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="batFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="time" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} minTickGap={28} />
                      <YAxis domain={[0, 100]} stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Area type="monotone" dataKey="overall" name="Battery (%)" stroke="var(--accent)" strokeWidth={2} fill="url(#batFill)" />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* 2-Column Charts: Hourly Drain + Daily Usage */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Consumption per hour (%/hr)
              </h3>
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Excludes charging windows and disconnect gaps
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourlyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} tickLine={false} axisLine={false} minTickGap={20} />
                    <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="drainPerHour" name="Drain %/hr" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Daily consumption &amp; runtime trend
              </h3>
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Total % consumed per day across continuous discharge windows
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="consumedPct" name="Consumed %" fill="var(--bat-mid)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Runtime Trend + Cross-Device Comparison */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Estimated full-charge runtime trend (hours)
              </h3>
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Projected 100% → 0% duration derived from each day&apos;s average drain rate
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} unit="h" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="estimatedRuntimeHours"
                      name="Est. runtime (h)"
                      stroke="var(--bat-high)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Device drain comparison (%/hr)
              </h3>
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Higher bars consume charge faster during active use
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="name" stroke="var(--chart-axis)" fontSize={11} width={110} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="drainPerHour" name="Avg %/hr" fill="var(--accent)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Charging Sessions Table */}
          <section
            className="overflow-hidden rounded-2xl border"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border)' }}
            >
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Charging sessions ({chargingSessions.length})
              </h3>
              <span className="text-xs text-[var(--text-muted)]">{activeDevice.name}</span>
            </div>
            {chargingSessions.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[var(--text-muted)]">
                No completed charging sessions recorded in this date range.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>
                      <th className="px-5 py-2.5 font-medium">Started</th>
                      <th className="px-5 py-2.5 font-medium">Range</th>
                      <th className="px-5 py-2.5 font-medium">Gain</th>
                      <th className="px-5 py-2.5 font-medium">Duration</th>
                      <th className="px-5 py-2.5 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {chargingSessions.slice(0, 12).map((session) => (
                      <tr key={session.id}>
                        <td className="px-5 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                          {new Date(session.startTime).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-[var(--text)]">
                          {session.startLevel}% → {session.endLevel}%
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-[var(--bat-high)]">
                          +{session.deltaPct}%
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                          {formatDurationCompact(session.durationMs)}
                        </td>
                        <td className="px-5 py-3 text-[var(--text-secondary)]">
                          {session.reachedFull ? (
                            <span className="inline-flex items-center gap-1" style={{ color: 'var(--bat-high)' }}>
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              Full charge
                            </span>
                          ) : (
                            'Partial top-up'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
