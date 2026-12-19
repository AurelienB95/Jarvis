import { formatTokens } from '../../utils/format';

interface QuotaBarProps {
  usedTokens: number;
  quotaLimit: number;
  percentage: number;
  isExceeded: boolean;
}

export function QuotaBar({
  usedTokens,
  quotaLimit,
  percentage,
  isExceeded,
}: QuotaBarProps) {
  const isWarning = !isExceeded && percentage >= 80;
  const barColor = isExceeded
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-400'
      : 'bg-sky-400';

  const statusText = isExceeded
    ? 'Limite atteinte'
    : isWarning
      ? 'Consommation élevée'
      : 'Normal';

  const statusColor = isExceeded
    ? 'text-rose-400'
    : isWarning
      ? 'text-amber-400'
      : 'text-zinc-400';

  const clampedWidth = Math.min(100, Math.max(0, percentage));

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums sm:text-3xl">
            {formatTokens(usedTokens)}
          </span>
          <span className="font-mono text-xs text-zinc-500 tabular-nums">
            / {formatTokens(quotaLimit)} tokens
          </span>
        </div>
        <span className={`text-xs font-medium whitespace-nowrap ${statusColor}`}>
          {statusText}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Consommation de tokens du cycle en cours"
        aria-valuenow={Math.round(usedTokens)}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, quotaLimit)}
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800/90"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clampedWidth}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
        <span className="font-mono tabular-nums">{percentage.toFixed(1)} % utilisé</span>
        <span className="font-mono tabular-nums">
          {formatTokens(Math.max(0, quotaLimit - usedTokens))} restants
        </span>
      </div>
    </div>
  );
}
