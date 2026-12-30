import {
  Bluetooth,
  BluetoothOff,
  BluetoothSearching,
  Cpu,
  Plus,
  RefreshCw,
  ShieldAlert,
  Radar,
} from 'lucide-react';
import type { BatterySample, WearableDevice } from '../types/battery';
import { formatRelativeTime } from '../engines/consumptionEngine';
import { getBatteryTone, getCategoryLabel } from '../utils/batteryColors';
import { DeviceGlyph } from './DeviceGlyph';

interface DevicesViewProps {
  devices: WearableDevice[];
  nearbyDevices: WearableDevice[];
  latestSamples: Record<string, BatterySample | undefined>;
  webBtSupported: boolean;
  webBtReason: string | null;
  isScanningBle: boolean;
  isScanningSim: boolean;
  bleError: string | null;
  onScanRealBle: () => void;
  onScanSimulatedNearby: () => void;
  onToggleConnection: (deviceId: string) => void;
  onPairNearby: (deviceId: string) => void;
  onRetryDetection: (deviceId: string) => void;
  onInspectGatt: (device: WearableDevice) => void;
  onRemoveDevice: (deviceId: string) => void;
}

export function DevicesView({
  devices,
  nearbyDevices,
  latestSamples,
  webBtSupported,
  webBtReason,
  isScanningBle,
  isScanningSim,
  bleError,
  onScanRealBle,
  onScanSimulatedNearby,
  onToggleConnection,
  onPairNearby,
  onRetryDetection,
  onInspectGatt,
  onRemoveDevice,
}: DevicesViewProps) {
  const supported = devices.filter((d) => d.batterySupport !== 'unavailable');
  const unsupported = devices.filter((d) => d.batterySupport === 'unavailable');

  return (
    <div className="space-y-6">
      {/* Discovery Header */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text)]">
              Device discovery &amp; management
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              On-demand scanning avoids continuous background radio drain. Standard BLE Battery Service (0x180F) is probed first.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onScanSimulatedNearby}
              disabled={isScanningSim}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-60"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
            >
              <Radar className="h-3.5 w-3.5" aria-hidden="true" />
              {isScanningSim ? 'Scanning sim…' : 'Scan nearby (Sim)'}
            </button>
            <button
              type="button"
              onClick={onScanRealBle}
              disabled={isScanningBle}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              <BluetoothSearching className="h-3.5 w-3.5" aria-hidden="true" />
              {isScanningBle ? 'Opening picker…' : 'Scan real BLE'}
            </button>
          </div>
        </div>

        {!webBtSupported && webBtReason && (
          <div
            className="flex items-start gap-2.5 rounded-xl p-3 text-xs text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-raised)' }}
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bat-mid)]" aria-hidden="true" />
            <span>{webBtReason}</span>
          </div>
        )}

        {bleError && (
          <div
            className="rounded-xl border p-3 text-xs"
            style={{
              backgroundColor: 'var(--bat-low-soft)',
              borderColor: 'var(--bat-low)',
              color: 'var(--bat-low)',
            }}
          >
            {bleError}
          </div>
        )}
      </section>

      {/* Nearby Discoverable (Simulated) */}
      {nearbyDevices.length > 0 && (
        <section className="space-y-3" aria-label="Nearby discoverable devices">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Nearby discoverable (Simulated)
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {nearbyDevices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-4 rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--accent)' }}
                  >
                    <DeviceGlyph category={dev.category} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text)]">
                      {dev.name}
                    </div>
                    <div className="truncate text-xs text-[var(--text-muted)]">
                      {getCategoryLabel(dev.category)} · {dev.protocolUsed}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPairNearby(dev.id)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Paired & Supported Devices */}
      <section className="space-y-3" aria-label="Paired supported devices">
        <h3 className="text-sm font-semibold text-[var(--text)]">
          Paired wearables ({supported.length})
        </h3>
        <div
          className="overflow-hidden rounded-2xl border divide-y"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {supported.map((dev) => {
            const sample = latestSamples[dev.id];
            const lvl = sample?.overallLevel ?? null;
            const tone = getBatteryTone(lvl);
            const isConnected = dev.connectionState === 'connected';
            return (
              <div
                key={dev.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-secondary)' }}
                  >
                    <DeviceGlyph category={dev.category} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[var(--text)]">
                        {dev.name}
                      </span>
                      <span className="font-mono text-xs tabular-nums" style={{ color: tone.cssColor }}>
                        {lvl !== null ? `${Math.round(lvl)}%` : '—'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {isConnected ? 'Connected' : 'Disconnected'} · {dev.protocolUsed} ·{' '}
                      {dev.source === 'simulated' ? 'Simulated' : 'Web BLE'} · Updated{' '}
                      {formatRelativeTime(sample?.timestamp ?? dev.lastUpdatedAt)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInspectGatt(dev)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect GATT
                  </button>
                  <button
                    type="button"
                    onClick={() => onRetryDetection(dev.id)}
                    className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border transition-colors hover:bg-[var(--surface-hover)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                    title="Retry battery protocol detection"
                    aria-label={`Retry detection for ${dev.name}`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleConnection(dev.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text)' }}
                  >
                    {isConnected ? (
                      <>
                        <BluetoothOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Disconnect
                      </>
                    ) : (
                      <>
                        <Bluetooth className="h-3.5 w-3.5" aria-hidden="true" />
                        Connect
                      </>
                    )}
                  </button>
                  {dev.source === 'web_bluetooth' || !dev.id.startsWith('sim-realme') ? (
                    <button
                      type="button"
                      onClick={() => onRemoveDevice(dev.id)}
                      className="min-h-[38px] rounded-xl px-2.5 text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--bat-low)]"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Unsupported Devices (Transparent Limitation View) */}
      {unsupported.length > 0 && (
        <section className="space-y-3" aria-label="Unsupported devices">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Unsupported / monitoring unavailable ({unsupported.length})
          </h3>
          <div className="space-y-3">
            {unsupported.map((dev) => (
              <div
                key={dev.id}
                className="rounded-2xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--bat-mid)' }}
                    >
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-[var(--text)]">{dev.name}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {dev.addressHint} · {dev.source === 'simulated' ? 'Simulated legacy device' : 'Web BLE'}
                      </div>
                      <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                        {dev.unavailableReason}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectGatt(dev)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                    >
                      <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                      View capabilities
                    </button>
                    <button
                      type="button"
                      onClick={() => onRetryDetection(dev.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text)' }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
