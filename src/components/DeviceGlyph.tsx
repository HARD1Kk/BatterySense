import {
  Bluetooth,
  Headphones,
  Speaker,
  Watch,
  Activity,
  Radio,
  Ear,
} from 'lucide-react';
import type { DeviceCategory } from '../types/battery';

interface DeviceGlyphProps {
  category: DeviceCategory;
  className?: string;
}

export function DeviceGlyph({ category, className = 'h-5 w-5' }: DeviceGlyphProps) {
  switch (category) {
    case 'tws_earbuds':
      return <Ear className={className} aria-hidden="true" />;
    case 'headphones':
      return <Headphones className={className} aria-hidden="true" />;
    case 'neckband':
      return <Radio className={className} aria-hidden="true" />;
    case 'smartwatch':
      return <Watch className={className} aria-hidden="true" />;
    case 'fitness_band':
      return <Activity className={className} aria-hidden="true" />;
    case 'speaker':
      return <Speaker className={className} aria-hidden="true" />;
    default:
      return <Bluetooth className={className} aria-hidden="true" />;
  }
}
