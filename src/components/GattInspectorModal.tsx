import { CheckCircle2, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { WearableDevice } from '../types/battery';

interface GattInspectorModalProps {
  device: WearableDevice;
  onClose: () => void;
  onRetryDetection: (deviceId: string) => void;
}

export function GattInspectorModal({
  device,
  onClose,
  onRetryDetection,
}: GattInspectorModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`BLE GATT Inspector for ${device.name}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border sm:rounded-3xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <div className="text-xs text-[var(--text-muted)]">
              BLE GATT &amp; protocol capability inspector
            </div>
            <h2 className="mt-0.5 truncate text-lg font-semibold text-[var(--text)]">
              {device.name}
            </h2>
            <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {device.addressHint} · {device.source === 'simulated' ? 'Simulated profile' : 'Live Web Bluetooth'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-hover)]"
            aria-label="Close GATT inspector"
          >
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Protocol detection summary */}
          <div
            className="rounded-2xl border p-4 space-y-2"
            style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-semibold text-[var(--text)]">Active reporting method</div>
              <span
                className="text-xs font-medium"
                style={{
                  color:
                    device.batterySupport === 'unavailable'
                      ? 'var(--bat-low)'
                      : device.batterySupport === 'single_level_limited'
                        ? 'var(--bat-mid)'
                        : 'var(--bat-high)',
                }}
              >
                {device.batterySupport === 'full_multi_cell'
                  ? 'Full multi-cell (L/R/Case)'
                  : device.batterySupport === 'standard_ble'
                    ? 'Standard BLE GATT'
                    : device.batterySupport === 'single_level_limited'
                      ? 'Coarse single-level'
                      : 'Unavailable'}
              </span>
            </div>
            <div className="font-mono text-xs text-[var(--text)]">{device.protocolUsed}</div>
            {device.unavailableReason && (
              <div className="mt-2 flex items-start gap-2 rounded-xl border p-3 text-xs text-[var(--text-secondary)]" style={{ borderColor: 'var(--border)' }}>
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bat-mid)]" aria-hidden="true" />
                <span>{device.unavailableReason}</span>
              </div>
            )}
          </div>

          {/* Probed protocol chain */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--text)]">Protocol fallback chain</h3>
            <div className="space-y-1.5">
              {device.protocolChain.map((step, i) => (
                <div
                  key={step}
                  className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="font-mono text-[var(--text-muted)] tabular-nums">{i + 1}.</span>
                  <span className="font-mono text-[var(--text-secondary)]">{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* GATT Services & Characteristics */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--text)]">
              Discovered GATT services ({device.capabilities.length})
            </h3>
            {device.capabilities.length === 0 ? (
              <div
                className="rounded-xl border p-4 text-xs text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border)' }}
              >
                No primary GATT services enumerated. Some Bluetooth peripherals restrict service inspection without pairing or an OEM companion app.
              </div>
            ) : (
              device.capabilities.map((svc) => (
                <div
                  key={svc.uuid}
                  className="overflow-hidden rounded-2xl border"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div
                    className="flex items-center justify-between gap-2 border-b px-4 py-2.5"
                    style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text)]">
                        {svc.name}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {svc.uuid} · {svc.isStandard ? 'Bluetooth SIG standard' : 'Vendor-specific'}
                      </div>
                    </div>
                  </div>
                  <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {svc.characteristics.map((ch) => (
                      <div key={`${svc.uuid}-${ch.uuid}`} className="px-4 py-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium text-[var(--text)]">
                            {ch.supported ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--bat-high)] shrink-0" aria-hidden="true" />
                            ) : (
                              <ShieldAlert className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                            )}
                            <span>{ch.name}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {ch.uuid}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span>
                            Properties: {ch.properties.length > 0 ? ch.properties.join(', ') : 'None'}
                          </span>
                          {ch.lastRawHex && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[var(--accent)]">
                                Raw: {ch.lastRawHex}
                              </span>
                            </>
                          )}
                        </div>
                        {ch.decodedValue && (
                          <div className="font-mono text-[11px] text-[var(--text)]">
                            Decoded: {ch.decodedValue}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-3 border-t px-5 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <span className="text-[11px] text-[var(--text-muted)]">
            No hidden Android reflection APIs used.
          </span>
          <button
            type="button"
            onClick={() => onRetryDetection(device.id)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry detection
          </button>
        </div>
      </div>
    </div>
  );
}
