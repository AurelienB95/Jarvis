import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppConfig,
  Memory,
  MemoryCategory,
  Message,
  QuotaLog,
} from '../types';
import {
  clearMessages,
  fetchMessages,
  insertMemory,
  insertMessage,
  insertQuotaLog,
  matchMemories,
} from '../services/supabase';
import { embedText, generateJarvisResponse } from '../services/gemini';
import { chunkText, DEFAULT_CHUNK_SIZE } from '../utils/chunk';
import type { LogUsageInput } from './useQuota';

const RECENT_HISTORY_LIMIT = 12;

export interface UseChatOptions {
  logUsage?: (entry: LogUsageInput) => Promise<QuotaLog | null | void>;
  onMemorySaved?: (created: Memory[]) => void;
}

export function useChat(
  config: AppConfig,
  isConfigured: boolean,
  options?: UseChatOptions
) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isMemorizing, setIsMemorizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUsedMemories, setLastUsedMemories] = useState<Memory[]>([]);
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);
  const [lastFallbackUsed, setLastFallbackUsed] = useState(false);

  const requestIdRef = useRef(0);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const canReadSupabase =
    config.supabaseUrl.trim().length > 0 &&
    config.supabaseKey.trim().length > 0;

  const refreshHistory = useCallback(async () => {
    if (!canReadSupabase) {
      setMessages([]);
      return [];
    }

    const requestId = ++requestIdRef.current;
    setIsLoadingHistory(true);
    setError(null);

    try {
      const rows = await fetchMessages(config);
      if (requestId === requestIdRef.current) {
        setMessages(rows);
      }
      return rows;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de charger l’historique des messages.';
      if (requestId === requestIdRef.current) {
        setError(message);
      }
      return [];
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoadingHistory(false);
      }
    }
  }, [canReadSupabase, config]);

  useEffect(() => {
    if (canReadSupabase) {
      void refreshHistory();
    } else {
      setMessages([]);
    }
  }, [canReadSupabase, config.supabaseUrl, config.supabaseKey, refreshHistory]);

  /**
   * Pipeline RAG complet :
   * (1) Vectorise la question via `embedText`
   * (2) Recherche les mémoires proches via `match_memories`
   * (3) Appelle `generateJarvisResponse` avec les mémoires et l'historique récent
   * (4) Enregistre le message utilisateur et la réponse dans Supabase
   * (5) Enregistre les tokens consommés dans `quota_logs`
   */
  const sendMessage = useCallback(
    async (rawPrompt: string): Promise<Message | null> => {
      const prompt = rawPrompt.trim();
      if (!prompt) {
        return null;
      }

      if (!isConfigured) {
        const msg =
          'Configuration incomplète : renseignez Supabase et Gemini dans les réglages.';
        setError(msg);
        throw new Error(msg);
      }

      const tempUserId = `pending-user-${Date.now()}`;
      const optimisticUserMessage: Message = {
        id: tempUserId,
        role: 'user',
        content: prompt,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };

      const recentHistory = messages
        .filter((msg) => msg.status !== 'error' && msg.role !== 'system')
        .slice(-RECENT_HISTORY_LIMIT);

      setMessages((prev) => [...prev, optimisticUserMessage]);
      setIsSending(true);
      setError(null);

      try {
        // (1) Vectorisation de la question
        const queryEmbedding = await embedText(config, prompt);

        // (2) Récupération des mémoires pertinentes (pgvector)
        const matchedMemories = await matchMemories(config, queryEmbedding);
        setLastUsedMemories(matchedMemories);

        // (3) Génération de la réponse Jarvis avec mémoires + historique récent
        const generation = await generateJarvisResponse(
          config,
          prompt,
          recentHistory,
          matchedMemories
        );
        setLastModelUsed(generation.model);
        setLastFallbackUsed(generation.fallbackUsed);

        const assistantContent =
          generation.text || "Je n'ai pas pu générer de réponse pour cette demande.";

        // (4) Enregistrement du message utilisateur et de la réponse dans Supabase
        const savedUser = await insertMessage(config, {
          role: 'user',
          content: prompt,
        });

        const savedAssistant = await insertMessage(config, {
          role: 'assistant',
          content: assistantContent,
        });

        const enrichedAssistant: Message = {
          ...savedAssistant,
          model: generation.model,
          tokensUsed: generation.usageMetadata.totalTokens,
          memoryIds: matchedMemories.map((memory) => memory.id),
        };

        setMessages((prev) => [
          ...prev.filter((item) => item.id !== tempUserId),
          savedUser,
          enrichedAssistant,
        ]);

        // (5) Enregistrement de la consommation de tokens dans quota_logs
        const usagePayload: LogUsageInput = {
          model: generation.model,
          promptTokens: generation.usageMetadata.promptTokens,
          completionTokens: generation.usageMetadata.completionTokens,
          totalTokens: generation.usageMetadata.totalTokens,
        };

        if (optionsRef.current?.logUsage) {
          await optionsRef.current.logUsage(usagePayload);
        } else {
          await insertQuotaLog(config, usagePayload);
        }

        return enrichedAssistant;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Une erreur est survenue pendant l’envoi du message.';
        setError(message);
        setMessages((prev) =>
          prev.map((item) =>
            item.id === tempUserId
              ? { ...item, status: 'error', error: message }
              : item
          )
        );
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [config, isConfigured, messages]
  );

  /**
   * (6) Sauvegarde directement un message/réponse dans la table `memories`
   * (avec découpage en chunks ~500 caractères et génération d'embeddings).
   */
  const memorizeMessage = useCallback(
    async (
      content: string,
      category: MemoryCategory = 'note',
      metadata?: Record<string, unknown>
    ): Promise<Memory[]> => {
      const trimmed = content.trim();
      if (!trimmed) {
        throw new Error('Impossible de mémoriser un contenu vide.');
      }

      if (!isConfigured) {
        throw new Error(
          'Configuration incomplète : renseignez Supabase et Gemini avant de mémoriser.'
        );
      }

      setIsMemorizing(true);
      setError(null);

      try {
        const chunks = chunkText(trimmed, DEFAULT_CHUNK_SIZE);
        const created: Memory[] = [];

        for (let index = 0; index < chunks.length; index++) {
          const chunk = chunks[index];
          const embedding = await embedText(config, chunk);
          const saved = await insertMemory(config, {
            content: chunk,
            category,
            embedding,
            metadata: {
              source: 'chat',
              ...(metadata ?? {}),
              ...(chunks.length > 1
                ? { chunkIndex: index + 1, chunkCount: chunks.length }
                : {}),
            },
          });
          created.push(saved);
        }

        optionsRef.current?.onMemorySaved?.(created);
        return created;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la mémorisation de la réponse.';
        setError(message);
        throw err;
      } finally {
        setIsMemorizing(false);
      }
    },
    [config, isConfigured]
  );

  const clearHistory = useCallback(async (): Promise<void> => {
    if (!canReadSupabase) {
      setMessages([]);
      return;
    }

    setError(null);
    try {
      await clearMessages(config);
      setMessages([]);
      setLastUsedMemories([]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de vider l’historique des messages.';
      setError(message);
      throw err;
    }
  }, [canReadSupabase, config]);

  return {
    messages,
    isLoadingHistory,
    isSending,
    isMemorizing,
    error,
    lastUsedMemories,
    lastModelUsed,
    lastFallbackUsed,
    refreshHistory,
    sendMessage,
    memorizeMessage,
    clearHistory,
  };
}
