import { useState } from 'react';
import { Bell, Code2, FolderArchive, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { downloadAndroidStudioProjectZip } from '../data/androidProject/zipBuilder';
import type {
  AccentPalette,
  AppSettings,
  DeviceAlertRule,
  ThemeSurface,
  WearableDevice,
} from '../types/battery';
import { getEffectiveRule } from '../engines/alertEngine';

interface SettingsViewProps {
  settings: AppSettings;
  devices: WearableDevice[];
  alertRules: Record<string, DeviceAlertRule>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateAlertRule: (deviceId: string, rule: DeviceAlertRule) => void;
  onResetAlertRule: (deviceId: string) => void;
  onRequestNotificationPermission: () => void;
  onOpenKotlinBlueprint: () => void;
  onResetDemoData: () => void;
  onClearAllHistory: () => void;
}

const ACCENT_OPTIONS: Array<{ id: AccentPalette; label: string; swatch: string }> = [
  { id: 'cyan', label: 'Cyan', swatch: '#22D3EE' },
  { id: 'emerald', label: 'Emerald', swatch: '#34D399' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#60A5FA' },
  { id: 'amber', label: 'Amber', swatch: '#FBBF24' },
];

export function SettingsView({
  settings,
  devices,
  alertRules,
  onUpdateSettings,
  onUpdateAlertRule,
  onResetAlertRule,
  onRequestNotificationPermission,
  onOpenKotlinBlueprint,
  onResetDemoData,
  onClearAllHistory,
}: SettingsViewProps) {
  const [selectedRuleScope, setSelectedRuleScope] = useState<string>('default');
  const activeRule = getEffectiveRule(selectedRuleScope, alertRules);
  const hasCustomOverride =
    selectedRuleScope !== 'default' && Boolean(alertRules[selectedRuleScope]);

  const updateField = <K extends keyof DeviceAlertRule>(key: K, value: DeviceAlertRule[K]) => {
    onUpdateAlertRule(selectedRuleScope, {
      ...activeRule,
      deviceId: selectedRuleScope,
      [key]: value,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Appearance: OLED / Dark / Light + Dynamic Material 3 Accent */}
      <section
        className="rounded-2xl border p-5 space-y-5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div>
          <h2 className="text-base font-semibold text-[var(--text)]">Appearance</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Pure OLED black turns off background pixels on AMOLED displays.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'oled', label: 'Pure OLED', desc: '#000000' },
              { id: 'dark', label: 'Material Dark', desc: '#0D1014' },
              { id: 'light', label: 'Crisp Light', desc: '#F4F6F9' },
            ] as Array<{ id: ThemeSurface; label: string; desc: string }>
          ).map((opt) => {
            const active = settings.surface === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ surface: opt.id })}
                className="min-h-[56px] rounded-xl border p-3 text-left transition-colors"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-raised)',
                }}
              >
                <div className="text-xs font-semibold text-[var(--text)]">{opt.label}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Dynamic accent color
          </div>
          <div className="flex flex-wrap gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const active = settings.accent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ accent: opt.id })}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                  style={{
                    borderColor: active ? opt.swatch : 'var(--border)',
                    backgroundColor: active ? 'var(--surface-raised)' : 'transparent',
                    color: 'var(--text)',
                  }}
                >
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: opt.swatch }}
                    aria-hidden="true"
                  />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Custom Per-Device Alert Thresholds & Drain Rules */}
      <section
        className="rounded-2xl border p-5 space-y-5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">
              Smart alert thresholds
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Customize global defaults or override rules per wearable device.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestNotificationPermission}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            {settings.browserNotificationsEnabled ? 'Browser alerts on' : 'Enable browser alerts'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRuleScope}
            onChange={(e) => setSelectedRuleScope(e.target.value)}
            aria-label="Choose device rule scope"
            className="min-h-[40px] rounded-xl border px-3 text-xs font-medium text-[var(--text)]"
            style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
          >
            <option value="default">Global default rule</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} {alertRules[d.id] ? '(Custom)' : '(Uses default)'}
              </option>
            ))}
          </select>

          {hasCustomOverride && (
            <button
              type="button"
              onClick={() => onResetAlertRule(selectedRuleScope)}
              className="min-h-[40px] rounded-xl px-3 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              Revert to default
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Low battery</span>
              <span className="font-mono tabular-nums text-[var(--bat-mid)]">
                {activeRule.lowThresholdPct}%
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={50}
              value={activeRule.lowThresholdPct}
              onChange={(e) => updateField('lowThresholdPct', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Critical battery</span>
              <span className="font-mono tabular-nums text-[var(--bat-low)]">
                {activeRule.criticalThresholdPct}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={25}
              value={activeRule.criticalThresholdPct}
              onChange={(e) => updateField('criticalThresholdPct', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Abnormal drain</span>
              <span className="font-mono tabular-nums text-[var(--text)]">
                {activeRule.abnormalDrainPctPerHr}%/hr
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={40}
              value={activeRule.abnormalDrainPctPerHr}
              onChange={(e) => updateField('abnormalDrainPctPerHr', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
          {(
            [
              ['enabled', 'Enable alerts for this scope'],
              ['notifyFullCharge', 'Notify when fully charged (100%)'],
              ['notifyDisconnect', 'Notify on unexpected disconnect'],
              ['notifyUnavailable', 'Notify when monitoring unavailable'],
            ] as Array<[keyof DeviceAlertRule, string]>
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="text-[var(--text-secondary)]">{label}</span>
              <input
                type="checkbox"
                checked={Boolean(activeRule[key])}
                onChange={(e) => updateField(key, e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Native Android Project & Blueprint */}
      <section
        className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Native Android app (Kotlin + Jetpack Compose)
          </h2>
          <p className="max-w-xl text-xs text-[var(--text-secondary)]">
            Download the complete Android Studio project (.zip) with Gradle setup, BLE GATT 0x180F, HFP receiver, Room database, OLED Compose UI, JUnit tests, and a GitHub Actions APK build workflow.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void downloadAndroidStudioProjectZip()}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            <FolderArchive className="h-4 w-4" aria-hidden="true" />
            Download Android (.zip)
          </button>
          <button
            type="button"
            onClick={onOpenKotlinBlueprint}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            <Code2 className="h-4 w-4" aria-hidden="true" />
            Inspect blueprint
          </button>
        </div>
      </section>

      {/* Simulation & Privacy Controls */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bat-high)]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">Privacy &amp; local data</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Battery Sense stores all devices, measurements, and rules strictly inside your browser&apos;s local storage. Nothing is transmitted to any external server.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Simulation drain speed</span>
              <span className="font-mono tabular-nums text-[var(--text)]">
                {settings.simulationDrainMultiplier}×
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={settings.simulationDrainMultiplier}
              onChange={(e) =>
                onUpdateSettings({ simulationDrainMultiplier: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
          <label
            className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          >
            <span className="text-[var(--text-secondary)]">Inject occasional noisy samples</span>
            <input
              type="checkbox"
              checked={settings.simulationNoiseEnabled}
              onChange={(e) => onUpdateSettings({ simulationNoiseEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset simulation data
          </button>
          <button
            type="button"
            onClick={onClearAllHistory}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--bat-low-soft)]"
            style={{ borderColor: 'var(--bat-low)', color: 'var(--bat-low)' }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear sample history
          </button>
        </div>
      </section>
    </div>
  );
}
