import {
  AlertTriangle,
  BluetoothSearching,
  Pause,
  Play,
  SlidersHorizontal,
  Zap,
  ShieldAlert,
  Cpu,
} from 'lucide-react';
import type {
  AlertEvent,
  BatterySample,
  ConsumptionSummary,
  WearableDevice,
} from '../types/battery';
import { formatDurationCompact, formatRelativeTime } from '../engines/consumptionEngine';
import { getBatteryTone, getCategoryLabel } from '../utils/batteryColors';
import { BatteryBar, BatteryRing } from './BatteryRing';
import { DeviceGlyph } from './DeviceGlyph';

interface DashboardViewProps {
  devices: WearableDevice[];
  latestSamples: Record<string, BatterySample | undefined>;
  summaries: Record<string, ConsumptionSummary>;
  unreadAlerts: AlertEvent[];
  simulationRunning: boolean;
  hasRealBleDevice: boolean;
  webBtSupported: boolean;
  isScanningBle: boolean;
  onToggleSimulation: () => void;
  onScanRealBle: () => void;
  onSelectDevice: (device: WearableDevice) => void;
  onInspectGatt: (device: WearableDevice) => void;
  onOpenAlerts: () => void;
  onOpenSimulator: (device: WearableDevice) => void;
}

export function DashboardView({
  devices,
  latestSamples,
  summaries,
  unreadAlerts,
  simulationRunning,
  hasRealBleDevice,
  webBtSupported,
  isScanningBle,
  onToggleSimulation,
  onScanRealBle,
  onSelectDevice,
  onInspectGatt,
  onOpenAlerts,
  onOpenSimulator,
}: DashboardViewProps) {
  const connected = devices.filter((d) => d.connectionState === 'connected');
  const monitoredLevels = connected
    .map((d) => latestSamples[d.id]?.overallLevel ?? null)
    .filter((v): v is number => v !== null);
  const avgFleetPct =
    monitoredLevels.length > 0
      ? Math.round(monitoredLevels.reduce((a, b) => a + b, 0) / monitoredLevels.length)
      : null;

  const drainingSummaries = connected
    .map((d) => ({ device: d, summary: summaries[d.id] }))
    .filter((x) => x.summary?.hasSufficientData && x.summary.avgDrainPerHour !== null)
    .sort((a, b) => (b.summary.avgDrainPerHour ?? 0) - (a.summary.avgDrainPerHour ?? 0));

  const fastestDrain = drainingSummaries[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Honest Mode Banner + Quick Actions */}
      <section
        className="flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Monitoring mode and Bluetooth controls"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <span>{hasRealBleDevice ? 'Hybrid Mode Active' : 'Simulation Mode'}</span>
            <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              {hasRealBleDevice
                ? 'Live Web Bluetooth GATT + simulated wearables'
                : 'Sample wearables loaded so telemetry & charts are immediately testable'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            All battery readings are processed locally. Classic HFP and vendor protocols require the native Android build.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSimulation}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            {simulationRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause Sim
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume Sim
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onScanRealBle}
            disabled={isScanningBle}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            title={
              webBtSupported
                ? 'Pair a real BLE Battery Service (0x180F) device'
                : 'Web Bluetooth requires Chromium over HTTPS'
            }
          >
            <BluetoothSearching className="h-3.5 w-3.5" aria-hidden="true" />
            {isScanningBle ? 'Scanning…' : 'Connect Bluetooth'}
          </button>
        </div>
      </section>

      {/* 4-column Fleet Telemetry Strip */}
      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
        aria-label="Fleet summary metrics"
      >
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs text-[var(--text-muted)]">Connected wearables</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text)]">
              {connected.length}
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">/ {devices.length}</span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {connected.filter((d) => d.batterySupport !== 'unavailable').length} monitored
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs text-[var(--text-muted)]">Average fleet charge</div>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              className="font-mono text-2xl font-semibold tabular-nums"
              style={{ color: avgFleetPct !== null ? getBatteryTone(avgFleetPct).cssColor : 'var(--text-muted)' }}
            >
              {avgFleetPct !== null ? avgFleetPct : '—'}
            </span>
            {avgFleetPct !== null && (
              <span className="font-mono text-xs text-[var(--text-muted)]">%</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {avgFleetPct !== null ? `${getBatteryTone(avgFleetPct).label} level` : 'No readings'}
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs text-[var(--text-muted)]">Highest drain rate</div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text)]">
              {fastestDrain?.summary.avgDrainPerHour?.toFixed(1) ?? '—'}
            </span>
            {fastestDrain && (
              <span className="font-mono text-xs text-[var(--text-muted)]">%/hr</span>
            )}
          </div>
          <div className="mt-1 truncate text-xs text-[var(--text-secondary)]">
            {fastestDrain ? fastestDrain.device.name : 'Insufficient data'}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAlerts}
          className="rounded-2xl border p-4 text-left transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs text-[var(--text-muted)]">Active alerts</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className="font-mono text-2xl font-semibold tabular-nums"
              style={{
                color: unreadAlerts.length > 0 ? 'var(--bat-mid)' : 'var(--text)',
              }}
            >
              {unreadAlerts.length}
            </span>
            <span className="text-xs text-[var(--text-muted)]">unread</span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {unreadAlerts.length > 0 ? 'Tap to review alerts' : 'All rules quiet'}
          </div>
        </button>
      </section>

      {/* Main Device Cards Grid */}
      <section className="space-y-3" aria-label="Connected wearable devices">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text)]">
              Connected wearables
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Green 70–100% Good · Amber 30–69% Moderate · Red below 30% Low / Critical
            </p>
          </div>
        </div>

        {devices.length === 0 ? (
          <div
            className="rounded-2xl border p-8 text-center"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <p className="text-sm font-medium text-[var(--text)]">No paired wearables yet</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Connect a BLE device or enable Simulation Mode to inspect battery telemetry.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {devices.map((device) => {
              const sample = latestSamples[device.id];
              const summary = summaries[device.id];
              const isUnsupported = device.batterySupport === 'unavailable';
              const isDisconnected = device.connectionState !== 'connected';
              const overall = isUnsupported ? null : sample?.overallLevel ?? null;
              const tone = getBatteryTone(overall);

              return (
                <article
                  key={device.id}
                  className="flex flex-col rounded-2xl border p-5 transition-colors hover:border-[var(--border-strong)]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <DeviceGlyph category={device.category} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {device.brand ? `${device.brand}` : getCategoryLabel(device.category)}
                          {device.model ? ` · ${device.model}` : ''}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-base font-semibold text-[var(--text)]">
                        {device.name}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span>
                          {device.connectionState === 'connected'
                            ? 'Connected'
                            : device.connectionState === 'connecting'
                              ? 'Connecting'
                              : 'Disconnected'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{device.source === 'simulated' ? 'Simulated' : 'Web BLE'}</span>
                      </div>
                    </div>

                    <BatteryRing
                      level={overall}
                      size={74}
                      strokeWidth={6}
                      isCharging={Boolean(sample?.isCharging)}
                      label={device.name}
                    />
                  </div>

                  {/* Unsupported State */}
                  {isUnsupported ? (
                    <div
                      className="mt-4 flex-1 rounded-xl p-3.5 text-xs"
                      style={{ backgroundColor: 'var(--surface-raised)' }}
                    >
                      <div className="flex items-center gap-2 font-medium text-[var(--text)]">
                        <ShieldAlert className="h-4 w-4 text-[var(--bat-mid)] shrink-0" aria-hidden="true" />
                        Battery monitoring unavailable
                      </div>
                      <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                        {device.unavailableReason}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 flex-1 space-y-4">
                      {/* Semantic status line (non-hue-only) */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium" style={{ color: tone.cssColor }}>
                          {sample?.isCharging ? 'Charging' : tone.label}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-muted)]">
                          Updated {formatRelativeTime(sample?.timestamp ?? device.lastUpdatedAt)}
                        </span>
                      </div>

                      {/* TWS Separate Left / Right / Case */}
                      {device.isTws && (
                        <div
                          className="grid grid-cols-3 gap-3 rounded-xl p-3"
                          style={{ backgroundColor: 'var(--surface-raised)' }}
                        >
                          {[
                            {
                              label: 'Left',
                              val: sample?.leftLevel ?? null,
                              chg: Boolean(sample?.isLeftCharging),
                            },
                            {
                              label: 'Right',
                              val: sample?.rightLevel ?? null,
                              chg: Boolean(sample?.isRightCharging),
                            },
                            {
                              label: 'Case',
                              val: sample?.caseLevel ?? null,
                              chg: Boolean(sample?.isCaseCharging),
                            },
                          ].map((cell) => {
                            const cTone = getBatteryTone(cell.val);
                            return (
                              <div key={cell.label} className="space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                                  <span>{cell.label}</span>
                                  {cell.chg && (
                                    <Zap
                                      className="h-3 w-3 fill-current"
                                      style={{ color: 'var(--bat-high)' }}
                                      aria-label={`${cell.label} charging`}
                                    />
                                  )}
                                </div>
                                <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text)]">
                                  {cell.val !== null ? `${Math.round(cell.val)}%` : '—'}
                                </div>
                                <BatteryBar level={cell.val} height={4} isCharging={cell.chg} />
                                <div className="text-[10px]" style={{ color: cTone.cssColor }}>
                                  {cell.chg ? 'Charging' : cTone.label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Key consumption metrics */}
                      <div
                        className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3.5 text-xs"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <div>
                          <div className="text-[var(--text-muted)]">Consumption rate</div>
                          <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[var(--text)]">
                            {summary?.hasSufficientData && summary.avgDrainPerHour !== null
                              ? `${summary.avgDrainPerHour.toFixed(1)}%/hr`
                              : 'Insufficient data'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--text-muted)]">Est. remaining</div>
                          <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[var(--text)]">
                            {sample?.isCharging
                              ? 'Charging'
                              : summary?.hasSufficientData && summary.estimatedRemainingMs
                                ? formatDurationCompact(summary.estimatedRemainingMs)
                                : '—'}
                          </div>
                        </div>
                      </div>

                      {!isDisconnected && !summary?.hasSufficientData && summary?.insufficientReason && (
                        <div className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{summary.insufficientReason}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card Actions */}
                  <div
                    className="mt-4 flex items-center gap-2 border-t pt-3.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDevice(device)}
                      className="flex-1 min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text)' }}
                    >
                      View breakdown
                    </button>
                    {device.source === 'simulated' && !isUnsupported && (
                      <button
                        type="button"
                        onClick={() => onOpenSimulator(device)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                        title="Open interactive drain & charging simulator"
                        aria-label={`Simulate events for ${device.name}`}
                      >
                        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectGatt(device)}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                      title="Inspect BLE GATT services & protocol capabilities"
                      aria-label={`Inspect GATT capabilities for ${device.name}`}
                    >
                      <Cpu className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
