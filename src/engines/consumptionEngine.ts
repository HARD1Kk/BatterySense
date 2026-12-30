import type {
  BatterySample,
  ChargingSession,
  ConsumptionSummary,
  DailyBucket,
  HourlyBucket,
} from '../types/battery';

const MAX_CONTINUOUS_GAP_MS = 95 * 60 * 1000; // 95 min max gap before segment breaks
const MIN_SEGMENT_DURATION_MS = 10 * 60 * 1000; // 10 min minimum span for rate calc
const MIN_VALID_SAMPLES = 2;

export type CellKey = 'overall' | 'left' | 'right' | 'case';

export function getCellLevel(sample: BatterySample, cell: CellKey): number | null {
  switch (cell) {
    case 'left':
      return sample.leftLevel;
    case 'right':
      return sample.rightLevel;
    case 'case':
      return sample.caseLevel;
    default:
      return sample.overallLevel;
  }
}

export function isCellCharging(sample: BatterySample, cell: CellKey): boolean {
  switch (cell) {
    case 'left':
      return sample.isLeftCharging || sample.isCharging;
    case 'right':
      return sample.isRightCharging || sample.isCharging;
    case 'case':
      return sample.isCaseCharging;
    default:
      return sample.isCharging;
  }
}

export interface DischargeRun {
  startTime: number;
  endTime: number;
  startLevel: number;
  endLevel: number;
  durationMs: number;
  consumedPct: number;
  drainPerHour: number;
  sampleCount: number;
}

/**
 * Splits samples into clean, continuous discharge runs.
 * Excludes charging periods, reconnect gaps, noisy spikes, and upward level jumps.
 */
export function extractDischargeRuns(
  samples: BatterySample[],
  cell: CellKey = 'overall'
): {
  runs: DischargeRun[];
  excludedChargingEvents: number;
  excludedGaps: number;
  excludedNoisySamples: number;
} {
  const sorted = [...samples]
    .filter((s) => getCellLevel(s, cell) !== null)
    .sort((a, b) => a.timestamp - b.timestamp);

  const runs: DischargeRun[] = [];
  let excludedChargingEvents = 0;
  let excludedGaps = 0;
  let excludedNoisySamples = 0;

  let activeRun: {
    startTime: number;
    endTime: number;
    startLevel: number;
    endLevel: number;
    sampleCount: number;
  } | null = null;

  const flushRun = () => {
    if (!activeRun) return;
    const durationMs = activeRun.endTime - activeRun.startTime;
    const consumedPct = activeRun.startLevel - activeRun.endLevel;
    if (durationMs >= MIN_SEGMENT_DURATION_MS && consumedPct > 0 && activeRun.sampleCount >= 2) {
      const hours = durationMs / (1000 * 60 * 60);
      const drainPerHour = consumedPct / hours;
      // Guard against physically impossible transient glitches (>120%/hr)
      if (drainPerHour <= 120) {
        runs.push({
          startTime: activeRun.startTime,
          endTime: activeRun.endTime,
          startLevel: activeRun.startLevel,
          endLevel: activeRun.endLevel,
          durationMs,
          consumedPct,
          drainPerHour: Number(drainPerHour.toFixed(2)),
          sampleCount: activeRun.sampleCount,
        });
      }
    }
    activeRun = null;
  };

  let prevSample: BatterySample | null = null;

  for (const sample of sorted) {
    const level = getCellLevel(sample, cell);
    if (level === null) continue;

    if (sample.qualityFlag === 'noisy') {
      excludedNoisySamples += 1;
      continue;
    }

    if (isCellCharging(sample, cell) || sample.qualityFlag === 'charging') {
      excludedChargingEvents += 1;
      flushRun();
      prevSample = sample;
      continue;
    }

    if (sample.qualityFlag === 'gap_boundary') {
      excludedGaps += 1;
      flushRun();
      activeRun = {
        startTime: sample.timestamp,
        endTime: sample.timestamp,
        startLevel: level,
        endLevel: level,
        sampleCount: 1,
      };
      prevSample = sample;
      continue;
    }

    if (prevSample) {
      const dt = sample.timestamp - prevSample.timestamp;
      const prevLevel = getCellLevel(prevSample, cell);

      if (dt > MAX_CONTINUOUS_GAP_MS) {
        excludedGaps += 1;
        flushRun();
      } else if (prevLevel !== null && level > prevLevel + 2) {
        // Unannounced charge or dock rebound breaks the discharge run
        excludedChargingEvents += 1;
        flushRun();
      } else if (prevLevel !== null && level - prevLevel > 0) {
        // Tiny +1% ADC rebound: ignore rebound point without killing whole run
        excludedNoisySamples += 1;
        prevSample = sample;
        continue;
      }
    }

    if (!activeRun) {
      activeRun = {
        startTime: sample.timestamp,
        endTime: sample.timestamp,
        startLevel: level,
        endLevel: level,
        sampleCount: 1,
      };
    } else {
      activeRun.endTime = sample.timestamp;
      activeRun.endLevel = level;
      activeRun.sampleCount += 1;
    }

    prevSample = sample;
  }

  flushRun();

  return { runs, excludedChargingEvents, excludedGaps, excludedNoisySamples };
}

/**
 * Computes current active session consumption summary & ETA.
 * Only reports rate and ETA when sufficient clean discharge data is available.
 */
export function calculateConsumptionSummary(
  deviceId: string,
  samples: BatterySample[],
  cell: CellKey = 'overall'
): ConsumptionSummary {
  const validLevelSamples = samples
    .filter((s) => getCellLevel(s, cell) !== null)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (validLevelSamples.length === 0) {
    return {
      deviceId,
      cell,
      startLevel: null,
      currentLevel: null,
      totalConsumedPct: 0,
      monitoringDurationMs: 0,
      avgDrainPerHour: null,
      estimatedRemainingMs: null,
      sampleCount: 0,
      validSegmentCount: 0,
      excludedChargingEvents: 0,
      excludedGaps: 0,
      excludedNoisySamples: 0,
      hasSufficientData: false,
      insufficientReason: 'No battery measurements recorded yet.',
      latestDrainSpikePctPerHr: null,
    };
  }

  const latest = validLevelSamples[validLevelSamples.length - 1];
  const currentLevel = getCellLevel(latest, cell);
  const { runs, excludedChargingEvents, excludedGaps, excludedNoisySamples } =
    extractDischargeRuns(validLevelSamples, cell);

  // Use the most recent continuous run for active session start/duration if available,
  // or fall back to aggregate valid runs for average rate.
  const totalConsumedAcrossRuns = runs.reduce((acc, r) => acc + r.consumedPct, 0);
  const totalDurationMsAcrossRuns = runs.reduce((acc, r) => acc + r.durationMs, 0);
  const totalValidHours = totalDurationMsAcrossRuns / (1000 * 60 * 60);

  const mostRecentRun = runs.length > 0 ? runs[runs.length - 1] : null;
  const startLevel = mostRecentRun
    ? mostRecentRun.startLevel
    : getCellLevel(validLevelSamples[0], cell);
  const totalConsumedPct = mostRecentRun
    ? Number(mostRecentRun.consumedPct.toFixed(1))
    : Math.max(0, Number(((startLevel ?? 0) - (currentLevel ?? 0)).toFixed(1)));
  const monitoringDurationMs = mostRecentRun
    ? mostRecentRun.durationMs
    : validLevelSamples[validLevelSamples.length - 1].timestamp - validLevelSamples[0].timestamp;

  // Detect instant recent spike over the last two non-charging valid readings
  let latestDrainSpikePctPerHr: number | null = null;
  const cleanNonCharging = validLevelSamples.filter(
    (s) => s.qualityFlag !== 'noisy' && !isCellCharging(s, cell)
  );
  if (cleanNonCharging.length >= 2) {
    const a = cleanNonCharging[cleanNonCharging.length - 2];
    const b = cleanNonCharging[cleanNonCharging.length - 1];
    const dtHours = (b.timestamp - a.timestamp) / (1000 * 60 * 60);
    const drop = (getCellLevel(a, cell) ?? 0) - (getCellLevel(b, cell) ?? 0);
    if (dtHours > 0.01 && dtHours <= 2 && drop > 0) {
      latestDrainSpikePctPerHr = Number((drop / dtHours).toFixed(2));
    }
  }

  const hasSufficientData =
    validLevelSamples.length >= MIN_VALID_SAMPLES &&
    runs.length >= 1 &&
    totalDurationMsAcrossRuns >= MIN_SEGMENT_DURATION_MS &&
    totalConsumedAcrossRuns >= 1;

  if (!hasSufficientData) {
    let reason = 'Need at least 2 valid discharge readings spanning 10+ minutes.';
    if (isCellCharging(latest, cell)) {
      reason = 'Device is currently charging; rate pauses until discharging resumes.';
    } else if (runs.length === 0 && excludedGaps > 0) {
      reason = 'Recent measurement gap broke the discharge window.';
    }
    return {
      deviceId,
      cell,
      startLevel,
      currentLevel,
      totalConsumedPct,
      monitoringDurationMs,
      avgDrainPerHour: null,
      estimatedRemainingMs: null,
      sampleCount: validLevelSamples.length,
      validSegmentCount: runs.length,
      excludedChargingEvents,
      excludedGaps,
      excludedNoisySamples,
      hasSufficientData: false,
      insufficientReason: reason,
      latestDrainSpikePctPerHr,
    };
  }

  // Time-weighted average drain per hour
  const avgDrainPerHour = Number((totalConsumedAcrossRuns / totalValidHours).toFixed(2));
  const isChargingNow = isCellCharging(latest, cell);
  const estimatedRemainingMs =
    !isChargingNow && currentLevel !== null && avgDrainPerHour > 0.05
      ? Math.round((currentLevel / avgDrainPerHour) * 60 * 60 * 1000)
      : null;

  return {
    deviceId,
    cell,
    startLevel,
    currentLevel,
    totalConsumedPct,
    monitoringDurationMs,
    avgDrainPerHour,
    estimatedRemainingMs,
    sampleCount: validLevelSamples.length,
    validSegmentCount: runs.length,
    excludedChargingEvents,
    excludedGaps,
    excludedNoisySamples,
    hasSufficientData: true,
    insufficientReason: null,
    latestDrainSpikePctPerHr,
  };
}

export function extractChargingSessions(
  deviceId: string,
  samples: BatterySample[]
): ChargingSession[] {
  const sorted = [...samples]
    .filter((s) => s.overallLevel !== null)
    .sort((a, b) => a.timestamp - b.timestamp);

  const sessions: ChargingSession[] = [];
  let active: {
    startTime: number;
    endTime: number;
    startLevel: number;
    endLevel: number;
    isSimulated: boolean;
  } | null = null;

  const commit = () => {
    if (!active) return;
    const delta = active.endLevel - active.startLevel;
    const duration = active.endTime - active.startTime;
    if (delta >= 5 && duration >= 5 * 60 * 1000) {
      sessions.push({
        id: `chg-${deviceId}-${active.startTime}`,
        deviceId,
        startTime: active.startTime,
        endTime: active.endTime,
        startLevel: Math.round(active.startLevel),
        endLevel: Math.round(active.endLevel),
        deltaPct: Math.round(delta),
        durationMs: duration,
        reachedFull: active.endLevel >= 98,
        isSimulated: active.isSimulated,
      });
    }
    active = null;
  };

  for (const s of sorted) {
    const level = s.overallLevel!;
    if (s.isCharging || s.qualityFlag === 'charging') {
      if (!active) {
        active = {
          startTime: s.timestamp,
          endTime: s.timestamp,
          startLevel: level,
          endLevel: level,
          isSimulated: s.isSimulated,
        };
      } else if (s.timestamp - active.endTime > MAX_CONTINUOUS_GAP_MS) {
        commit();
        active = {
          startTime: s.timestamp,
          endTime: s.timestamp,
          startLevel: level,
          endLevel: level,
          isSimulated: s.isSimulated,
        };
      } else {
        active.endTime = s.timestamp;
        active.endLevel = Math.max(active.endLevel, level);
      }
    } else {
      commit();
    }
  }
  commit();

  return sessions.sort((a, b) => b.startTime - a.startTime);
}

export function buildHourlyBuckets(samples: BatterySample[]): HourlyBucket[] {
  const sorted = [...samples]
    .filter((s) => s.overallLevel !== null && s.qualityFlag !== 'noisy')
    .sort((a, b) => a.timestamp - b.timestamp);

  const buckets = new Map<
    number,
    { levels: number[]; drains: number[]; label: string; timestamp: number }
  >();

  for (let i = 0; i < sorted.length; i += 1) {
    const s = sorted[i];
    const hourDate = new Date(s.timestamp);
    hourDate.setMinutes(0, 0, 0);
    const key = hourDate.getTime();
    const label = hourDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (!buckets.has(key)) {
      buckets.set(key, { levels: [], drains: [], label, timestamp: key });
    }
    const bucket = buckets.get(key)!;
    bucket.levels.push(s.overallLevel!);

    if (i > 0) {
      const prev = sorted[i - 1];
      const dtHrs = (s.timestamp - prev.timestamp) / (1000 * 60 * 60);
      const drop = prev.overallLevel! - s.overallLevel!;
      if (
        !s.isCharging &&
        !prev.isCharging &&
        s.qualityFlag !== 'gap_boundary' &&
        dtHrs >= 0.05 &&
        dtHrs <= 1.8 &&
        drop > 0
      ) {
        bucket.drains.push(Math.min(60, drop / dtHrs));
      }
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((b) => ({
      label: b.label,
      timestamp: b.timestamp,
      avgLevel: Math.round(b.levels.reduce((sum, v) => sum + v, 0) / b.levels.length),
      drainPerHour:
        b.drains.length > 0
          ? Number((b.drains.reduce((sum, v) => sum + v, 0) / b.drains.length).toFixed(2))
          : 0,
    }));
}

export function buildDailyBuckets(samples: BatterySample[]): DailyBucket[] {
  const sorted = [...samples]
    .filter((s) => s.overallLevel !== null && s.qualityFlag !== 'noisy')
    .sort((a, b) => a.timestamp - b.timestamp);

  const map = new Map<
    string,
    { timestamp: number; consumed: number; dischargeHrs: number; chargingMin: number }
  >();

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dtMs = curr.timestamp - prev.timestamp;
    if (dtMs <= 0 || dtMs > MAX_CONTINUOUS_GAP_MS) continue;

    const d = new Date(curr.timestamp);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

    if (!map.has(key)) {
      map.set(key, { timestamp: d.getTime(), consumed: 0, dischargeHrs: 0, chargingMin: 0 });
    }
    const entry = map.get(key)!;
    if (curr.isCharging) {
      entry.chargingMin += dtMs / (1000 * 60);
    } else if (curr.qualityFlag !== 'gap_boundary') {
      const drop = prev.overallLevel! - curr.overallLevel!;
      if (drop >= 0) {
        entry.consumed += drop;
        entry.dischargeHrs += dtMs / (1000 * 60 * 60);
      }
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, v]) => {
      const avgDrain = v.dischargeHrs >= 0.25 ? v.consumed / v.dischargeHrs : 0;
      return {
        dateKey,
        label: new Date(v.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        consumedPct: Math.round(v.consumed),
        avgDrainPerHour: Number(avgDrain.toFixed(2)),
        estimatedRuntimeHours:
          avgDrain > 0.2 ? Number((100 / avgDrain).toFixed(1)) : null,
        chargingMinutes: Math.round(v.chargingMin),
      };
    });
}

export function formatDurationCompact(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return '—';
  const totalMinutes = Math.round(ms / (1000 * 60));
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours >= 48) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  }
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}
