import type {
  AlertEvent,
  AlertType,
  BatterySample,
  ConsumptionSummary,
  DeviceAlertRule,
  WearableDevice,
} from '../types/battery';

const COOLDOWN_MS = 10 * 60 * 1000; // Prevent duplicate alerts within 10 minutes

export function getEffectiveRule(
  deviceId: string,
  rules: Record<string, DeviceAlertRule>
): DeviceAlertRule {
  return (
    rules[deviceId] ??
    rules.default ?? {
      deviceId: 'default',
      enabled: true,
      lowThresholdPct: 25,
      criticalThresholdPct: 12,
      abnormalDrainPctPerHr: 18,
      notifyFullCharge: true,
      notifyDisconnect: true,
      notifyUnavailable: true,
    }
  );
}

export function evaluateDeviceAlerts(params: {
  device: WearableDevice;
  previousConnectionState?: WearableDevice['connectionState'];
  previousSample?: BatterySample | null;
  latestSample?: BatterySample | null;
  summary: ConsumptionSummary;
  rule: DeviceAlertRule;
  existingAlerts: AlertEvent[];
  now?: number;
}): AlertEvent[] {
  const {
    device,
    previousConnectionState,
    previousSample,
    latestSample,
    summary,
    rule,
    existingAlerts,
    now = Date.now(),
  } = params;

  if (!rule.enabled) return [];

  const isRecentlySent = (type: AlertType) =>
    existingAlerts.some(
      (a) => a.deviceId === device.id && a.type === type && now - a.timestamp < COOLDOWN_MS
    );

  const generated: AlertEvent[] = [];

  const pushAlert = (
    type: AlertType,
    severity: AlertEvent['severity'],
    title: string,
    message: string
  ) => {
    if (isRecentlySent(type)) return;
    generated.push({
      id: `alt-${device.id}-${type}-${now}-${Math.floor(Math.random() * 1000)}`,
      deviceId: device.id,
      deviceName: device.name,
      type,
      severity,
      title,
      message,
      timestamp: now,
      read: false,
      isSimulated: device.source === 'simulated',
    });
  };

  if (
    rule.notifyUnavailable &&
    device.batterySupport === 'unavailable' &&
    device.connectionState === 'connected'
  ) {
    pushAlert(
      'monitoring_unavailable',
      'info',
      `${device.name} unsupported`,
      device.unavailableReason ?? 'Device does not expose readable battery telemetry.'
    );
  }

  if (
    rule.notifyDisconnect &&
    previousConnectionState === 'connected' &&
    device.connectionState === 'disconnected'
  ) {
    pushAlert(
      'disconnected',
      'warning',
      `${device.name} disconnected`,
      'Live battery monitoring paused until the wearable reconnects.'
    );
  }

  if (latestSample && latestSample.overallLevel !== null) {
    const level = latestSample.overallLevel;
    const prevLevel = previousSample?.overallLevel ?? null;

    if (!latestSample.isCharging && level <= rule.criticalThresholdPct) {
      pushAlert(
        'critical_battery',
        'critical',
        `${device.name} critical (${Math.round(level)}%)`,
        `Below critical threshold of ${rule.criticalThresholdPct}%. Charge soon to avoid shutdown.`
      );
    } else if (!latestSample.isCharging && level <= rule.lowThresholdPct) {
      pushAlert(
        'low_battery',
        'warning',
        `${device.name} low (${Math.round(level)}%)`,
        `Reached your low battery threshold of ${rule.lowThresholdPct}%.`
      );
    }

    if (
      rule.notifyFullCharge &&
      latestSample.isCharging &&
      level >= 100 &&
      (prevLevel === null || prevLevel < 100)
    ) {
      pushAlert(
        'fully_charged',
        'info',
        `${device.name} fully charged`,
        'Battery reached 100%. Unplugging helps minimize high-voltage dwell.'
      );
    }
  }

  const spikeRate = summary.latestDrainSpikePctPerHr ?? summary.avgDrainPerHour;
  if (
    latestSample &&
    !latestSample.isCharging &&
    spikeRate !== null &&
    spikeRate > rule.abnormalDrainPctPerHr
  ) {
    pushAlert(
      'abnormal_drain',
      'warning',
      `High drain on ${device.name}`,
      `Observed ${spikeRate.toFixed(1)}%/hr discharge rate, exceeding rule limit of ${rule.abnormalDrainPctPerHr}%/hr.`
    );
  }

  return generated;
}
