import assert from 'node:assert/strict';
import { evaluateDeviceAlerts, getEffectiveRule } from '../engines/alertEngine';
import { calculateConsumptionSummary, extractChargingSessions, extractDischargeRuns } from '../engines/consumptionEngine';
import { analyzeBatteryHealth } from '../engines/healthEngine';
import type { BatterySample, WearableDevice } from '../types/battery';

const HOUR = 60 * 60 * 1000;
const BASE = Date.UTC(2026, 11, 20, 8, 0, 0);

function makeSample(
  id: string,
  offsetHours: number,
  overall: number,
  overrides: Partial<BatterySample> = {}
): BatterySample {
  return {
    id,
    deviceId: 'dev-1',
    timestamp: BASE + offsetHours * HOUR,
    overallLevel: overall,
    leftLevel: null,
    rightLevel: null,
    caseLevel: null,
    isCharging: false,
    isLeftCharging: false,
    isRightCharging: false,
    isCaseCharging: false,
    isSimulated: true,
    rawPayloadHex: null,
    qualityFlag: 'valid',
    sourceProtocol: 'BLE BAS 0x180F',
    ...overrides,
  };
}

const mockDevice: WearableDevice = {
  id: 'dev-1',
  name: 'Test Buds',
  brand: 'Realme',
  model: 'Air',
  category: 'tws_earbuds',
  addressHint: '00:11',
  connectionState: 'connected',
  batterySupport: 'full_multi_cell',
  protocolUsed: 'BLE BAS',
  protocolChain: ['BLE BAS'],
  unavailableReason: null,
  source: 'simulated',
  isPaired: true,
  isTws: true,
  supportsChargingState: true,
  supportsCaseBattery: true,
  designCapacityMah: 60,
  nominalRuntimeHours: 8,
  capabilities: [],
  lastUpdatedAt: BASE,
};

// 1. Prompt example check: 100% -> 75% in 2 hours = 12.5%/hr, ETA = 6 hours
{
  const samples = [
    makeSample('1', 0, 100),
    makeSample('2', 1, 87.5),
    makeSample('3', 2, 75),
  ];
  const summary = calculateConsumptionSummary('dev-1', samples, 'overall');
  assert.equal(summary.hasSufficientData, true);
  assert.equal(summary.startLevel, 100);
  assert.equal(summary.currentLevel, 75);
  assert.equal(summary.totalConsumedPct, 25);
  assert.equal(summary.avgDrainPerHour, 12.5);
  assert.equal(summary.estimatedRemainingMs, 6 * HOUR);
}

// 2. Charging & gap exclusion check
{
  const samples = [
    makeSample('1', 0, 80),
    makeSample('2', 1, 70),
    makeSample('3', 1.2, 85, { isCharging: true, qualityFlag: 'charging' }),
    makeSample('4', 1.5, 100, { isCharging: true, qualityFlag: 'charging' }),
    makeSample('5', 6, 95, { qualityFlag: 'gap_boundary' }),
    makeSample('6', 7, 85),
  ];
  const { runs, excludedChargingEvents, excludedGaps } = extractDischargeRuns(samples);
  assert.equal(runs.length, 2);
  assert.equal(excludedChargingEvents, 2);
  assert.equal(excludedGaps, 1);
  const sessions = extractChargingSessions('dev-1', samples);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].reachedFull, true);
}

// 3. Noisy outlier rejection & insufficient data guard
{
  const single = [makeSample('1', 0, 90)];
  const summarySingle = calculateConsumptionSummary('dev-1', single, 'overall');
  assert.equal(summarySingle.hasSufficientData, false);
  assert.equal(summarySingle.avgDrainPerHour, null);
  assert.equal(summarySingle.estimatedRemainingMs, null);

  const noisy = [
    makeSample('1', 0, 90),
    makeSample('2', 0.5, 20, { qualityFlag: 'noisy' }),
    makeSample('3', 1, 80),
  ];
  const summaryNoisy = calculateConsumptionSummary('dev-1', noisy, 'overall');
  assert.equal(summaryNoisy.excludedNoisySamples, 1);
  assert.equal(summaryNoisy.avgDrainPerHour, 10);
}

// 4. Health degradation & abnormal drain detection
{
  const samples: BatterySample[] = [];
  let idx = 1;
  // 3 baseline runs at 10%/hr, then 3 degraded runs at 15%/hr
  for (let d = 0; d < 6; d += 1) {
    const rate = d < 3 ? 10 : 15;
    const t0 = d * 12;
    samples.push(makeSample(`h-${idx++}`, t0, 100, { qualityFlag: 'gap_boundary' }));
    samples.push(makeSample(`h-${idx++}`, t0 + 1, 100 - rate));
    samples.push(makeSample(`h-${idx++}`, t0 + 2, 100 - rate * 2));
  }
  const health = analyzeBatteryHealth(mockDevice, samples, 14);
  assert.equal(health.isEstimate, true);
  assert.equal(health.baselineDrainPerHour, 10);
  assert.equal(health.recentDrainPerHour, 15);
  assert.ok((health.degradationPctEstimate ?? 0) > 20);
  assert.ok(health.abnormalDrainCount >= 3);
  assert.equal(health.estimatedEffectiveCapacityMah !== null, true);
}

// 5. Smart alerts trigger & cooldown deduplication
{
  const rule = getEffectiveRule('dev-1', {});
  const lowSample = makeSample('a-1', 2, 10);
  const summary = calculateConsumptionSummary('dev-1', [makeSample('a-0', 0, 40), lowSample]);
  const firstAlerts = evaluateDeviceAlerts({
    device: mockDevice,
    latestSample: lowSample,
    summary,
    rule,
    existingAlerts: [],
    now: BASE + 2 * HOUR,
  });
  assert.ok(firstAlerts.some((a) => a.type === 'critical_battery'));

  const deduped = evaluateDeviceAlerts({
    device: mockDevice,
    latestSample: lowSample,
    summary,
    rule,
    existingAlerts: firstAlerts,
    now: BASE + 2 * HOUR + 60_000,
  });
  assert.equal(deduped.some((a) => a.type === 'critical_battery'), false);
}

console.log('ALL BATTERY SENSE ENGINE TESTS PASSED (5/5)');
