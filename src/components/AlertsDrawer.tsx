import { AlertTriangle, Bell, Check, Info, Trash2, X } from 'lucide-react';
import type { AlertEvent } from '../types/battery';
import { formatRelativeTime } from '../engines/consumptionEngine';

interface AlertsDrawerProps {
  alerts: AlertEvent[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function AlertsDrawer({
  alerts,
  onClose,
  onMarkAllRead,
  onClearAll,
}: AlertsDrawerProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Battery Sense Smart Alerts"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text)]">Smart alerts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-[var(--surface-hover)]"
            aria-label="Close alerts panel"
          >
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        <div
          className="flex items-center justify-between border-b px-5 py-2.5 text-xs"
          style={{ borderColor: 'var(--border)' }}
        >
          <span className="text-[var(--text-muted)]">
            {alerts.filter((a) => !a.read).length} unread · {alerts.length} total
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[var(--accent)] hover:bg-[var(--surface-hover)]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Mark read
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[var(--text-muted)] hover:text-[var(--bat-low)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
          {alerts.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-[var(--text-muted)]">
              No smart alerts triggered yet. Use the Event Simulator or lower a device threshold to test rules.
            </div>
          ) : (
            alerts.map((alert) => {
              const color =
                alert.severity === 'critical'
                  ? 'var(--bat-low)'
                  : alert.severity === 'warning'
                    ? 'var(--bat-mid)'
                    : 'var(--accent)';
              return (
                <div
                  key={alert.id}
                  className="px-5 py-4 space-y-1"
                  style={{
                    backgroundColor: alert.read ? 'transparent' : 'var(--surface-raised)',
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    {alert.severity === 'info' ? (
                      <Info className="mt-0.5 h-4 w-4 shrink-0" style={{ color }} aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color }} aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text)]">
                          {alert.title}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                          {formatRelativeTime(alert.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {alert.message}
                      </p>
                      <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                        {alert.isSimulated ? 'Simulated event' : 'Web Bluetooth event'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
