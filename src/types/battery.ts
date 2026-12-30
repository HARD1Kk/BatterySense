export type DeviceCategory =
  | 'tws_earbuds'
  | 'headphones'
  | 'neckband'
  | 'smartwatch'
  | 'fitness_band'
  | 'speaker'
  | 'other';

export type ConnectionState = 'connected' | 'disconnected' | 'connecting';

export type BatterySupportLevel =
  | 'full_multi_cell'
  | 'standard_ble'
  | 'single_level_limited'
  | 'unavailable';

export type DataSource = 'simulated' | 'web_bluetooth';

export type SampleQuality = 'valid' | 'noisy' | 'gap_boundary' | 'charging';

export type ThemeSurface = 'oled' | 'dark' | 'light';

export type AccentPalette = 'cyan' | 'emerald' | 'cobalt' | 'amber';

export type NavTab = 'dashboard' | 'devices' | 'analytics' | 'health' | 'settings';

export type TimeRangePreset = '24h' | '7d' | '30d' | 'custom';

export interface GattCharacteristicInfo {
  uuid: string;
  name: string;
  properties: string[];
  lastRawHex: string | null;
  decodedValue: string | null;
  supported: boolean;
}

export interface GattServiceInfo {
  uuid: string;
  name: string;
  isStandard: boolean;
  characteristics: GattCharacteristicInfo[];
}

export interface WearableDevice {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  category: DeviceCategory;
  addressHint: string;
  connectionState: ConnectionState;
  batterySupport: BatterySupportLevel;
  protocolUsed: string;
  protocolChain: string[];
  unavailableReason: string | null;
  source: DataSource;
  isPaired: boolean;
  isTws: boolean;
  supportsChargingState: boolean;
  supportsCaseBattery: boolean;
  designCapacityMah: number | null;
  nominalRuntimeHours: number | null;
  capabilities: GattServiceInfo[];
  lastUpdatedAt: number | null;
  lastScanError?: string | null;
}

export interface BatterySample {
  id: string;
  deviceId: string;
  timestamp: number;
  overallLevel: number | null;
  leftLevel: number | null;
  rightLevel: number | null;
  caseLevel: number | null;
  isCharging: boolean;
  isLeftCharging: boolean;
  isRightCharging: boolean;
  isCaseCharging: boolean;
  isSimulated: boolean;
  rawPayloadHex: string | null;
  qualityFlag: SampleQuality;
  sourceProtocol: string;
}

export interface ConsumptionSummary {
  deviceId: string;
  cell: 'overall' | 'left' | 'right' | 'case';
  startLevel: number | null;
  currentLevel: number | null;
  totalConsumedPct: number;
  monitoringDurationMs: number;
  avgDrainPerHour: number | null;
  estimatedRemainingMs: number | null;
  sampleCount: number;
  validSegmentCount: number;
  excludedChargingEvents: number;
  excludedGaps: number;
  excludedNoisySamples: number;
  hasSufficientData: boolean;
  insufficientReason: string | null;
  latestDrainSpikePctPerHr: number | null;
}

export interface ChargingSession {
  id: string;
  deviceId: string;
  startTime: number;
  endTime: number;
  startLevel: number;
  endLevel: number;
  deltaPct: number;
  durationMs: number;
  reachedFull: boolean;
  isSimulated: boolean;
}

export interface BatteryHealthEstimate {
  deviceId: string;
  status: 'good' | 'fair' | 'degrading' | 'insufficient_data';
  estimatedScore: number | null;
  dischargeConsistencyPct: number | null;
  drainStdDev: number | null;
  abnormalDrainCount: number;
  baselineDrainPerHour: number | null;
  recentDrainPerHour: number | null;
  degradationPctEstimate: number | null;
  estimatedEffectiveCapacityMah: number | null;
  capacityNote: string;
  chargingHabits: {
    sessionCount: number;
    deepDischargeCount: number;
    fullTopUpCount: number;
    avgChargeGainPct: number | null;
    summary: string;
  };
  baselineCurve: Array<{ hour: number; pct: number }>;
  currentCurve: Array<{ hour: number; pct: number }>;
  totalValidDischargeHours: number;
  cycleEquivalentCount: number;
  isEstimate: true;
  disclaimer: string;
}

export interface DeviceAlertRule {
  deviceId: string; // 'default' or specific device id
  enabled: boolean;
  lowThresholdPct: number;
  criticalThresholdPct: number;
  abnormalDrainPctPerHr: number;
  notifyFullCharge: boolean;
  notifyDisconnect: boolean;
  notifyUnavailable: boolean;
}

export type AlertType =
  | 'low_battery'
  | 'critical_battery'
  | 'abnormal_drain'
  | 'fully_charged'
  | 'disconnected'
  | 'monitoring_unavailable';

export interface AlertEvent {
  id: string;
  deviceId: string;
  deviceName: string;
  type: AlertType;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  isSimulated: boolean;
}

export interface AppSettings {
  surface: ThemeSurface;
  accent: AccentPalette;
  browserNotificationsEnabled: boolean;
  simulationRunning: boolean;
  simulationTickSeconds: number;
  simulationDrainMultiplier: number;
  simulationNoiseEnabled: boolean;
  hasDismissedSplash: boolean;
  hasSeenBlueprintIntro: boolean;
}

export interface HourlyBucket {
  label: string;
  timestamp: number;
  drainPerHour: number;
  avgLevel: number;
}

export interface DailyBucket {
  dateKey: string;
  label: string;
  consumedPct: number;
  avgDrainPerHour: number;
  estimatedRuntimeHours: number | null;
  chargingMinutes: number;
}
