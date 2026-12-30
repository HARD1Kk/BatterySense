import type {
  BatteryHealthEstimate,
  BatterySample,
  ConsumptionSummary,
  WearableDevice,
} from '../types/battery';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBatterySamplesCsv(params: {
  devices: WearableDevice[];
  samples: BatterySample[];
  rangeLabel: string;
}) {
  const deviceMap = new Map(params.devices.map((d) => [d.id, d]));
  const headers = [
    'timestamp_iso',
    'device_id',
    'device_name',
    'category',
    'source',
    'protocol',
    'overall_pct',
    'left_pct',
    'right_pct',
    'case_pct',
    'is_charging',
    'quality_flag',
    'raw_payload_hex',
  ];

  const rows = [...params.samples]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((s) => {
      const dev = deviceMap.get(s.deviceId);
      return [
        new Date(s.timestamp).toISOString(),
        s.deviceId,
        dev?.name ?? 'Unknown',
        dev?.category ?? 'other',
        s.isSimulated ? 'simulated' : 'web_bluetooth',
        s.sourceProtocol,
        s.overallLevel ?? '',
        s.leftLevel ?? '',
        s.rightLevel ?? '',
        s.caseLevel ?? '',
        s.isCharging,
        s.qualityFlag,
        s.rawPayloadHex ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

  const csv = [headers.join(','), ...rows].join('\n');
  const slug = params.rangeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(`battery-sense-logs-${slug}.csv`, csv, 'text/csv;charset=utf-8;');
}

export function exportAnalyticsJson(params: {
  devices: WearableDevice[];
  samples: BatterySample[];
  summaries: Record<string, ConsumptionSummary>;
  health: Record<string, BatteryHealthEstimate>;
  rangeLabel: string;
}) {
  const payload = {
    application: 'Battery Sense',
    exportedAt: new Date().toISOString(),
    range: params.rangeLabel,
    privacyNotice: 'Generated strictly locally on device; no measurements uploaded.',
    devices: params.devices.map((d) => ({
      id: d.id,
      name: d.name,
      brand: d.brand,
      model: d.model,
      category: d.category,
      source: d.source,
      protocolUsed: d.protocolUsed,
      batterySupport: d.batterySupport,
      unavailableReason: d.unavailableReason,
      consumptionSummary: params.summaries[d.id] ?? null,
      healthEstimate: params.health[d.id] ?? null,
    })),
    sampleCount: params.samples.length,
    samples: params.samples,
  };

  const slug = params.rangeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(
    `battery-sense-analytics-${slug}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8;'
  );
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/markdown;charset=utf-8;') {
  triggerDownload(filename, content, mimeType);
}
