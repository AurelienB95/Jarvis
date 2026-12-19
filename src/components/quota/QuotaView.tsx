import { Loader2, RefreshCw } from 'lucide-react';
import type { QuotaLog } from '../../types';
import { formatDate, formatDateTime, formatTokens } from '../../utils/format';
import { QuotaBar } from './QuotaBar';

interface QuotaViewProps {
  usedTokens: number;
  quotaLimit: number;
  remainingTokens: number;
  percentage: number;
  isExceeded: boolean;
  sinceDate: string;
  nextResetDate: Date;
  logs: QuotaLog[];
  isConfigured: boolean;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<number>;
  onOpenSettings: () => void;
}

export function QuotaView({
  usedTokens,
  quotaLimit,
  remainingTokens,
  percentage,
  isExceeded,
  sinceDate,
  nextResetDate,
  logs,
  isConfigured,
  isLoading,
  error,
  onRefresh,
  onOpenSettings,
}: QuotaViewProps) {
  if (!isConfigured) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-md flex-col items-center justify-center px-6 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
          Suivi de quota indisponible
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          Configurez Supabase dans les réglages pour consulter votre consommation mensuelle de tokens.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-6 min-h-[44px] rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          Ouvrir les réglages
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 pb-24 pt-5 sm:px-6">
      <section className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-zinc-100">
            Cycle en cours
          </h2>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={isLoading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-800/80 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="mt-5">
          <QuotaBar
            usedTokens={usedTokens}
            quotaLimit={quotaLimit}
            percentage={percentage}
            isExceeded={isExceeded}
          />
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-zinc-800/80 pt-5 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-zinc-500">Début du cycle</dt>
            <dd className="mt-1 text-sm font-medium text-zinc-200 tabular-nums">
              {formatDate(sinceDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Prochaine réinitialisation</dt>
            <dd className="mt-1 text-sm font-medium text-zinc-200 tabular-nums">
              {formatDate(nextResetDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Solde disponible</dt>
            <dd className="mt-1 font-mono text-sm font-medium text-zinc-200 tabular-nums">
              {formatTokens(remainingTokens)} tokens
            </dd>
          </div>
        </dl>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            Historique de consommation
          </h2>
          <span className="text-xs text-zinc-500 tabular-nums">
            {logs.length} appel{logs.length > 1 ? 's' : ''}
          </span>
        </div>

        {isLoading && logs.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Chargement des journaux…</span>
          </div>
        ) : logs.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Aucune consommation enregistrée sur ce cycle.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="pb-2.5 pr-4 font-medium">Date</th>
                  <th className="pb-2.5 pr-4 font-medium">Modèle</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Entrée</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Sortie</th>
                  <th className="pb-2.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {logs.map((log) => (
                  <tr key={log.id} className="text-zinc-300">
                    <td className="py-3 pr-4 text-zinc-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-zinc-200 whitespace-nowrap">
                      {log.model}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-zinc-400">
                      {formatTokens(log.promptTokens)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-zinc-400">
                      {formatTokens(log.completionTokens)}
                    </td>
                    <td className="py-3 text-right font-mono font-medium tabular-nums text-zinc-100">
                      {formatTokens(log.totalTokens)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
