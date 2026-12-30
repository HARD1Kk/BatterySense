import { Zap } from 'lucide-react';
import { getBatteryTone } from '../utils/batteryColors';

interface BatteryRingProps {
  level: number | null;
  size?: number;
  strokeWidth?: number;
  isCharging?: boolean;
  label?: string;
}

export function BatteryRing({
  level,
  size = 84,
  strokeWidth = 6,
  isCharging = false,
  label,
}: BatteryRingProps) {
  const tone = getBatteryTone(level);
  const clamped = level === null ? 0 : Math.max(0, Math.min(100, level));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={
        level === null
          ? 'Battery unavailable'
          : `${label ? `${label} ` : ''}Battery ${Math.round(clamped)} percent, ${tone.label}${
              isCharging ? ', charging' : ''
            }`
      }
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
        />
        {level !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={tone.cssColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset,stroke] duration-300 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        {level === null ? (
          <span className="font-mono text-sm font-medium text-[var(--text-muted)]">N/A</span>
        ) : (
          <div className="flex items-baseline gap-0.5">
            <span className="font-mono text-xl font-semibold tabular-nums text-[var(--text)]">
              {Math.round(clamped)}
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">%</span>
          </div>
        )}
        {isCharging && (
          <span
            className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium"
            style={{ color: 'var(--bat-high)' }}
          >
            <Zap className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            Chg
          </span>
        )}
      </div>
    </div>
  );
}

interface BatteryBarProps {
  level: number | null;
  height?: number;
  isCharging?: boolean;
}

export function BatteryBar({ level, height = 6, isCharging = false }: BatteryBarProps) {
  const tone = getBatteryTone(level);
  const clamped = level === null ? 0 : Math.max(0, Math.min(100, level));

  return (
    <div
      className="w-full overflow-hidden rounded-full"
      style={{ height, backgroundColor: 'var(--border)' }}
      aria-hidden="true"
    >
      {level !== null && (
        <div
          className="h-full rounded-full transition-[width,background-color] duration-300 ease-out"
          style={{
            width: `${clamped}%`,
            backgroundColor: isCharging ? 'var(--bat-high)' : tone.cssColor,
          }}
        />
      )}
    </div>
  );
}
