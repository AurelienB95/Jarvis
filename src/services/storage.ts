import type { AppConfig } from '../types';

export const CONFIG_STORAGE_KEY = 'jarvis_app_config_v1';

export const DEFAULT_APP_CONFIG: AppConfig = {
  supabaseUrl: '',
  supabaseKey: '',
  geminiApiKey: '',
  quotaLimit: 500_000,
  quotaResetDay: 1,
  geminiModel: 'gemini-helium',
  embeddingModel: 'gemini-embedding-001',
  similarityThreshold: 0.7,
  maxMemoriesPerQuery: 5,
  systemPrompt:
    "Tu es Jarvis, un assistant personnel francophone concis, précis et proactif. Utilise le contexte mémoire fourni lorsqu'il est pertinent, sans inventer d'informations.",
};

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeAppConfig(raw: Partial<AppConfig> | null | undefined): AppConfig {
  const merged: AppConfig = {
    ...DEFAULT_APP_CONFIG,
    ...(raw ?? {}),
  };

  const resetDay = Number.isFinite(merged.quotaResetDay)
    ? Math.trunc(merged.quotaResetDay)
    : DEFAULT_APP_CONFIG.quotaResetDay;

  const quotaLimit =
    Number.isFinite(merged.quotaLimit) && merged.quotaLimit >= 0
      ? Math.trunc(merged.quotaLimit)
      : DEFAULT_APP_CONFIG.quotaLimit;

  const threshold =
    typeof merged.similarityThreshold === 'number' &&
    Number.isFinite(merged.similarityThreshold)
      ? Math.min(1, Math.max(0, merged.similarityThreshold))
      : DEFAULT_APP_CONFIG.similarityThreshold;

  const maxMemories =
    typeof merged.maxMemoriesPerQuery === 'number' &&
    Number.isFinite(merged.maxMemoriesPerQuery)
      ? Math.max(1, Math.min(20, Math.trunc(merged.maxMemoriesPerQuery)))
      : DEFAULT_APP_CONFIG.maxMemoriesPerQuery;

  return {
    supabaseUrl: String(merged.supabaseUrl ?? '').trim(),
    supabaseKey: String(merged.supabaseKey ?? '').trim(),
    geminiApiKey: String(merged.geminiApiKey ?? '').trim(),
    quotaLimit,
    quotaResetDay: Math.min(31, Math.max(1, resetDay)),
    geminiModel: (merged.geminiModel ?? DEFAULT_APP_CONFIG.geminiModel)?.trim() || DEFAULT_APP_CONFIG.geminiModel,
    embeddingModel: (() => {
      const value = (merged.embeddingModel ?? '').trim();
      if (!value || value === 'text-embedding-004') {
        return DEFAULT_APP_CONFIG.embeddingModel;
      }
      return value;
    })(),
    similarityThreshold: threshold,
    maxMemoriesPerQuery: maxMemories,
    systemPrompt:
      typeof merged.systemPrompt === 'string' && merged.systemPrompt.trim().length > 0
        ? merged.systemPrompt
        : DEFAULT_APP_CONFIG.systemPrompt,
  };
}

export function readAppConfig(): AppConfig {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return { ...DEFAULT_APP_CONFIG };
  }

  try {
    const raw = storage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_APP_CONFIG };
    }
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return normalizeAppConfig(parsed);
  } catch {
    return { ...DEFAULT_APP_CONFIG };
  }
}

export function writeAppConfig(config: AppConfig): AppConfig {
  const normalized = normalizeAppConfig(config);
  const storage = getSafeLocalStorage();
  if (storage) {
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function updateAppConfig(partial: Partial<AppConfig>): AppConfig {
  const current = readAppConfig();
  return writeAppConfig({ ...current, ...partial });
}

export function clearAppConfig(): void {
  const storage = getSafeLocalStorage();
  if (storage) {
    storage.removeItem(CONFIG_STORAGE_KEY);
  }
}

export function isConfigComplete(config: AppConfig): boolean {
  return (
    config.supabaseUrl.trim().length > 0 &&
    config.supabaseKey.trim().length > 0 &&
    config.geminiApiKey.trim().length > 0
  );
}
