import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BatteryCharging,
  Bell,
  Bluetooth,
  Code2,
  HeartPulse,
  LayoutGrid,
  Settings,
  X,
} from 'lucide-react';
import type {
  AlertEvent,
  AppSettings,
  BatterySample,
  DeviceAlertRule,
  NavTab,
  WearableDevice,
} from './types/battery';
import {
  checkWebBluetoothSupport,
  connectRealBleDevice,
  type ConnectedBleSession,
} from './adapters/protocolAdapters';
import { buildInitialSimulatedFleet } from './adapters/simulatorData';
import { calculateConsumptionSummary } from './engines/consumptionEngine';
import { analyzeBatteryHealth } from './engines/healthEngine';
import { evaluateDeviceAlerts, getEffectiveRule } from './engines/alertEngine';
import { DashboardView } from './components/DashboardView';
import { DevicesView } from './components/DevicesView';
import { AnalyticsView } from './components/AnalyticsView';
import { HealthView } from './components/HealthView';
import { SettingsView } from './components/SettingsView';
import { DeviceDetailSheet } from './components/DeviceDetailSheet';
import { GattInspectorModal } from './components/GattInspectorModal';
import { AlertsDrawer } from './components/AlertsDrawer';
import { KotlinBlueprintModal } from './components/KotlinBlueprintModal';

const STORAGE_KEY = 'battery_sense_state_v1';
const APP_ICON_URL = '/src/assets/images/battery_sense_icon_1798610234292.jpg';

const DEFAULT_SETTINGS: AppSettings = {
  surface: 'oled',
  accent: 'cyan',
  browserNotificationsEnabled: false,
  simulationRunning: true,
  simulationTickSeconds: 10,
  simulationDrainMultiplier: 2,
  simulationNoiseEnabled: false,
  hasDismissedSplash: true,
  hasSeenBlueprintIntro: false,
};

const DEFAULT_RULE: DeviceAlertRule = {
  deviceId: 'default',
  enabled: true,
  lowThresholdPct: 28,
  criticalThresholdPct: 12,
  abnormalDrainPctPerHr: 18,
  notifyFullCharge: true,
  notifyDisconnect: true,
  notifyUnavailable: true,
};

interface PersistedState {
  devices: WearableDevice[];
  nearbyDevices: WearableDevice[];
  samples: BatterySample[];
  alertRules: Record<string, DeviceAlertRule>;
  alerts: AlertEvent[];
  settings: AppSettings;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.devices) && Array.isArray(parsed.samples)) {
        return {
          devices: parsed.devices,
          nearbyDevices: Array.isArray(parsed.nearbyDevices) ? parsed.nearbyDevices : [],
          samples: parsed.samples,
          alertRules: parsed.alertRules ?? { default: DEFAULT_RULE },
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        };
      }
    }
  } catch {
    // Corrupted storage falls back cleanly to initial simulated dataset
  }
  const seed = buildInitialSimulatedFleet();
  return {
    devices: seed.devices,
    nearbyDevices: seed.nearbyDevices,
    samples: seed.samples,
    alertRules: { default: DEFAULT_RULE },
    alerts: [
      {
        id: 'seed-alert-1',
        deviceId: 'sim-pixel-watch-3',
        deviceName: 'Pixel Watch 3',
        type: 'low_battery',
        severity: 'warning',
        title: 'Pixel Watch 3 low (28%)',
        message: 'Reached your low battery threshold of 28%.',
        timestamp: Date.now() - 2 * 60 * 1000,
        read: false,
        isSimulated: true,
      },
      {
        id: 'seed-alert-2',
        deviceId: 'sim-legacy-car-kit',
        deviceName: 'BT Audio Receiver (Legacy)',
        type: 'monitoring_unavailable',
        severity: 'info',
        title: 'BT Audio Receiver (Legacy) unsupported',
        message: 'Device does not expose BLE Battery Service (0x180F) or HFP battery AT events.',
        timestamp: Date.now() - 20 * 60 * 1000,
        read: false,
        isSimulated: true,
      },
    ],
    settings: DEFAULT_SETTINGS,
  };
}

function toHexByte(val: number | null): string {
  if (val === null) return '0x--';
  return `0x${Math.max(0, Math.min(100, Math.round(val)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase()}`;
}

function BrandMark() {
  const [imgError, setImgError] = useState(false);
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-black">
      {imgError ? (
        <BatteryCharging className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
      ) : (
        <img
          src={APP_ICON_URL}
          alt="Battery Sense"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof LayoutGrid }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutGrid },
  { id: 'devices', label: 'Devices', shortLabel: 'Devices', icon: Bluetooth },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Analytics', icon: BarChart3 },
  { id: 'health', label: 'Battery Health', shortLabel: 'Health', icon: HeartPulse },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export default function App() {
  const initialRef = useRef<PersistedState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialState();
  }

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [devices, setDevices] = useState<WearableDevice[]>(initialRef.current.devices);
  const [nearbyDevices, setNearbyDevices] = useState<WearableDevice[]>(
    initialRef.current.nearbyDevices
  );
  const [samples, setSamples] = useState<BatterySample[]>(initialRef.current.samples);
  const [alertRules, setAlertRules] = useState<Record<string, DeviceAlertRule>>(
    initialRef.current.alertRules
  );
  const [alerts, setAlerts] = useState<AlertEvent[]>(initialRef.current.alerts);
  const [settings, setSettings] = useState<AppSettings>(initialRef.current.settings);

  const [detailDeviceId, setDetailDeviceId] = useState<string | null>(null);
  const [detailFocusSim, setDetailFocusSim] = useState(false);
  const [inspectDeviceId, setInspectDeviceId] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [isScanningBle, setIsScanningBle] = useState(false);
  const [isScanningSim, setIsScanningSim] = useState(false);
  const [bleError, setBleError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ title: string; severity: 'info' | 'warning' | 'critical' } | null>(
    null
  );

  const bleSessionsRef = useRef<Map<string, ConnectedBleSession>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const webBtStatus = useMemo(() => checkWebBluetoothSupport(), []);

  // Sync theme surface & Material 3 accent color onto <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.surface === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    root.setAttribute('data-surface', settings.surface);
    root.setAttribute('data-accent', settings.accent);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.surface === 'oled' ? '#000000' : settings.surface === 'dark' ? '#0D1014' : '#F4F6F9'
      );
    }
  }, [settings.surface, settings.accent]);

  // Persist locally on changes (capped at latest 1500 samples to keep storage fast)
  useEffect(() => {
    try {
      const stateToSave: PersistedState = {
        devices,
        nearbyDevices,
        samples: samples.slice(-1500),
        alertRules,
        alerts: alerts.slice(0, 80),
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore quota exceeded
    }
  }, [devices, nearbyDevices, samples, alertRules, alerts, settings]);

  // Close overlays with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailDeviceId(null);
        setInspectDeviceId(null);
        setAlertsOpen(false);
        setBlueprintOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = useCallback(
    (title: string, severity: 'info' | 'warning' | 'critical' = 'info') => {
      setToast({ title, severity });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3800);
    },
    []
  );

  const dispatchNewAlerts = useCallback(
    (newAlerts: AlertEvent[]) => {
      if (newAlerts.length === 0) return;
      setAlerts((prev) => [...newAlerts, ...prev].slice(0, 80));
      const head = newAlerts[0];
      showToast(head.title, head.severity);
      if (
        settings.browserNotificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`Battery Sense · ${head.title}`, { body: head.message });
        } catch {
          // Ignore browser notification errors inside restricted iframes
        }
      }
    },
    [settings.browserNotificationsEnabled, showToast]
  );

  // Latest sample per device
  const latestSamples = useMemo(() => {
    const map: Record<string, BatterySample | undefined> = {};
    for (const s of samples) {
      const existing = map[s.deviceId];
      if (!existing || s.timestamp >= existing.timestamp) {
        map[s.deviceId] = s;
      }
    }
    return map;
  }, [samples]);

  // Samples grouped by device for fast summary/health computation
  const samplesByDevice = useMemo(() => {
    const map: Record<string, BatterySample[]> = {};
    for (const s of samples) {
      if (!map[s.deviceId]) map[s.deviceId] = [];
      map[s.deviceId].push(s);
    }
    return map;
  }, [samples]);

  // Consumption summaries per device
  const summaries = useMemo(() => {
    const out: Record<string, ReturnType<typeof calculateConsumptionSummary>> = {};
    for (const d of devices) {
      out[d.id] = calculateConsumptionSummary(d.id, samplesByDevice[d.id] ?? [], 'overall');
    }
    return out;
  }, [devices, samplesByDevice]);

  // Behavioral health estimates per device
  const healthMap = useMemo(() => {
    const out: Record<string, ReturnType<typeof analyzeBatteryHealth>> = {};
    for (const d of devices) {
      const rule = getEffectiveRule(d.id, alertRules);
      out[d.id] = analyzeBatteryHealth(d, samplesByDevice[d.id] ?? [], rule.abnormalDrainPctPerHr);
    }
    return out;
  }, [devices, samplesByDevice, alertRules]);

  const unreadAlerts = useMemo(() => alerts.filter((a) => !a.read), [alerts]);
  const hasRealBleDevice = useMemo(
    () => devices.some((d) => d.source === 'web_bluetooth'),
    [devices]
  );

  // Keep latest refs for interval callback stability
  const stateRef = useRef({ devices, samples, alertRules, alerts, settings, latestSamples });
  stateRef.current = { devices, samples, alertRules, alerts, settings, latestSamples };

  // Simulation Mode live tick loop (only advances simulated connected supported devices)
  useEffect(() => {
    if (!settings.simulationRunning) return;
    const intervalMs = Math.max(4000, settings.simulationTickSeconds * 1000);

    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      const now = Date.now();
      const added: BatterySample[] = [];
      const triggered: AlertEvent[] = [];

      for (const dev of cur.devices) {
        if (
          dev.source !== 'simulated' ||
          dev.connectionState !== 'connected' ||
          dev.batterySupport === 'unavailable'
        ) {
          continue;
        }
        const prev = cur.latestSamples[dev.id];
        if (!prev || prev.overallLevel === null) continue;

        const baseStep =
          dev.category === 'tws_earbuds'
            ? 0.45
            : dev.category === 'smartwatch'
              ? 0.25
              : dev.category === 'fitness_band'
                ? 0.05
                : dev.category === 'speaker'
                  ? 0.35
                  : 0.2;

        const delta = baseStep * cur.settings.simulationDrainMultiplier;
        const injectNoise = cur.settings.simulationNoiseEnabled && Math.random() < 0.12;

        let nextOverall = prev.overallLevel;
        let nextLeft = prev.leftLevel;
        let nextRight = prev.rightLevel;
        let nextCase = prev.caseLevel;
        let isCharging = prev.isCharging;

        if (isCharging) {
          nextOverall = Math.min(100, prev.overallLevel + delta * 3.5);
          if (dev.isTws) {
            nextLeft = Math.min(100, (prev.leftLevel ?? prev.overallLevel) + delta * 3.5);
            nextRight = Math.min(100, (prev.rightLevel ?? prev.overallLevel) + delta * 3.5);
          }
        } else {
          nextOverall = Math.max(4, prev.overallLevel - delta);
          if (dev.isTws) {
            nextLeft = Math.max(4, (prev.leftLevel ?? prev.overallLevel) - delta * 1.1);
            nextRight = Math.max(4, (prev.rightLevel ?? prev.overallLevel) - delta * 0.9);
            nextOverall = Math.min(nextLeft, nextRight);
          }
        }

        if (dev.isTws && prev.isCaseCharging) {
          nextCase = Math.min(100, (prev.caseLevel ?? 50) + delta * 2.4);
        }

        if (injectNoise) {
          nextOverall = Math.max(1, Math.min(100, nextOverall - 14));
        }

        const sample: BatterySample = {
          id: `sim-tick-${dev.id}-${now}`,
          deviceId: dev.id,
          timestamp: now,
          overallLevel: Math.round(nextOverall * 10) / 10,
          leftLevel: nextLeft !== null ? Math.round(nextLeft * 10) / 10 : null,
          rightLevel: nextRight !== null ? Math.round(nextRight * 10) / 10 : null,
          caseLevel: nextCase !== null ? Math.round(nextCase * 10) / 10 : null,
          isCharging,
          isLeftCharging: isCharging && dev.isTws,
          isRightCharging: isCharging && dev.isTws,
          isCaseCharging: prev.isCaseCharging,
          isSimulated: true,
          rawPayloadHex: dev.isTws
            ? `${toHexByte(nextLeft)} ${toHexByte(nextRight)} ${toHexByte(nextCase)}`
            : toHexByte(nextOverall),
          qualityFlag: injectNoise ? 'noisy' : isCharging ? 'charging' : 'valid',
          sourceProtocol: prev.sourceProtocol,
        };

        added.push(sample);

        const devSamples = [...cur.samples.filter((s) => s.deviceId === dev.id), sample];
        const summary = calculateConsumptionSummary(dev.id, devSamples, 'overall');
        const rule = getEffectiveRule(dev.id, cur.alertRules);
        const found = evaluateDeviceAlerts({
          device: dev,
          previousSample: prev,
          latestSample: sample,
          summary,
          rule,
          existingAlerts: [...cur.alerts, ...triggered],
          now,
        });
        triggered.push(...found);
      }

      if (added.length > 0) {
        setSamples((prev) => [...prev, ...added].slice(-1500));
        setDevices((prev) =>
          prev.map((d) =>
            added.some((s) => s.deviceId === d.id) ? { ...d, lastUpdatedAt: now } : d
          )
        );
      }
      if (triggered.length > 0) dispatchNewAlerts(triggered);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [settings.simulationRunning, settings.simulationTickSeconds, dispatchNewAlerts]);

  // Real Web Bluetooth GATT Scan
  const handleScanRealBle = useCallback(async () => {
    setBleError(null);
    if (!webBtStatus.supported) {
      setBleError(webBtStatus.reason);
      showToast('Web Bluetooth requires Chromium over HTTPS', 'warning');
      return;
    }

    setIsScanningBle(true);
    try {
      const session = await connectRealBleDevice({
        onBatteryUpdate: (deviceId, level, rawHex) => {
          const now = Date.now();
          const newSample: BatterySample = {
            id: `ble-${deviceId}-${now}`,
            deviceId,
            timestamp: now,
            overallLevel: level,
            leftLevel: null,
            rightLevel: null,
            caseLevel: null,
            isCharging: false,
            isLeftCharging: false,
            isRightCharging: false,
            isCaseCharging: false,
            isSimulated: false,
            rawPayloadHex: rawHex,
            qualityFlag: 'valid',
            sourceProtocol: 'BLE BAS 0x180F',
          };
          setSamples((prev) => [...prev, newSample]);
          setDevices((prev) =>
            prev.map((d) => (d.id === deviceId ? { ...d, lastUpdatedAt: now } : d))
          );
        },
        onDisconnect: (deviceId) => {
          setDevices((prev) =>
            prev.map((d) =>
              d.id === deviceId ? { ...d, connectionState: 'disconnected' } : d
            )
          );
          const dev = stateRef.current.devices.find((d) => d.id === deviceId);
          if (dev) {
            const rule = getEffectiveRule(deviceId, stateRef.current.alertRules);
            if (rule.enabled && rule.notifyDisconnect) {
              dispatchNewAlerts([
                {
                  id: `alt-ble-dc-${Date.now()}`,
                  deviceId,
                  deviceName: dev.name,
                  type: 'disconnected',
                  severity: 'warning',
                  title: `${dev.name} disconnected`,
                  message: 'Web Bluetooth GATT link closed.',
                  timestamp: Date.now(),
                  read: false,
                  isSimulated: false,
                },
              ]);
            }
          }
        },
      });

      bleSessionsRef.current.set(session.device.id, session);
      setDevices((prev) => {
        const exists = prev.some((d) => d.id === session.device.id);
        return exists
          ? prev.map((d) => (d.id === session.device.id ? session.device : d))
          : [session.device, ...prev];
      });

      if (session.initialLevel !== null) {
        setSamples((prev) => [
          ...prev,
          {
            id: `ble-init-${session.device.id}-${Date.now()}`,
            deviceId: session.device.id,
            timestamp: Date.now(),
            overallLevel: session.initialLevel,
            leftLevel: null,
            rightLevel: null,
            caseLevel: null,
            isCharging: false,
            isLeftCharging: false,
            isRightCharging: false,
            isCaseCharging: false,
            isSimulated: false,
            rawPayloadHex: session.initialRawHex,
            qualityFlag: 'gap_boundary',
            sourceProtocol: 'BLE BAS 0x180F',
          },
        ]);
        showToast(`Connected ${session.device.name} (${session.initialLevel}%)`, 'info');
      } else {
        showToast(`${session.device.name} connected (no 0x180F battery service)`, 'warning');
      }
      setActiveTab('dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bluetooth connection failed.';
      if (!/cancel/i.test(msg)) {
        setBleError(msg);
      }
    } finally {
      setIsScanningBle(false);
    }
  }, [webBtStatus, showToast, dispatchNewAlerts]);

  // Interactive Event Simulator handler
  const handleSimulateEvent = useCallback(
    (
      deviceId: string,
      action:
        | 'discharge_5'
        | 'spike_drain'
        | 'toggle_charging'
        | 'toggle_case_charging'
        | 'uneven_tws_drain'
        | 'disconnect_gap'
        | 'inject_noise'
    ) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      const prev = latestSamples[deviceId];
      const now = Math.max(Date.now(), (prev?.timestamp ?? 0) + 25 * 60 * 1000);

      if (action === 'disconnect_gap') {
        const nextState: WearableDevice['connectionState'] =
          device.connectionState === 'connected' ? 'disconnected' : 'connected';
        setDevices((list) =>
          list.map((d) =>
            d.id === deviceId
              ? { ...d, connectionState: nextState, lastUpdatedAt: Date.now() }
              : d
          )
        );
        const updatedDev = { ...device, connectionState: nextState };
        const rule = getEffectiveRule(deviceId, alertRules);
        const found = evaluateDeviceAlerts({
          device: updatedDev,
          previousConnectionState: device.connectionState,
          summary: summaries[deviceId],
          rule,
          existingAlerts: alerts,
          now: Date.now(),
        });
        dispatchNewAlerts(found);
        if (nextState === 'connected' && prev) {
          setSamples((list) => [
            ...list,
            {
              ...prev,
              id: `sim-gap-${deviceId}-${now}`,
              timestamp: now,
              qualityFlag: 'gap_boundary',
            },
          ]);
          showToast(`Reconnected ${device.name} with gap boundary`, 'info');
        } else {
          showToast(`Simulated disconnect on ${device.name}`, 'warning');
        }
        return;
      }

      if (!prev || prev.overallLevel === null) return;

      let nextOverall = prev.overallLevel;
      let nextLeft = prev.leftLevel;
      let nextRight = prev.rightLevel;
      let nextCase = prev.caseLevel;
      let isCharging = prev.isCharging;
      let isCaseCharging = prev.isCaseCharging;
      let qualityFlag: BatterySample['qualityFlag'] = 'valid';
      let note = '';

      if (action === 'discharge_5') {
        isCharging = false;
        nextOverall = Math.max(3, prev.overallLevel - 5);
        if (device.isTws) {
          nextLeft = Math.max(3, (prev.leftLevel ?? prev.overallLevel) - 5);
          nextRight = Math.max(3, (prev.rightLevel ?? prev.overallLevel) - 5);
        }
        note = `Recorded -5% discharge (${Math.round(nextOverall)}%)`;
      } else if (action === 'spike_drain') {
        isCharging = false;
        nextOverall = Math.max(2, prev.overallLevel - 15);
        if (device.isTws) {
          nextLeft = Math.max(2, (prev.leftLevel ?? prev.overallLevel) - 15);
          nextRight = Math.max(2, (prev.rightLevel ?? prev.overallLevel) - 15);
        }
        note = `Injected -15% abnormal drain spike`;
      } else if (action === 'toggle_charging') {
        isCharging = !prev.isCharging;
        qualityFlag = isCharging ? 'charging' : 'gap_boundary';
        if (isCharging) {
          nextOverall = Math.min(100, prev.overallLevel + 18);
          if (device.isTws) {
            nextLeft = Math.min(100, (prev.leftLevel ?? prev.overallLevel) + 18);
            nextRight = Math.min(100, (prev.rightLevel ?? prev.overallLevel) + 18);
          }
          note = `Charging started (${Math.round(nextOverall)}%)`;
        } else {
          note = 'Charging stopped; ETA tracking resumed';
        }
      } else if (action === 'toggle_case_charging' && device.isTws) {
        isCaseCharging = !prev.isCaseCharging;
        nextCase = isCaseCharging
          ? Math.min(100, (prev.caseLevel ?? 50) + 12)
          : prev.caseLevel;
        note = isCaseCharging ? `Case charging (${Math.round(nextCase ?? 0)}%)` : 'Case unplugged';
      } else if (action === 'uneven_tws_drain' && device.isTws) {
        isCharging = false;
        nextLeft = Math.max(2, (prev.leftLevel ?? prev.overallLevel) - 9);
        nextRight = Math.max(2, (prev.rightLevel ?? prev.overallLevel) - 2);
        nextOverall = Math.min(nextLeft, nextRight);
        note = `Uneven TWS drain: L ${Math.round(nextLeft)}% · R ${Math.round(nextRight)}%`;
      } else if (action === 'inject_noise') {
        nextOverall = Math.max(1, prev.overallLevel - 22);
        qualityFlag = 'noisy';
        note = 'Injected noisy outlier sample (excluded from ETA)';
      }

      const newSample: BatterySample = {
        id: `sim-ev-${deviceId}-${Date.now()}`,
        deviceId,
        timestamp: now,
        overallLevel: Math.round(nextOverall),
        leftLevel: nextLeft !== null ? Math.round(nextLeft) : null,
        rightLevel: nextRight !== null ? Math.round(nextRight) : null,
        caseLevel: nextCase !== null ? Math.round(nextCase) : null,
        isCharging,
        isLeftCharging: isCharging && device.isTws,
        isRightCharging: isCharging && device.isTws,
        isCaseCharging,
        isSimulated: true,
        rawPayloadHex: device.isTws
          ? `${toHexByte(nextLeft)} ${toHexByte(nextRight)} ${toHexByte(nextCase)}`
          : toHexByte(nextOverall),
        qualityFlag,
        sourceProtocol: prev.sourceProtocol,
      };

      const updatedDevSamples = [...(samplesByDevice[deviceId] ?? []), newSample];
      setSamples((list) => [...list, newSample]);
      setDevices((list) =>
        list.map((d) => (d.id === deviceId ? { ...d, lastUpdatedAt: Date.now() } : d))
      );

      const summary = calculateConsumptionSummary(deviceId, updatedDevSamples, 'overall');
      const rule = getEffectiveRule(deviceId, alertRules);
      const found = evaluateDeviceAlerts({
        device,
        previousSample: prev,
        latestSample: newSample,
        summary,
        rule,
        existingAlerts: alerts,
        now: Date.now(),
      });
      if (found.length > 0) {
        dispatchNewAlerts(found);
      } else {
        showToast(note, 'info');
      }
    },
    [devices, latestSamples, samplesByDevice, alertRules, alerts, summaries, dispatchNewAlerts, showToast]
  );

  const handleScanSimulatedNearby = () => {
    setIsScanningSim(true);
    window.setTimeout(() => {
      setIsScanningSim(false);
      if (nearbyDevices.length > 0) {
        showToast(`Found ${nearbyDevices.length} simulated nearby wearable(s)`, 'info');
      } else {
        showToast('All simulated nearby devices are already added', 'info');
      }
    }, 900);
  };

  const handlePairNearby = (deviceId: string) => {
    const dev = nearbyDevices.find((d) => d.id === deviceId);
    if (!dev) return;
    const now = Date.now();
    const paired: WearableDevice = {
      ...dev,
      isPaired: true,
      connectionState: 'connected',
      lastUpdatedAt: now,
    };
    setNearbyDevices((prev) => prev.filter((d) => d.id !== deviceId));
    setDevices((prev) => [paired, ...prev]);

    const startPct = dev.isTws ? 90 : 73;
    setSamples((prev) => [
      ...prev,
      {
        id: `sim-pair-${deviceId}-0`,
        deviceId,
        timestamp: now - 45 * 60 * 1000,
        overallLevel: Math.min(100, startPct + 6),
        leftLevel: dev.isTws ? 96 : null,
        rightLevel: dev.isTws ? 95 : null,
        caseLevel: dev.isTws ? 100 : null,
        isCharging: false,
        isLeftCharging: false,
        isRightCharging: false,
        isCaseCharging: false,
        isSimulated: true,
        rawPayloadHex: toHexByte(startPct + 6),
        qualityFlag: 'gap_boundary',
        sourceProtocol: dev.protocolUsed,
      },
      {
        id: `sim-pair-${deviceId}-1`,
        deviceId,
        timestamp: now,
        overallLevel: startPct,
        leftLevel: dev.isTws ? 92 : null,
        rightLevel: dev.isTws ? 90 : null,
        caseLevel: dev.isTws ? 100 : null,
        isCharging: false,
        isLeftCharging: false,
        isRightCharging: false,
        isCaseCharging: false,
        isSimulated: true,
        rawPayloadHex: toHexByte(startPct),
        qualityFlag: 'valid',
        sourceProtocol: dev.protocolUsed,
      },
    ]);
    showToast(`Added ${dev.name} to Battery Sense`, 'info');
  };

  const handleToggleConnection = (deviceId: string) => {
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev) return;
    if (dev.source === 'web_bluetooth') {
      const ble = bleSessionsRef.current.get(deviceId);
      if (dev.connectionState === 'connected' && ble) {
        ble.disconnect();
      } else {
        showToast('Use Scan real BLE to reconnect this peripheral', 'info');
      }
      return;
    }
    handleSimulateEvent(deviceId, 'disconnect_gap');
  };

  const handleRetryDetection = (deviceId: string) => {
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev) return;
    if (dev.batterySupport === 'unavailable') {
      showToast(`${dev.name}: still no supported battery protocol exposed`, 'warning');
    } else {
      showToast(`Verified ${dev.protocolUsed} on ${dev.name}`, 'info');
    }
  };

  const handleRemoveDevice = (deviceId: string) => {
    const ble = bleSessionsRef.current.get(deviceId);
    if (ble) {
      ble.disconnect();
      bleSessionsRef.current.delete(deviceId);
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    setSamples((prev) => prev.filter((s) => s.deviceId !== deviceId));
    showToast('Device removed from local storage', 'info');
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser Notifications API unavailable in this environment', 'warning');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      const granted = perm === 'granted';
      setSettings((prev) => ({ ...prev, browserNotificationsEnabled: granted }));
      showToast(granted ? 'Browser alerts enabled' : 'Notification permission declined', granted ? 'info' : 'warning');
    } catch {
      showToast('Could not request notification permission', 'warning');
    }
  };

  const handleResetDemoData = () => {
    const seed = buildInitialSimulatedFleet();
    setDevices(seed.devices);
    setNearbyDevices(seed.nearbyDevices);
    setSamples(seed.samples);
    setAlerts([]);
    showToast('Simulation data restored', 'info');
  };

  const handleClearAllHistory = () => {
    setSamples([]);
    setAlerts([]);
    showToast('Local sample history cleared', 'info');
  };

  const detailDevice = detailDeviceId ? devices.find((d) => d.id === detailDeviceId) ?? null : null;
  const inspectDevice = inspectDeviceId
    ? devices.find((d) => d.id === inspectDeviceId) ?? null
    : null;

  const pageTitle: Record<NavTab, string> = {
    dashboard: 'Dashboard',
    devices: 'Devices',
    analytics: 'Analytics',
    health: 'Battery Health',
    settings: 'Settings',
  };

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row transition-colors duration-200"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* Desktop Left Navigation Rail */}
      <aside
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:sticky lg:top-0 lg:h-screen"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Primary navigation"
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <BrandMark />
          <span className="text-base font-bold tracking-tight text-[var(--text)] whitespace-nowrap">
            Battery Sense
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t p-3 space-y-1.5" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setBlueprintOpen(true)}
            className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)] whitespace-nowrap"
            style={{ borderColor: 'var(--border)' }}
          >
            <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Kotlin Blueprint</span>
          </button>
          <div className="px-3 py-1 text-[11px] text-[var(--text-muted)]">
            {hasRealBleDevice ? 'Web BLE + Simulation' : 'Simulation Mode'}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top App Bar (≤56px) */}
        <header
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b px-4 backdrop-blur-md lg:px-8"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg) 88%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text)] lg:text-lg">
              {pageTitle[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBlueprintOpen(true)}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition-colors hover:bg-[var(--surface-hover)] lg:hidden"
              style={{ borderColor: 'var(--border)' }}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Blueprint
            </button>
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              aria-label={`Open alerts (${unreadAlerts.length} unread)`}
            >
              <Bell className="h-[18px] w-[18px] text-[var(--text-secondary)]" aria-hidden="true" />
              {unreadAlerts.length > 0 && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold"
                  style={{ backgroundColor: 'var(--bat-low)', color: '#FFFFFF' }}
                >
                  {unreadAlerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Screen Body */}
        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          <div className="mx-auto max-w-7xl">
            {activeTab === 'dashboard' && (
              <DashboardView
                devices={devices}
                latestSamples={latestSamples}
                summaries={summaries}
                unreadAlerts={unreadAlerts}
                simulationRunning={settings.simulationRunning}
                hasRealBleDevice={hasRealBleDevice}
                webBtSupported={webBtStatus.supported}
                isScanningBle={isScanningBle}
                onToggleSimulation={() =>
                  setSettings((prev) => ({
                    ...prev,
                    simulationRunning: !prev.simulationRunning,
                  }))
                }
                onScanRealBle={handleScanRealBle}
                onSelectDevice={(dev) => {
                  setDetailFocusSim(false);
                  setDetailDeviceId(dev.id);
                }}
                onInspectGatt={(dev) => setInspectDeviceId(dev.id)}
                onOpenAlerts={() => setAlertsOpen(true)}
                onOpenSimulator={(dev) => {
                  setDetailFocusSim(true);
                  setDetailDeviceId(dev.id);
                }}
              />
            )}

            {activeTab === 'devices' && (
              <DevicesView
                devices={devices}
                nearbyDevices={nearbyDevices}
                latestSamples={latestSamples}
                webBtSupported={webBtStatus.supported}
                webBtReason={webBtStatus.reason}
                isScanningBle={isScanningBle}
                isScanningSim={isScanningSim}
                bleError={bleError}
                onScanRealBle={handleScanRealBle}
                onScanSimulatedNearby={handleScanSimulatedNearby}
                onToggleConnection={handleToggleConnection}
                onPairNearby={handlePairNearby}
                onRetryDetection={handleRetryDetection}
                onInspectGatt={(dev) => setInspectDeviceId(dev.id)}
                onRemoveDevice={handleRemoveDevice}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsView
                devices={devices}
                samples={samples}
                summaries={summaries}
                health={healthMap}
              />
            )}

            {activeTab === 'health' && (
              <HealthView
                devices={devices}
                health={healthMap}
                latestSamples={latestSamples}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                devices={devices}
                alertRules={alertRules}
                onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                onUpdateAlertRule={(id, rule) =>
                  setAlertRules((prev) => ({ ...prev, [id]: rule }))
                }
                onResetAlertRule={(id) =>
                  setAlertRules((prev) => {
                    const next = { ...prev };
                    delete next[id];
                    return next;
                  })
                }
                onRequestNotificationPermission={handleRequestNotifications}
                onOpenKotlinBlueprint={() => setBlueprintOpen(true)}
                onResetDemoData={handleResetDemoData}
                onClearAllHistory={handleClearAllHistory}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (5 destinations, ≤64px thumb zone) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t backdrop-blur-md pb-safe lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
          borderColor: 'var(--border)',
        }}
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 transition-colors"
              style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              <span className="text-[10px] font-medium whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      {detailDevice && (
        <DeviceDetailSheet
          device={detailDevice}
          samples={samplesByDevice[detailDevice.id] ?? []}
          latestSample={latestSamples[detailDevice.id]}
          onClose={() => setDetailDeviceId(null)}
          onInspectGatt={(dev) => setInspectDeviceId(dev.id)}
          onSimulateEvent={handleSimulateEvent}
          initialFocusSimulator={detailFocusSim}
        />
      )}

      {inspectDevice && (
        <GattInspectorModal
          device={inspectDevice}
          onClose={() => setInspectDeviceId(null)}
          onRetryDetection={handleRetryDetection}
        />
      )}

      {alertsOpen && (
        <AlertsDrawer
          alerts={alerts}
          onClose={() => setAlertsOpen(false)}
          onMarkAllRead={() =>
            setAlerts((prev) => prev.map((a) => ({ ...a, read: true })))
          }
          onClearAll={() => setAlerts([])}
        />
      )}

      {blueprintOpen && (
        <KotlinBlueprintModal onClose={() => setBlueprintOpen(false)} />
      )}

      {/* Transient Feedback Toast */}
      {toast && (
        <div
          className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-xl lg:bottom-6"
          style={{
            backgroundColor: 'var(--surface-raised)',
            borderColor:
              toast.severity === 'critical'
                ? 'var(--bat-low)'
                : toast.severity === 'warning'
                  ? 'var(--bat-mid)'
                  : 'var(--border-strong)',
            color: 'var(--text)',
          }}
          role="status"
          aria-live="polite"
        >
          <Activity
            className="h-3.5 w-3.5 shrink-0"
            style={{
              color:
                toast.severity === 'critical'
                  ? 'var(--bat-low)'
                  : toast.severity === 'warning'
                    ? 'var(--bat-mid)'
                    : 'var(--accent)',
            }}
            aria-hidden="true"
          />
          <span className="max-w-[75vw] truncate">{toast.title}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 text-[var(--text-muted)] hover:text-[var(--text)]"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
