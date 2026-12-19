import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppConfig, QuotaLog } from '../types';
import {
  fetchQuotaLogs,
  getQuotaUsage,
  insertQuotaLog,
} from '../services/supabase';
import {
  getCycleSinceIso,
  getNextResetDate,
  getPeriodKey,
  getQuotaPercentage,
  getRemainingTokens,
  isQuotaExceeded,
} from '../utils/quota';

export interface LogUsageInput {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export function useQuota(config: AppConfig, isConfigured: boolean) {
  const [usedTokens, setUsedTokens] = useState(0);
  const [logs, setLogs] = useState<QuotaLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const canReadSupabase =
    isConfigured ||
    (config.supabaseUrl.trim().length > 0 &&
      config.supabaseKey.trim().length > 0);

  const sinceDate = useMemo(
    () => getCycleSinceIso(config.quotaResetDay),
    [config.quotaResetDay]
  );

  const nextResetDate = useMemo(
    () => getNextResetDate(config.quotaResetDay),
    [config.quotaResetDay]
  );

  const periodKey = useMemo(
    () => getPeriodKey(config.quotaResetDay),
    [config.quotaResetDay]
  );

  const refreshQuota = useCallback(async () => {
    if (!canReadSupabase) {
      setUsedTokens(0);
      setLogs([]);
      return 0;
    }

    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const [usage, recentLogs] = await Promise.all([
        getQuotaUsage(config, sinceDate),
        fetchQuotaLogs(config, sinceDate),
      ]);

      if (requestId === requestIdRef.current) {
        setUsedTokens(usage);
        setLogs(recentLogs);
      }
      return usage;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de charger le quota depuis Supabase.';
      if (requestId === requestIdRef.current) {
        setError(message);
      }
      return 0;
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [canReadSupabase, config, sinceDate]);

  useEffect(() => {
    if (canReadSupabase) {
      void refreshQuota();
    } else {
      setUsedTokens(0);
      setLogs([]);
    }
  }, [canReadSupabase, config.supabaseUrl, config.supabaseKey, sinceDate, refreshQuota]);

  const logUsage = useCallback(
    async (entry: LogUsageInput): Promise<QuotaLog | null> => {
      if (!canReadSupabase) {
        return null;
      }

      try {
        const saved = await insertQuotaLog(config, entry);
        setUsedTokens((prev) => prev + saved.totalTokens);
        setLogs((prev) => [saved, ...prev]);
        return saved;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’enregistrement dans quota_logs.';
        setError(message);
        return null;
      }
    },
    [canReadSupabase, config]
  );

  const percentage = useMemo(
    () => getQuotaPercentage(usedTokens, config.quotaLimit),
    [usedTokens, config.quotaLimit]
  );

  const remainingTokens = useMemo(
    () => getRemainingTokens(usedTokens, config.quotaLimit),
    [usedTokens, config.quotaLimit]
  );

  const isExceeded = useMemo(
    () => isQuotaExceeded(usedTokens, config.quotaLimit),
    [usedTokens, config.quotaLimit]
  );

  return {
    usedTokens,
    quotaLimit: config.quotaLimit,
    remainingTokens,
    percentage,
    isExceeded,
    sinceDate,
    nextResetDate,
    periodKey,
    logs,
    isLoading,
    error,
    refreshQuota,
    logUsage,
  };
}
