import { useState } from 'react';
import {
  X,
  Zap,
  TrendingDown,
  WifiOff,
  Wifi,
  AlertTriangle,
  Activity,
  Cpu,
  BatteryCharging,
} from 'lucide-react';
import type { BatterySample, ConsumptionSummary, WearableDevice } from '../types/battery';
import {
  calculateConsumptionSummary,
  formatDurationCompact,
  formatRelativeTime,
  type CellKey,
} from '../engines/consumptionEngine';
import { getBatteryTone, getCategoryLabel } from '../utils/batteryColors';
import { BatteryRing } from './BatteryRing';

interface DeviceDetailSheetProps {
  device: WearableDevice;
  samples: BatterySample[];
  latestSample?: BatterySample;
  onClose: () => void;
  onInspectGatt: (device: WearableDevice) => void;
  onSimulateEvent: (
    deviceId: string,
    action:
      | 'discharge_5'
      | 'spike_drain'
      | 'toggle_charging'
      | 'toggle_case_charging'
      | 'uneven_tws_drain'
      | 'disconnect_gap'
      | 'inject_noise'
  ) => void;
  initialFocusSimulator?: boolean;
}

export function DeviceDetailSheet({
  device,
  samples,
  latestSample,
  onClose,
  onInspectGatt,
  onSimulateEvent,
  initialFocusSimulator = false,
}: DeviceDetailSheetProps) {
  const [selectedCell, setSelectedCell] = useState<CellKey>('overall');
  const [tab, setTab] = useState<'summary' | 'simulator'>(
    initialFocusSimulator ? 'simulator' : 'summary'
  );

  const summary: ConsumptionSummary = calculateConsumptionSummary(
    device.id,
    samples,
    device.isTws ? selectedCell : 'overall'
  );

  const displayLevel =
    selectedCell === 'left'
      ? latestSample?.leftLevel ?? null
      : selectedCell === 'right'
        ? latestSample?.rightLevel ?? null
        : selectedCell === 'case'
          ? latestSample?.caseLevel ?? null
          : latestSample?.overallLevel ?? null;

  const isCellChg =
    selectedCell === 'left'
      ? Boolean(latestSample?.isLeftCharging || latestSample?.isCharging)
      : selectedCell === 'right'
        ? Boolean(latestSample?.isRightCharging || latestSample?.isCharging)
        : selectedCell === 'case'
          ? Boolean(latestSample?.isCaseCharging)
          : Boolean(latestSample?.isCharging);

  const tone = getBatteryTone(displayLevel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${device.name} battery breakdown`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border sm:rounded-3xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle bar on mobile */}
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <div className="text-xs text-[var(--text-muted)]">
              {getCategoryLabel(device.category)} ·{' '}
              {device.source === 'simulated' ? 'Simulation Mode' : 'Real Web Bluetooth'}
            </div>
            <h2 className="mt-0.5 truncate text-lg font-semibold text-[var(--text)]">
              {device.name}
            </h2>
            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {device.protocolUsed} · Updated {formatRelativeTime(latestSample?.timestamp ?? device.lastUpdatedAt)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-hover)]"
            aria-label="Close device breakdown"
          >
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        {/* Interactive Tab Switcher */}
        <div
          className="flex items-center gap-1 border-b px-5 py-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => setTab('summary')}
            className="min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === 'summary' ? 'var(--accent-soft)' : 'transparent',
              color: tab === 'summary' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            Consumption breakdown
          </button>
          {device.source === 'simulated' && device.batterySupport !== 'unavailable' && (
            <button
              type="button"
              onClick={() => setTab('simulator')}
              className="min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor: tab === 'simulator' ? 'var(--accent-soft)' : 'transparent',
                color: tab === 'simulator' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              Event simulator
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onInspectGatt(device);
            }}
            className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            GATT
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {tab === 'summary' ? (
            <>
              {/* TWS cell selector */}
              {device.isTws && (
                <div
                  className="grid grid-cols-4 gap-1 rounded-xl p-1"
                  style={{ backgroundColor: 'var(--surface-raised)' }}
                >
                  {(['overall', 'left', 'right', 'case'] as CellKey[]).map((cell) => (
                    <button
                      key={cell}
                      type="button"
                      onClick={() => setSelectedCell(cell)}
                      className="min-h-[36px] rounded-lg text-xs font-medium capitalize transition-colors"
                      style={{
                        backgroundColor: selectedCell === cell ? 'var(--surface)' : 'transparent',
                        color: selectedCell === cell ? 'var(--text)' : 'var(--text-muted)',
                      }}
                    >
                      {cell}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-5">
                <BatteryRing
                  level={device.batterySupport === 'unavailable' ? null : displayLevel}
                  size={96}
                  strokeWidth={7}
                  isCharging={isCellChg}
                  label={selectedCell}
                />
                <div className="space-y-1">
                  <div className="text-sm font-semibold" style={{ color: tone.cssColor }}>
                    {device.batterySupport === 'unavailable'
                      ? 'Monitoring unavailable'
                      : isCellChg
                        ? 'Charging'
                        : `${tone.label} battery`}
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {device.batterySupport === 'unavailable'
                      ? device.unavailableReason
                      : summary.hasSufficientData
                        ? `Calculated from ${summary.validSegmentCount} clean discharge run${
                            summary.validSegmentCount > 1 ? 's' : ''
                          } (${summary.sampleCount} total samples).`
                        : summary.insufficientReason}
                  </p>
                </div>
              </div>

              {device.batterySupport !== 'unavailable' && (
                <>
                  {/* Detailed session metrics */}
                  <div
                    className="grid grid-cols-2 gap-3 rounded-2xl border p-4 sm:grid-cols-3"
                    style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
                  >
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Starting battery</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {summary.startLevel !== null ? `${Math.round(summary.startLevel)}%` : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Current battery</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {summary.currentLevel !== null ? `${Math.round(summary.currentLevel)}%` : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Total consumed</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {summary.totalConsumedPct.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Monitoring span</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {formatDurationCompact(summary.monitoringDurationMs)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Avg drain / hr</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {summary.avgDrainPerHour !== null
                          ? `${summary.avgDrainPerHour.toFixed(1)}%`
                          : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Est. remaining</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text)]">
                        {isCellChg
                          ? 'Charging'
                          : summary.estimatedRemainingMs
                            ? formatDurationCompact(summary.estimatedRemainingMs)
                            : 'N/A'}
                      </div>
                    </div>
                  </div>

                  {/* Data hygiene transparency */}
                  <div
                    className="rounded-xl border p-3.5 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="font-medium text-[var(--text)]">Measurement filtering applied</div>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      Excluded <span className="font-mono tabular-nums">{summary.excludedChargingEvents}</span>{' '}
                      charging samples ·{' '}
                      <span className="font-mono tabular-nums">{summary.excludedGaps}</span>{' '}
                      disconnect gaps ·{' '}
                      <span className="font-mono tabular-nums">{summary.excludedNoisySamples}</span>{' '}
                      noisy / rebound readings so ETA stays realistic.
                    </p>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div
                className="rounded-xl p-3.5 text-xs text-[var(--text-secondary)]"
                style={{ backgroundColor: 'var(--surface-raised)' }}
              >
                <span className="font-semibold text-[var(--text)]">Simulation testing lab:</span>{' '}
                Trigger real-world battery edge cases on <strong className="text-[var(--text)]">{device.name}</strong>{' '}
                to verify rate calculations, gap segmentation, and Smart Alerts immediately.
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onSimulateEvent(device.id, 'discharge_5')}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <TrendingDown className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">Drain -5% step</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Normal 25-minute usage sample</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSimulateEvent(device.id, 'spike_drain')}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <AlertTriangle className="h-4 w-4 text-[var(--bat-low)] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">Drain spike (-15%)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Triggers abnormal drain rule</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSimulateEvent(device.id, 'toggle_charging')}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Zap className="h-4 w-4 text-[var(--bat-high)] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">
                      {latestSample?.isCharging ? 'Stop charging' : 'Start charging'}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {latestSample?.isCharging ? 'Resumes discharge ETA tracking' : 'Pauses drain rate calculation'}
                    </div>
                  </div>
                </button>

                {device.isTws && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSimulateEvent(device.id, 'uneven_tws_drain')}
                      className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Activity className="h-4 w-4 text-[var(--bat-mid)] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[var(--text)]">Uneven L/R drain</div>
                        <div className="text-[11px] text-[var(--text-muted)]">Left -9% · Right -2% mic test</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSimulateEvent(device.id, 'toggle_case_charging')}
                      className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <BatteryCharging className="h-4 w-4 text-[var(--bat-high)] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[var(--text)]">
                          {latestSample?.isCaseCharging ? 'Unplug case' : 'Charge case (+12%)'}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">Tests independent case state</div>
                      </div>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onSimulateEvent(device.id, 'disconnect_gap')}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {device.connectionState === 'connected' ? (
                    <WifiOff className="h-4 w-4 text-[var(--bat-mid)] shrink-0" />
                  ) : (
                    <Wifi className="h-4 w-4 text-[var(--bat-high)] shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">
                      {device.connectionState === 'connected' ? 'Simulate disconnect' : 'Reconnect after gap'}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Marks gap boundary safely</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSimulateEvent(device.id, 'inject_noise')}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <AlertTriangle className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">Inject noisy spike</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Verifies outlier exclusion</div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
