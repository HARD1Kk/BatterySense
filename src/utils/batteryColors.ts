import type { DeviceCategory } from '../types/battery';

export interface BatterySemanticTone {
  label: string;
  cssColor: string;
  textClass: string;
  bgSoftStyle: { backgroundColor: string; color: string };
}

/**
 * Dynamic battery semantic colors (always paired with explicit text labels):
 * - Green: 70–100%
 * - Yellow/Amber: 30–69%
 * - Red: Below 30%
 */
export function getBatteryTone(level: number | null): BatterySemanticTone {
  if (level === null || Number.isNaN(level)) {
    return {
      label: 'Unavailable',
      cssColor: 'var(--text-muted)',
      textClass: 'text-[var(--text-muted)]',
      bgSoftStyle: {
        backgroundColor: 'var(--surface-raised)',
        color: 'var(--text-muted)',
      },
    };
  }
  if (level >= 70) {
    return {
      label: 'Good',
      cssColor: 'var(--bat-high)',
      textClass: 'text-[var(--bat-high)]',
      bgSoftStyle: {
        backgroundColor: 'var(--bat-high-soft)',
        color: 'var(--bat-high)',
      },
    };
  }
  if (level >= 30) {
    return {
      label: 'Moderate',
      cssColor: 'var(--bat-mid)',
      textClass: 'text-[var(--bat-mid)]',
      bgSoftStyle: {
        backgroundColor: 'var(--bat-mid-soft)',
        color: 'var(--bat-mid)',
      },
    };
  }
  return {
    label: level <= 15 ? 'Critical' : 'Low',
    cssColor: 'var(--bat-low)',
    textClass: 'text-[var(--bat-low)]',
    bgSoftStyle: {
      backgroundColor: 'var(--bat-low-soft)',
      color: 'var(--bat-low)',
    },
  };
}

export function getCategoryLabel(category: DeviceCategory): string {
  switch (category) {
    case 'tws_earbuds':
      return 'TWS Earbuds';
    case 'headphones':
      return 'Headphones';
    case 'neckband':
      return 'Neckband';
    case 'smartwatch':
      return 'Smartwatch';
    case 'fitness_band':
      return 'Fitness Band';
    case 'speaker':
      return 'Bluetooth Speaker';
    default:
      return 'Bluetooth Accessory';
  }
}

export function getHealthStatusLabel(status: 'good' | 'fair' | 'degrading' | 'insufficient_data'): {
  label: string;
  color: string;
} {
  switch (status) {
    case 'good':
      return { label: 'Healthy trend (Estimate)', color: 'var(--bat-high)' };
    case 'fair':
      return { label: 'Minor wear (Estimate)', color: 'var(--bat-mid)' };
    case 'degrading':
      return { label: 'Degrading trend (Estimate)', color: 'var(--bat-low)' };
    default:
      return { label: 'Insufficient data', color: 'var(--text-muted)' };
  }
}
