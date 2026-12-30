import type { BatteryHealthEstimate, BatterySample, WearableDevice } from '../types/battery';
import { extractChargingSessions, extractDischargeRuns } from './consumptionEngine';

const MIN_RUNS_FOR_HEALTH = 3;
const MIN_RUNS_FOR_CAPACITY_ESTIMATE = 6;
const MIN_HOURS_FOR_CAPACITY_ESTIMATE = 8;

const HEALTH_DISCLAIMER =
  'Behavioral estimate derived from observed discharge rates and charging patterns. Most Bluetooth wearables do not expose direct chemical cell capacity or hardware cycle counts.';

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Estimates battery health behavior strictly from observed discharge runs & charging sessions.
 * Never confuses current battery charge percentage with chemical battery health.
 */
export function analyzeBatteryHealth(
  device: WearableDevice,
  samples: BatterySample[],
  abnormalThresholdPctPerHr: number
): BatteryHealthEstimate {
  if (device.batterySupport === 'unavailable') {
    return {
      deviceId: device.id,
      status: 'insufficient_data',
      estimatedScore: null,
      dischargeConsistencyPct: null,
      drainStdDev: null,
      abnormalDrainCount: 0,
      baselineDrainPerHour: null,
      recentDrainPerHour: null,
      degradationPctEstimate: null,
      estimatedEffectiveCapacityMah: null,
      capacityNote: 'Battery reporting is unavailable for this device.',
      chargingHabits: {
        sessionCount: 0,
        deepDischargeCount: 0,
        fullTopUpCount: 0,
        avgChargeGainPct: null,
        summary: 'No charging telemetry accessible.',
      },
      baselineCurve: [],
      currentCurve: [],
      totalValidDischargeHours: 0,
      cycleEquivalentCount: 0,
      isEstimate: true,
      disclaimer: HEALTH_DISCLAIMER,
    };
  }

  const { runs } = extractDischargeRuns(samples, 'overall');
  const chargingSessions = extractChargingSessions(device.id, samples);
  const totalValidHours = runs.reduce((acc, r) => acc + r.durationMs, 0) / (1000 * 60 * 60);
  const totalConsumedPct = runs.reduce((acc, r) => acc + r.consumedPct, 0);
  const cycleEquivalentCount = Number((totalConsumedPct / 100).toFixed(1));

  const deepDischargeCount = chargingSessions.filter((s) => s.startLevel <= 15).length;
  const fullTopUpCount = chargingSessions.filter((s) => s.reachedFull).length;
  const avgChargeGainPct =
    chargingSessions.length > 0
      ? Math.round(mean(chargingSessions.map((s) => s.deltaPct)))
      : null;

  let habitSummary = 'Not enough charging sessions yet.';
  if (chargingSessions.length > 0) {
    const parts: string[] = [];
    if (deepDischargeCount > 0) {
      parts.push(`${deepDischargeCount} deep discharge${deepDischargeCount > 1 ? 's' : ''} below 15%`);
    } else {
      parts.push('No deep discharges below 15%');
    }
    if (fullTopUpCount > 0) {
      parts.push(`${fullTopUpCount} full charge${fullTopUpCount > 1 ? 's' : ''}`);
    }
    if (avgChargeGainPct !== null) {
      parts.push(`avg +${avgChargeGainPct}% per charge`);
    }
    habitSummary = parts.join(' · ');
  }

  if (runs.length < MIN_RUNS_FOR_HEALTH) {
    return {
      deviceId: device.id,
      status: 'insufficient_data',
      estimatedScore: null,
      dischargeConsistencyPct: null,
      drainStdDev: null,
      abnormalDrainCount: 0,
      baselineDrainPerHour: null,
      recentDrainPerHour: null,
      degradationPctEstimate: null,
      estimatedEffectiveCapacityMah: null,
      capacityNote: `Collect at least ${MIN_RUNS_FOR_HEALTH} clean discharge sessions (${runs.length}/${MIN_RUNS_FOR_HEALTH} recorded).`,
      chargingHabits: {
        sessionCount: chargingSessions.length,
        deepDischargeCount,
        fullTopUpCount,
        avgChargeGainPct,
        summary: habitSummary,
      },
      baselineCurve: [],
      currentCurve: [],
      totalValidDischargeHours: Number(totalValidHours.toFixed(1)),
      cycleEquivalentCount,
      isEstimate: true,
      disclaimer: HEALTH_DISCLAIMER,
    };
  }

  const rates = runs.map((r) => r.drainPerHour);
  const avgRate = mean(rates);
  const deviation = stdDev(rates);
  const cv = avgRate > 0 ? deviation / avgRate : 0;
  const dischargeConsistencyPct = Math.max(0, Math.min(100, Math.round((1 - cv * 0.85) * 100)));

  // Split chronologically into earliest third (baseline) and latest third (recent)
  const chunk = Math.max(1, Math.floor(runs.length / 3));
  const baselineRuns = runs.slice(0, chunk);
  const recentRuns = runs.slice(-chunk);
  const baselineDrain = Number(mean(baselineRuns.map((r) => r.drainPerHour)).toFixed(2));
  const recentDrain = Number(mean(recentRuns.map((r) => r.drainPerHour)).toFixed(2));

  // Abnormal drain: exceeds user threshold OR >1.6x baseline rate
  const effectiveAnomalyLimit =
    baselineDrain > 0 ? Math.min(abnormalThresholdPctPerHr, baselineDrain * 1.65) : abnormalThresholdPctPerHr;
  const abnormalDrainCount = runs.filter(
    (r) => r.drainPerHour > effectiveAnomalyLimit && r.drainPerHour > Math.max(3, baselineDrain * 1.35)
  ).length;

  // Estimate relative degradation % (positive means faster drain than baseline)
  let degradationPctEstimate = 0;
  if (baselineDrain > 0.1 && recentDrain > baselineDrain) {
    degradationPctEstimate = Math.min(
      45,
      Number((((recentDrain - baselineDrain) / recentDrain) * 100).toFixed(1))
    );
  }

  // Compute composite behavioral estimate score (clearly labelled Estimate)
  const degradationPenalty = degradationPctEstimate * 1.4;
  const consistencyPenalty = (100 - dischargeConsistencyPct) * 0.25;
  const anomalyPenalty = Math.min(15, abnormalDrainCount * 3.5);
  const deepChargePenalty = Math.min(8, deepDischargeCount * 1.2);
  const estimatedScore = Math.max(
    45,
    Math.min(100, Math.round(100 - degradationPenalty - consistencyPenalty - anomalyPenalty - deepChargePenalty))
  );

  let status: BatteryHealthEstimate['status'] = 'good';
  if (estimatedScore < 72 || degradationPctEstimate >= 16) {
    status = 'degrading';
  } else if (estimatedScore < 86 || degradationPctEstimate >= 7) {
    status = 'fair';
  }

  // Estimated capacity: ONLY computed when design capacity is known AND enough hours/runs exist
  let estimatedEffectiveCapacityMah: number | null = null;
  let capacityNote = 'Design capacity reference unknown for this device.';
  if (device.designCapacityMah && device.designCapacityMah > 0) {
    if (
      runs.length >= MIN_RUNS_FOR_CAPACITY_ESTIMATE &&
      totalValidHours >= MIN_HOURS_FOR_CAPACITY_ESTIMATE
    ) {
      const ratio = Math.max(0.55, Math.min(1, 1 - degradationPctEstimate / 100));
      estimatedEffectiveCapacityMah = Math.round(device.designCapacityMah * ratio);
      capacityNote = `Relative estimate against ${device.designCapacityMah} mAh nominal spec (${runs.length} sessions).`;
    } else {
      capacityNote = `Needs ${MIN_RUNS_FOR_CAPACITY_ESTIMATE}+ discharge sessions and ${MIN_HOURS_FOR_CAPACITY_ESTIMATE}+ monitored hours.`;
    }
  }

  // Projected baseline vs current discharge curves (0..N hours)
  const horizonHours = Math.max(
    4,
    Math.min(24, Math.ceil(100 / Math.max(baselineDrain, 4.2)))
  );
  const stepCount = 8;
  const baselineCurve: Array<{ hour: number; pct: number }> = [];
  const currentCurve: Array<{ hour: number; pct: number }> = [];

  for (let i = 0; i <= stepCount; i += 1) {
    const h = Number(((horizonHours / stepCount) * i).toFixed(1));
    baselineCurve.push({
      hour: h,
      pct: Math.max(0, Math.round(100 - baselineDrain * h)),
    });
    currentCurve.push({
      hour: h,
      pct: Math.max(0, Math.round(100 - recentDrain * h)),
    });
  }

  return {
    deviceId: device.id,
    status,
    estimatedScore,
    dischargeConsistencyPct,
    drainStdDev: Number(deviation.toFixed(2)),
    abnormalDrainCount,
    baselineDrainPerHour: baselineDrain,
    recentDrainPerHour: recentDrain,
    degradationPctEstimate,
    estimatedEffectiveCapacityMah,
    capacityNote,
    chargingHabits: {
      sessionCount: chargingSessions.length,
      deepDischargeCount,
      fullTopUpCount,
      avgChargeGainPct,
      summary: habitSummary,
    },
    baselineCurve,
    currentCurve,
    totalValidDischargeHours: Number(totalValidHours.toFixed(1)),
    cycleEquivalentCount,
    isEstimate: true,
    disclaimer: HEALTH_DISCLAIMER,
  };
}
