import type { BatterySample, WearableDevice } from '../types/battery';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

function toHexByte(val: number | null): string {
  if (val === null) return '0x--';
  return `0x${Math.max(0, Math.min(100, Math.round(val)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase()}`;
}

/**
 * Generates deterministic, realistic 14-day telemetry history (with charging cycles,
 * overnight disconnect gaps, an abnormal drain spike, and gradual degradation on JBL Flip 6)
 * strictly labelled as Simulation Mode data.
 */
export function buildInitialSimulatedFleet(now: number = Date.now()): {
  devices: WearableDevice[];
  nearbyDevices: WearableDevice[];
  samples: BatterySample[];
} {
  const devices: WearableDevice[] = [
    {
      id: 'sim-realme-buds-air-6',
      name: 'Realme Buds Air 6 Pro',
      brand: 'Realme',
      model: 'RMA2401',
      category: 'tws_earbuds',
      addressHint: 'SIM-A4:C1:38:2B',
      connectionState: 'connected',
      batterySupport: 'full_multi_cell',
      protocolUsed: 'TWS Vendor Adapter + Fast Pair (Simulated)',
      protocolChain: [
        'BLE GATT BAS (0x180F) — not exposed',
        'Google Fast Pair (0xFE2C) — L/R/Case',
        'Realme Proprietary GATT (0xFF10)',
      ],
      unavailableReason: null,
      source: 'simulated',
      isPaired: true,
      isTws: true,
      supportsChargingState: true,
      supportsCaseBattery: true,
      designCapacityMah: 60,
      nominalRuntimeHours: 8,
      lastUpdatedAt: now - 2 * MINUTE_MS,
      capabilities: [
        {
          uuid: '0xFE2C',
          name: 'Google Fast Pair Service',
          isStandard: true,
          characteristics: [
            {
              uuid: '0xFE2C-BAT',
              name: 'TWS Multi-Cell Battery Notification',
              properties: ['NOTIFY', 'READ'],
              lastRawHex: '0x4E 0x4B 0x56',
              decodedValue: 'L 78% · R 75% · Case 86%',
              supported: true,
            },
          ],
        },
        {
          uuid: '0x180A',
          name: 'Device Information Service',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A29',
              name: 'Manufacturer Name',
              properties: ['READ'],
              lastRawHex: '0x52 0x65 0x61 0x6C 0x6D 0x65',
              decodedValue: 'Realme',
              supported: true,
            },
            {
              uuid: '0x2A26',
              name: 'Firmware Revision',
              properties: ['READ'],
              lastRawHex: '0x31 0x2E 0x34 0x2E 0x32',
              decodedValue: '1.4.2',
              supported: true,
            },
          ],
        },
        {
          uuid: '0xFF10',
          name: 'Vendor Telemetry Service',
          isStandard: false,
          characteristics: [
            {
              uuid: '0xFF12',
              name: 'Charging & Dock Flags',
              properties: ['NOTIFY'],
              lastRawHex: '0x00 0x01',
              decodedValue: 'L/R In-Ear · Case Closed',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-sony-xm5',
      name: 'Sony WH-1000XM5',
      brand: 'Sony',
      model: 'WH-1000XM5',
      category: 'headphones',
      addressHint: 'SIM-94:DB:56:1F',
      connectionState: 'connected',
      batterySupport: 'standard_ble',
      protocolUsed: 'HFP + Vendor GATT (Simulated)',
      protocolChain: [
        'BLE GATT BAS (0x180F / 0x2A19)',
        'HFP AT+IPHONEACCEV (10% fallback)',
        'Sony Sound Protocol (SPP)',
      ],
      unavailableReason: null,
      source: 'simulated',
      isPaired: true,
      isTws: false,
      supportsChargingState: true,
      supportsCaseBattery: false,
      designCapacityMah: 1200,
      nominalRuntimeHours: 30,
      lastUpdatedAt: now - 4 * MINUTE_MS,
      capabilities: [
        {
          uuid: '0x180F',
          name: 'Battery Service (BAS)',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A19',
              name: 'Battery Level',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x3E',
              decodedValue: '62%',
              supported: true,
            },
            {
              uuid: '0x2A1A',
              name: 'Battery Power State',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x02',
              decodedValue: 'Discharging',
              supported: true,
            },
          ],
        },
        {
          uuid: '0x180A',
          name: 'Device Information Service',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A24',
              name: 'Model Number',
              properties: ['READ'],
              lastRawHex: '0x58 0x4D 0x35',
              decodedValue: 'WH-1000XM5',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-pixel-watch-3',
      name: 'Pixel Watch 3',
      brand: 'Google',
      model: 'PW3-45',
      category: 'smartwatch',
      addressHint: 'SIM-48:D6:D5:8A',
      connectionState: 'connected',
      batterySupport: 'standard_ble',
      protocolUsed: 'BLE GATT BAS (0x180F / 0x2A19)',
      protocolChain: [
        'BLE GATT BAS (0x180F / 0x2A19)',
        'Companion Device Manager Association',
      ],
      unavailableReason: null,
      source: 'simulated',
      isPaired: true,
      isTws: false,
      supportsChargingState: true,
      supportsCaseBattery: false,
      designCapacityMah: 420,
      nominalRuntimeHours: 24,
      lastUpdatedAt: now - 1 * MINUTE_MS,
      capabilities: [
        {
          uuid: '0x180F',
          name: 'Battery Service (BAS)',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A19',
              name: 'Battery Level',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x1C',
              decodedValue: '28%',
              supported: true,
            },
            {
              uuid: '0x2A1A',
              name: 'Battery Power State',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x02',
              decodedValue: 'Discharging',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-amazfit-band-7',
      name: 'Amazfit Band 7',
      brand: 'Amazfit',
      model: 'A2177',
      category: 'fitness_band',
      addressHint: 'SIM-C8:2B:96:04',
      connectionState: 'connected',
      batterySupport: 'standard_ble',
      protocolUsed: 'BLE GATT BAS (0x180F / 0x2A19)',
      protocolChain: ['BLE GATT BAS (0x180F / 0x2A19)'],
      unavailableReason: null,
      source: 'simulated',
      isPaired: true,
      isTws: false,
      supportsChargingState: true,
      supportsCaseBattery: false,
      designCapacityMah: 232,
      nominalRuntimeHours: 288,
      lastUpdatedAt: now - 6 * MINUTE_MS,
      capabilities: [
        {
          uuid: '0x180F',
          name: 'Battery Service (BAS)',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A19',
              name: 'Battery Level',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x58',
              decodedValue: '88%',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-jbl-flip-6',
      name: 'JBL Flip 6',
      brand: 'JBL',
      model: 'FLIP6BLK',
      category: 'speaker',
      addressHint: 'SIM-70:99:1C:3E',
      connectionState: 'connected',
      batterySupport: 'single_level_limited',
      protocolUsed: 'HFP AT+IPHONEACCEV (Simulated)',
      protocolChain: [
        'BLE GATT BAS (0x180F) — not exposed',
        'HFP AT+IPHONEACCEV (10% discrete steps)',
      ],
      unavailableReason: null,
      source: 'simulated',
      isPaired: true,
      isTws: false,
      supportsChargingState: false,
      supportsCaseBattery: false,
      designCapacityMah: 4800,
      nominalRuntimeHours: 12,
      lastUpdatedAt: now - 5 * MINUTE_MS,
      capabilities: [
        {
          uuid: '0x0003-HFP',
          name: 'Classic HFP Audio Profile',
          isStandard: true,
          characteristics: [
            {
              uuid: 'AT+IPHONEACCEV',
              name: 'Vendor AT Battery Key (0–9 scale)',
              properties: ['NOTIFY'],
              lastRawHex: 'AT+IPHONEACCEV=1,1,4',
              decodedValue: 'Step 4/9 → ~50% (coarse)',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-legacy-car-kit',
      name: 'BT Audio Receiver (Legacy)',
      brand: null,
      model: 'CSR-A2DP',
      category: 'other',
      addressHint: 'SIM-00:1A:7D:DA',
      connectionState: 'connected',
      batterySupport: 'unavailable',
      protocolUsed: 'None',
      protocolChain: [
        'BLE GATT BAS (0x180F) — missing',
        'HFP AT+IPHONEACCEV — no reports emitted',
        'A2DP / AVRCP — no standard battery field',
      ],
      unavailableReason:
        'This Classic Bluetooth A2DP receiver does not advertise BLE Battery Service (0x180F) and does not transmit HFP battery AT events. Battery Sense cannot read its charge level.',
      source: 'simulated',
      isPaired: true,
      isTws: false,
      supportsChargingState: false,
      supportsCaseBattery: false,
      designCapacityMah: null,
      nominalRuntimeHours: null,
      lastUpdatedAt: null,
      capabilities: [
        {
          uuid: '0x110B',
          name: 'A2DP Audio Sink (Classic)',
          isStandard: true,
          characteristics: [
            {
              uuid: 'N/A',
              name: 'No battery telemetry characteristic',
              properties: [],
              lastRawHex: null,
              decodedValue: 'Unsupported by firmware',
              supported: false,
            },
          ],
        },
      ],
    },
  ];

  const nearbyDevices: WearableDevice[] = [
    {
      id: 'sim-oneplus-buds-3',
      name: 'OnePlus Buds 3',
      brand: 'OnePlus',
      model: 'E509A',
      category: 'tws_earbuds',
      addressHint: 'SIM-2C:FD:B3:91',
      connectionState: 'disconnected',
      batterySupport: 'full_multi_cell',
      protocolUsed: 'TWS Vendor Adapter (Simulated)',
      protocolChain: ['Google Fast Pair (0xFE2C)', 'OnePlus Vendor GATT'],
      unavailableReason: null,
      source: 'simulated',
      isPaired: false,
      isTws: true,
      supportsChargingState: true,
      supportsCaseBattery: true,
      designCapacityMah: 58,
      nominalRuntimeHours: 10,
      lastUpdatedAt: null,
      capabilities: [
        {
          uuid: '0xFE2C',
          name: 'Google Fast Pair Service',
          isStandard: true,
          characteristics: [
            {
              uuid: '0xFE2C-BAT',
              name: 'TWS Multi-Cell Battery Notification',
              properties: ['NOTIFY', 'READ'],
              lastRawHex: '0x5C 0x5A 0x64',
              decodedValue: 'L 92% · R 90% · Case 100%',
              supported: true,
            },
          ],
        },
      ],
    },
    {
      id: 'sim-garmin-265',
      name: 'Garmin Forerunner 265',
      brand: 'Garmin',
      model: 'FR265',
      category: 'smartwatch',
      addressHint: 'SIM-10:4F:A8:72',
      connectionState: 'disconnected',
      batterySupport: 'standard_ble',
      protocolUsed: 'BLE GATT BAS (0x180F / 0x2A19)',
      protocolChain: ['BLE GATT BAS (0x180F / 0x2A19)'],
      unavailableReason: null,
      source: 'simulated',
      isPaired: false,
      isTws: false,
      supportsChargingState: true,
      supportsCaseBattery: false,
      designCapacityMah: 300,
      nominalRuntimeHours: 312,
      lastUpdatedAt: null,
      capabilities: [
        {
          uuid: '0x180F',
          name: 'Battery Service (BAS)',
          isStandard: true,
          characteristics: [
            {
              uuid: '0x2A19',
              name: 'Battery Level',
              properties: ['READ', 'NOTIFY'],
              lastRawHex: '0x49',
              decodedValue: '73%',
              supported: true,
            },
          ],
        },
      ],
    },
  ];

  const samples: BatterySample[] = [];
  let seq = 1;
  const push = (s: Omit<BatterySample, 'id'>) => {
    samples.push({ ...s, id: `smp-${seq++}` });
  };

  // Build 14 days of realistic discharge/charge sessions per supported device
  const days = 14;
  for (let day = days; day >= 0; day -= 1) {
    const dayStart = now - day * 24 * HOUR_MS;
    const isToday = day === 0;
    const dayAgeFactor = (days - day) / days; // 0 (oldest) -> 1 (today)

    // 1. Realme Buds Air 6 Pro (TWS: L slightly faster drain due to mic/master role)
    {
      const baseRate = 12.2 + dayAgeFactor * 0.6;
      const runHours = isToday ? 2 : 5;
      let left = 100;
      let right = 100;
      let caseLvl = 94 - (day % 3) * 14;
      const sessionStart = isToday ? now - 2.05 * HOUR_MS : dayStart - 12 * HOUR_MS;
      const steps = isToday ? 8 : 10;
      const stepMs = (runHours * HOUR_MS) / steps;

      for (let i = 0; i <= steps; i += 1) {
        const ts = Math.min(now - 2 * MINUTE_MS, sessionStart + i * stepMs);
        if (i > 0) {
          const dtH = stepMs / HOUR_MS;
          const spike = day === 2 && i >= 6 && i <= 8 ? 1.55 : 1;
          left = Math.max(8, left - baseRate * 1.08 * dtH * spike);
          right = Math.max(10, right - baseRate * 0.94 * dtH * spike);
        }
        const overall = Math.round(Math.min(left, right));
        push({
          deviceId: 'sim-realme-buds-air-6',
          timestamp: ts,
          overallLevel: overall,
          leftLevel: Math.round(left),
          rightLevel: Math.round(right),
          caseLevel: Math.round(caseLvl),
          isCharging: false,
          isLeftCharging: false,
          isRightCharging: false,
          isCaseCharging: false,
          isSimulated: true,
          rawPayloadHex: `${toHexByte(left)} ${toHexByte(right)} ${toHexByte(caseLvl)}`,
          qualityFlag: i === 0 ? 'gap_boundary' : 'valid',
          sourceProtocol: 'Fast Pair (Simulated)',
        });
      }

      if (!isToday) {
        // Docked charging run back to 100%
        for (let c = 1; c <= 3; c += 1) {
          const ts = sessionStart + runHours * HOUR_MS + c * 20 * MINUTE_MS;
          const chLeft = Math.min(100, Math.round(left + (100 - left) * (c / 3)));
          const chRight = Math.min(100, Math.round(right + (100 - right) * (c / 3)));
          caseLvl = Math.max(12, caseLvl - 3);
          push({
            deviceId: 'sim-realme-buds-air-6',
            timestamp: ts,
            overallLevel: Math.min(chLeft, chRight),
            leftLevel: chLeft,
            rightLevel: chRight,
            caseLevel: Math.round(caseLvl),
            isCharging: true,
            isLeftCharging: true,
            isRightCharging: true,
            isCaseCharging: false,
            isSimulated: true,
            rawPayloadHex: `${toHexByte(chLeft)} ${toHexByte(chRight)} ${toHexByte(caseLvl)}`,
            qualityFlag: 'charging',
            sourceProtocol: 'Fast Pair (Simulated)',
          });
        }
      }
    }

    // 2. Sony WH-1000XM5 (steady ~3.4%/hr ANC drain)
    {
      const baseRate = 3.35 + (day % 4) * 0.12;
      const runHours = isToday ? 10.5 : 14;
      let level = isToday ? 98 : 96;
      const sessionStart = isToday ? now - 10.6 * HOUR_MS : dayStart - 16 * HOUR_MS;
      const steps = 10;
      const stepMs = (runHours * HOUR_MS) / steps;
      for (let i = 0; i <= steps; i += 1) {
        const ts = Math.min(now - 4 * MINUTE_MS, sessionStart + i * stepMs);
        if (i > 0) level = Math.max(12, level - baseRate * (stepMs / HOUR_MS));
        push({
          deviceId: 'sim-sony-xm5',
          timestamp: ts,
          overallLevel: Math.round(level),
          leftLevel: null,
          rightLevel: null,
          caseLevel: null,
          isCharging: false,
          isLeftCharging: false,
          isRightCharging: false,
          isCaseCharging: false,
          isSimulated: true,
          rawPayloadHex: toHexByte(level),
          qualityFlag: i === 0 ? 'gap_boundary' : 'valid',
          sourceProtocol: 'BLE BAS 0x180F',
        });
      }
      if (!isToday && day % 2 === 0) {
        for (let c = 1; c <= 3; c += 1) {
          const ts = sessionStart + runHours * HOUR_MS + c * 30 * MINUTE_MS;
          const chLvl = Math.min(100, Math.round(level + (100 - level) * (c / 3)));
          push({
            deviceId: 'sim-sony-xm5',
            timestamp: ts,
            overallLevel: chLvl,
            leftLevel: null,
            rightLevel: null,
            caseLevel: null,
            isCharging: true,
            isLeftCharging: false,
            isRightCharging: false,
            isCaseCharging: false,
            isSimulated: true,
            rawPayloadHex: toHexByte(chLvl),
            qualityFlag: 'charging',
            sourceProtocol: 'BLE BAS 0x180F',
          });
        }
      }
    }

    // 3. Pixel Watch 3 (higher drain ~4.3%/hr + deep discharges + 1 spike today)
    {
      const baseRate = 4.2 + dayAgeFactor * 0.45;
      const runHours = isToday ? 14 : 16;
      let level = isToday ? 92 : 98;
      const sessionStart = isToday ? now - 14.1 * HOUR_MS : dayStart - 19 * HOUR_MS;
      const steps = 10;
      const stepMs = (runHours * HOUR_MS) / steps;
      for (let i = 0; i <= steps; i += 1) {
        const ts = Math.min(now - 1 * MINUTE_MS, sessionStart + i * stepMs);
        if (i > 0) {
          const workoutBoost = day % 3 === 1 && i === 4 ? 1.7 : 1;
          level = Math.max(9, level - baseRate * (stepMs / HOUR_MS) * workoutBoost);
        }
        push({
          deviceId: 'sim-pixel-watch-3',
          timestamp: ts,
          overallLevel: Math.round(level),
          leftLevel: null,
          rightLevel: null,
          caseLevel: null,
          isCharging: false,
          isLeftCharging: false,
          isRightCharging: false,
          isCaseCharging: false,
          isSimulated: true,
          rawPayloadHex: toHexByte(level),
          qualityFlag: i === 0 ? 'gap_boundary' : 'valid',
          sourceProtocol: 'BLE BAS 0x180F',
        });
      }
      if (!isToday) {
        for (let c = 1; c <= 3; c += 1) {
          const ts = sessionStart + runHours * HOUR_MS + c * 22 * MINUTE_MS;
          const chLvl = Math.min(100, Math.round(level + (100 - level) * (c / 3)));
          push({
            deviceId: 'sim-pixel-watch-3',
            timestamp: ts,
            overallLevel: chLvl,
            leftLevel: null,
            rightLevel: null,
            caseLevel: null,
            isCharging: true,
            isLeftCharging: false,
            isRightCharging: false,
            isCaseCharging: false,
            isSimulated: true,
            rawPayloadHex: toHexByte(chLvl),
            qualityFlag: 'charging',
            sourceProtocol: 'BLE BAS 0x180F',
          });
        }
      }
    }

    // 4. Amazfit Band 7 (ultra-low drain ~0.35%/hr)
    {
      const baseRate = 0.35;
      const startDayLvl = Math.max(22, 100 - (14 - day) * 7.8);
      const startLvl = startDayLvl > 95 ? 100 : startDayLvl;
      const sessionStart = isToday ? now - 16 * HOUR_MS : dayStart - 16 * HOUR_MS;
      const steps = 4;
      const stepMs = 4 * HOUR_MS;
      for (let i = 0; i <= steps; i += 1) {
        const ts = Math.min(now - 6 * MINUTE_MS, sessionStart + i * stepMs);
        const lvl = Math.max(18, Math.round(startLvl - baseRate * (i * 4)));
        push({
          deviceId: 'sim-amazfit-band-7',
          timestamp: ts,
          overallLevel: lvl,
          leftLevel: null,
          rightLevel: null,
          caseLevel: null,
          isCharging: false,
          isLeftCharging: false,
          isRightCharging: false,
          isCaseCharging: false,
          isSimulated: true,
          rawPayloadHex: toHexByte(lvl),
          qualityFlag: i === 0 ? 'gap_boundary' : 'valid',
          sourceProtocol: 'BLE BAS 0x180F',
        });
      }
    }

    // 5. JBL Flip 6 (noticeably aging battery: baseline ~7.2%/hr -> recent ~10.8%/hr + variance)
    {
      const agingRate = 7.2 + dayAgeFactor * 3.8 + ((day % 3) - 1) * 1.4;
      const runHours = isToday ? 4.2 : 5.5;
      let level = 96;
      const sessionStart = isToday ? now - 4.3 * HOUR_MS : dayStart - 10 * HOUR_MS;
      const steps = 7;
      const stepMs = (runHours * HOUR_MS) / steps;
      for (let i = 0; i <= steps; i += 1) {
        const ts = Math.min(now - 5 * MINUTE_MS, sessionStart + i * stepMs);
        if (i > 0) level = Math.max(10, level - agingRate * (stepMs / HOUR_MS));
        // Round to coarse 5–10% style steps to simulate HFP AT+IPHONEACCEV granularity
        const reported = Math.max(10, Math.round(level / 5) * 5);
        push({
          deviceId: 'sim-jbl-flip-6',
          timestamp: ts,
          overallLevel: reported,
          leftLevel: null,
          rightLevel: null,
          caseLevel: null,
          isCharging: false,
          isLeftCharging: false,
          isRightCharging: false,
          isCaseCharging: false,
          isSimulated: true,
          rawPayloadHex: `AT+IPHONEACCEV=1,1,${Math.max(0, Math.min(9, Math.floor(reported / 10) - 1))}`,
          qualityFlag: i === 0 ? 'gap_boundary' : 'valid',
          sourceProtocol: 'HFP AT+IPHONEACCEV',
        });
      }
      if (!isToday && day % 2 === 1) {
        for (let c = 1; c <= 2; c += 1) {
          const ts = sessionStart + runHours * HOUR_MS + c * 40 * MINUTE_MS;
          const chLvl = Math.min(100, Math.round(level + (100 - level) * (c / 2)));
          push({
            deviceId: 'sim-jbl-flip-6',
            timestamp: ts,
            overallLevel: chLvl,
            leftLevel: null,
            rightLevel: null,
            caseLevel: null,
            isCharging: true,
            isLeftCharging: false,
            isRightCharging: false,
            isCaseCharging: false,
            isSimulated: true,
            rawPayloadHex: `AT+IPHONEACCEV=1,1,9`,
            qualityFlag: 'charging',
            sourceProtocol: 'HFP AT+IPHONEACCEV',
          });
        }
      }
    }
  }

  // Ensure Amazfit Band 7 latest reading matches its displayed 88% capability snapshot
  samples.push({
    id: `smp-${seq++}`,
    deviceId: 'sim-amazfit-band-7',
    timestamp: now - 6 * MINUTE_MS,
    overallLevel: 88,
    leftLevel: null,
    rightLevel: null,
    caseLevel: null,
    isCharging: false,
    isLeftCharging: false,
    isRightCharging: false,
    isCaseCharging: false,
    isSimulated: true,
    rawPayloadHex: '0x58',
    qualityFlag: 'valid',
    sourceProtocol: 'BLE BAS 0x180F',
  });

  // Update Realme Buds Air 6 Pro final reading so it matches the prompt example cleanly (75%)
  const realmeLast = [...samples].reverse().find((s) => s.deviceId === 'sim-realme-buds-air-6');
  if (realmeLast) {
    realmeLast.overallLevel = 75;
    realmeLast.leftLevel = 75;
    realmeLast.rightLevel = 78;
    realmeLast.caseLevel = 86;
    realmeLast.rawPayloadHex = `${toHexByte(75)} ${toHexByte(78)} ${toHexByte(86)}`;
  }

  return { devices, nearbyDevices, samples };
}
