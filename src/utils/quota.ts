import type { QuotaLog } from '../types';

/**
 * Calcule le jour de réinitialisation effectif pour un mois donné
 * (ex: 31 en février -> 28 ou 29 selon l'année bissextile).
 */
export function clampResetDayForMonth(
  year: number,
  monthIndex: number,
  resetDay: number
): number {
  const safeResetDay = Math.min(31, Math.max(1, Math.trunc(resetDay || 1)));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return Math.min(safeResetDay, daysInMonth);
}

/**
 * Retourne la date UTC de début du cycle de quota courant
 * à partir du jour de réinitialisation configuré (`quotaResetDay`, 1..31).
 */
export function getCycleStartDate(
  quotaResetDay: number,
  now: Date = new Date()
): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const currentDay = now.getUTCDate();

  const currentMonthResetDay = clampResetDayForMonth(year, month, quotaResetDay);

  if (currentDay >= currentMonthResetDay) {
    return new Date(Date.UTC(year, month, currentMonthResetDay, 0, 0, 0, 0));
  }

  const prevMonthDate = new Date(Date.UTC(year, month - 1, 1));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonth = prevMonthDate.getUTCMonth();
  const prevMonthResetDay = clampResetDayForMonth(prevYear, prevMonth, quotaResetDay);

  return new Date(Date.UTC(prevYear, prevMonth, prevMonthResetDay, 0, 0, 0, 0));
}

/**
 * Retourne la chaîne ISO (`since_date`) à passer à la RPC Supabase `get_quota_usage`.
 */
export function getCycleSinceIso(
  quotaResetDay: number,
  now: Date = new Date()
): string {
  return getCycleStartDate(quotaResetDay, now).toISOString();
}

/**
 * Retourne la prochaine date UTC de réinitialisation du quota.
 */
export function getNextResetDate(
  quotaResetDay: number,
  now: Date = new Date()
): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const currentDay = now.getUTCDate();

  const currentMonthResetDay = clampResetDayForMonth(year, month, quotaResetDay);

  if (currentDay < currentMonthResetDay) {
    return new Date(Date.UTC(year, month, currentMonthResetDay, 0, 0, 0, 0));
  }

  const nextMonthDate = new Date(Date.UTC(year, month + 1, 1));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = nextMonthDate.getUTCMonth();
  const nextMonthResetDay = clampResetDayForMonth(nextYear, nextMonth, quotaResetDay);

  return new Date(Date.UTC(nextYear, nextMonth, nextMonthResetDay, 0, 0, 0, 0));
}

/**
 * Clé de période mensuelle ("YYYY-MM") dérivée du début du cycle courant.
 */
export function getPeriodKey(
  quotaResetDay: number,
  now: Date = new Date()
): string {
  const start = getCycleStartDate(quotaResetDay, now);
  const year = start.getUTCFullYear();
  const month = String(start.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getQuotaPercentage(usedTokens: number, quotaLimit: number): number {
  if (!Number.isFinite(quotaLimit) || quotaLimit <= 0) {
    return 0;
  }
  const safeUsed = Math.max(0, Number.isFinite(usedTokens) ? usedTokens : 0);
  return Math.min(100, Math.round((safeUsed / quotaLimit) * 1000) / 10);
}

export function isQuotaExceeded(usedTokens: number, quotaLimit: number): boolean {
  if (!Number.isFinite(quotaLimit) || quotaLimit <= 0) {
    return false;
  }
  return usedTokens >= quotaLimit;
}

export function getRemainingTokens(usedTokens: number, quotaLimit: number): number {
  if (!Number.isFinite(quotaLimit) || quotaLimit <= 0) {
    return 0;
  }
  return Math.max(0, quotaLimit - Math.max(0, usedTokens));
}

export function sumQuotaLogs(logs: Pick<QuotaLog, 'promptTokens' | 'completionTokens' | 'totalTokens'>[]): {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
} {
  return logs.reduce(
    (acc, log) => ({
      promptTokens: acc.promptTokens + (Number(log.promptTokens) || 0),
      completionTokens: acc.completionTokens + (Number(log.completionTokens) || 0),
      totalTokens: acc.totalTokens + (Number(log.totalTokens) || 0),
    }),
    { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
  );
}
