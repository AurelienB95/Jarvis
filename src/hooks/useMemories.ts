import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppConfig, Memory, MemoryCategory } from '../types';
import {
  deleteMemory,
  fetchMemories,
  insertMemory,
  matchMemories,
} from '../services/supabase';
import { embedText } from '../services/gemini';
import { chunkText, DEFAULT_CHUNK_SIZE } from '../utils/chunk';

export interface AddMemoryOptions {
  metadata?: Record<string, unknown>;
  chunkSize?: number;
}

export function useMemories(config: AppConfig, isConfigured: boolean) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [searchResults, setSearchResults] = useState<Memory[] | null>(null);
  const [lastQuery, setLastQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const canReadSupabase =
    config.supabaseUrl.trim().length > 0 &&
    config.supabaseKey.trim().length > 0;

  const refreshMemories = useCallback(
    async (category?: MemoryCategory) => {
      if (!canReadSupabase) {
        setMemories([]);
        return [];
      }

      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      setError(null);

      try {
        const rows = await fetchMemories(config, { category });
        if (requestId === requestIdRef.current) {
          setMemories(rows);
        }
        return rows;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de charger les mémoires.';
        if (requestId === requestIdRef.current) {
          setError(message);
        }
        return [];
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [canReadSupabase, config]
  );

  useEffect(() => {
    if (canReadSupabase) {
      void refreshMemories();
    } else {
      setMemories([]);
      setSearchResults(null);
    }
  }, [canReadSupabase, config.supabaseUrl, config.supabaseKey, refreshMemories]);

  const searchMemories = useCallback(
    async (
      query: string,
      options?: { matchThreshold?: number; matchCount?: number }
    ): Promise<Memory[]> => {
      const trimmed = query.trim();
      setLastQuery(trimmed);

      if (!trimmed) {
        setSearchResults(null);
        setError(null);
        return [];
      }

      if (!isConfigured) {
        const msg =
          'Configuration incomplète : renseignez Supabase et Gemini pour rechercher.';
        setError(msg);
        return [];
      }

      setIsSearching(true);
      setError(null);

      try {
        const embedding = await embedText(config, trimmed);
        const matches = await matchMemories(config, embedding, options);
        setSearchResults(matches);
        return matches;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la recherche sémantique.';
        setError(message);
        setSearchResults([]);
        return [];
      } finally {
        setIsSearching(false);
      }
    },
    [config, isConfigured]
  );

  const clearSearch = useCallback(() => {
    setLastQuery('');
    setSearchResults(null);
    setError(null);
  }, []);

  /**
   * Ajoute une mémoire en découpant automatiquement les longs textes
   * en chunks d'environ 500 caractères avec génération d'embedding par chunk.
   */
  const addMemory = useCallback(
    async (
      content: string,
      category: MemoryCategory = 'note',
      options?: AddMemoryOptions
    ): Promise<Memory[]> => {
      const trimmed = content.trim();
      if (!trimmed) {
        throw new Error('Le contenu de la mémoire ne peut pas être vide.');
      }

      if (!isConfigured) {
        throw new Error(
          'Configuration incomplète : renseignez Supabase et Gemini avant d’ajouter une mémoire.'
        );
      }

      const chunks = chunkText(
        trimmed,
        options?.chunkSize ?? DEFAULT_CHUNK_SIZE
      );
      if (chunks.length === 0) {
        throw new Error('Aucun contenu exploitable à mémoriser.');
      }

      setIsSaving(true);
      setError(null);

      try {
        const created: Memory[] = [];

        for (let index = 0; index < chunks.length; index++) {
          const chunk = chunks[index];
          const embedding = await embedText(config, chunk);
          const metadata: Record<string, unknown> = {
            ...(options?.metadata ?? {}),
            ...(chunks.length > 1
              ? { chunkIndex: index + 1, chunkCount: chunks.length }
              : {}),
          };

          const saved = await insertMemory(config, {
            content: chunk,
            category,
            metadata,
            embedding,
          });
          created.push(saved);
        }

        setMemories((prev) => [...created.slice().reverse(), ...prev]);
        return created;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la sauvegarde en mémoire.';
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [config, isConfigured]
  );

  const removeMemory = useCallback(
    async (id: string): Promise<void> => {
      if (!canReadSupabase) {
        throw new Error('Configuration Supabase incomplète.');
      }

      setError(null);
      try {
        await deleteMemory(config, id);
        setMemories((prev) => prev.filter((item) => item.id !== id));
        setSearchResults((prev) =>
          prev ? prev.filter((item) => item.id !== id) : null
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la suppression de la mémoire.';
        setError(message);
        throw err;
      }
    },
    [canReadSupabase, config]
  );

  return {
    memories,
    searchResults,
    lastQuery,
    isLoading,
    isSearching,
    isSaving,
    error,
    refreshMemories,
    searchMemories,
    clearSearch,
    addMemory,
    removeMemory,
  };
}
