import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppConfig } from '../types';
import {
  clearAppConfig,
  CONFIG_STORAGE_KEY,
  DEFAULT_APP_CONFIG,
  isConfigComplete,
  readAppConfig,
  updateAppConfig,
  writeAppConfig,
} from '../services/storage';
import { resetSupabaseClientCache } from '../services/supabase';

export function useConfig() {
  const [config, setConfig] = useState<AppConfig>(() => readAppConfig());

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === CONFIG_STORAGE_KEY || event.key === null) {
        resetSupabaseClientCache();
        setConfig(readAppConfig());
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const isConfigured = useMemo(() => isConfigComplete(config), [config]);

  const saveConfig = useCallback((nextConfig: AppConfig): AppConfig => {
    const saved = writeAppConfig(nextConfig);
    resetSupabaseClientCache();
    setConfig(saved);
    return saved;
  }, []);

  const updateConfig = useCallback((partial: Partial<AppConfig>): AppConfig => {
    const saved = updateAppConfig(partial);
    if (
      partial.supabaseUrl !== undefined ||
      partial.supabaseKey !== undefined
    ) {
      resetSupabaseClientCache();
    }
    setConfig(saved);
    return saved;
  }, []);

  const resetConfig = useCallback((): AppConfig => {
    clearAppConfig();
    resetSupabaseClientCache();
    const defaults = { ...DEFAULT_APP_CONFIG };
    setConfig(defaults);
    return defaults;
  }, []);

  return {
    config,
    isConfigured,
    saveConfig,
    updateConfig,
    resetConfig,
  };
}
