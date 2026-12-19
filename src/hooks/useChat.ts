import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppConfig,
  ChatAttachment,
  Memory,
  MemoryCategory,
  Message,
  PendingMemory,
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
import {
  embedText,
  extractMemoriesFromHistory,
  generateJarvisResponse,
} from '../services/gemini';
import { buildStoredMessageContent } from '../utils/attachment';
import { chunkText, DEFAULT_CHUNK_SIZE } from '../utils/chunk';
import { detectMemorizationIntent } from '../utils/memoryExtraction';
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
  const [pendingMemories, setPendingMemories] = useState<PendingMemory[]>([]);
  const [isExtractingMemories, setIsExtractingMemories] = useState(false);
  const [isSavingPendingMemories, setIsSavingPendingMemories] = useState(false);
  const [extractionNotice, setExtractionNotice] = useState<string | null>(null);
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
    async (
      rawPrompt: string,
      attachments: ChatAttachment[] = []
    ): Promise<Message | null> => {
      const prompt = rawPrompt.trim();
      if (!prompt && attachments.length === 0) {
        return null;
      }

      if (!isConfigured) {
        const msg =
          'Configuration incomplète : renseignez Supabase et Gemini dans les réglages.';
        setError(msg);
        throw new Error(msg);
      }

      const attachmentNames = attachments.map((item) => item.name);
      const storedContent = buildStoredMessageContent(prompt, attachmentNames);
      const embeddingQuery =
        prompt ||
        (attachmentNames.length > 1
          ? `Analyse des fichiers ${attachmentNames.join(', ')}`
          : `Analyse du fichier ${attachmentNames[0] ?? ''}`
        ).trim();

      const tempUserId = `pending-user-${Date.now()}`;
      const optimisticUserMessage: Message = {
        id: tempUserId,
        role: 'user',
        content: storedContent,
        attachmentName: attachmentNames.length === 1 ? attachmentNames[0] : undefined,
        attachmentNames: attachmentNames.length > 0 ? attachmentNames : undefined,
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
        const queryEmbedding = await embedText(config, embeddingQuery);

        // (2) Récupération des mémoires pertinentes (pgvector)
        const matchedMemories = await matchMemories(config, queryEmbedding);
        setLastUsedMemories(matchedMemories);

        // (3) Génération de la réponse Jarvis avec mémoires + historique récent + pièces jointes éventuelles
        const generation = await generateJarvisResponse(
          config,
          prompt,
          recentHistory,
          matchedMemories,
          attachments
        );
        setLastModelUsed(generation.model);
        setLastFallbackUsed(generation.fallbackUsed);

        const assistantContent =
          generation.text || "Je n'ai pas pu générer de réponse pour cette demande.";

        // (4) Enregistrement dans Supabase : libellé texte propre (jamais de base64)
        const savedUser = await insertMessage(config, {
          role: 'user',
          content: storedContent,
        });

        const enrichedUser: Message = {
          ...savedUser,
          attachmentName: attachmentNames.length === 1 ? attachmentNames[0] : undefined,
          attachmentNames: attachmentNames.length > 0 ? attachmentNames : undefined,
        };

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
          enrichedUser,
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

        // Déclenchement automatique de l'extraction si l'utilisateur demande de retenir / mémoriser
        if (detectMemorizationIntent(prompt)) {
          const updatedHistory = [
            ...messages.filter((item) => item.id !== tempUserId),
            enrichedUser,
            enrichedAssistant,
          ];
          void proposeMemoriesFromChat(updatedHistory);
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

  /**
   * Extrait des propositions de mémoire à partir de l'historique récent de la conversation
   * et remplit `pendingMemories` pour validation dans MemoryReviewModal.
   */
  const proposeMemoriesFromChat = useCallback(
    async (sourceMessages?: Message[]): Promise<PendingMemory[]> => {
      if (!isConfigured) {
        setError(
          'Configuration incomplète : renseignez Supabase et Gemini avant d’extraire la mémoire.'
        );
        return [];
      }

      const history = (sourceMessages ?? messages).filter(
        (msg) => msg.status !== 'error' && msg.role !== 'system'
      );
      if (history.length === 0) {
        setExtractionNotice('Aucun message à analyser pour extraire la mémoire.');
        return [];
      }

      setIsExtractingMemories(true);
      setExtractionNotice(null);
      setError(null);

      try {
        const result = await extractMemoriesFromHistory(config, history);

        if (result.usageMetadata.totalTokens > 0) {
          const usagePayload: LogUsageInput = {
            model: result.model,
            promptTokens: result.usageMetadata.promptTokens,
            completionTokens: result.usageMetadata.completionTokens,
            totalTokens: result.usageMetadata.totalTokens,
          };
          if (optionsRef.current?.logUsage) {
            await optionsRef.current.logUsage(usagePayload);
          } else {
            await insertQuotaLog(config, usagePayload);
          }
        }

        if (result.items.length === 0) {
          setExtractionNotice(
            'Aucun fait ou préférence durable à extraire de cette discussion.'
          );
          setPendingMemories([]);
          return [];
        }

        const stamp = Date.now();
        const proposals: PendingMemory[] = result.items.map((item, idx) => ({
          id: `pending-memory-${stamp}-${idx}`,
          content: item.content,
          category: item.category,
          selected: true,
        }));

        setPendingMemories(proposals);
        return proposals;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’extraction des mémoires.';
        setError(message);
        return [];
      } finally {
        setIsExtractingMemories(false);
      }
    },
    [config, isConfigured, messages]
  );

  const updatePendingMemory = useCallback(
    (
      id: string,
      patch: Partial<Pick<PendingMemory, 'content' | 'category' | 'selected'>>
    ) => {
      setPendingMemories((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const toggleAllPendingMemories = useCallback((selected: boolean) => {
    setPendingMemories((prev) => prev.map((item) => ({ ...item, selected })));
  }, []);

  const dismissPendingMemories = useCallback(() => {
    setPendingMemories([]);
  }, []);

  const clearExtractionNotice = useCallback(() => {
    setExtractionNotice(null);
  }, []);

  const savePendingMemories = useCallback(async (): Promise<Memory[]> => {
    const selectedItems = pendingMemories.filter(
      (item) => item.selected && item.content.trim().length > 0
    );
    if (selectedItems.length === 0) {
      setPendingMemories([]);
      return [];
    }

    if (!isConfigured) {
      throw new Error(
        'Configuration incomplète : renseignez Supabase et Gemini avant de sauvegarder.'
      );
    }

    setIsSavingPendingMemories(true);
    setError(null);

    try {
      const created: Memory[] = [];

      for (const item of selectedItems) {
        const cleanContent = item.content.trim();
        const embedding = await embedText(config, cleanContent);
        const saved = await insertMemory(config, {
          content: cleanContent,
          category: item.category,
          embedding,
          metadata: { source: 'chat_extraction' },
        });
        created.push(saved);
      }

      optionsRef.current?.onMemorySaved?.(created);
      setPendingMemories([]);
      setExtractionNotice(
        created.length > 1
          ? `${created.length} mémoires enregistrées dans Supabase.`
          : '1 mémoire enregistrée dans Supabase.'
      );
      return created;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erreur lors de la sauvegarde des mémoires sélectionnées.';
      setError(message);
      throw err;
    } finally {
      setIsSavingPendingMemories(false);
    }
  }, [config, isConfigured, pendingMemories]);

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
      setPendingMemories([]);
      setExtractionNotice(null);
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
    pendingMemories,
    isExtractingMemories,
    isSavingPendingMemories,
    extractionNotice,
    error,
    lastUsedMemories,
    lastModelUsed,
    lastFallbackUsed,
    refreshHistory,
    sendMessage,
    memorizeMessage,
    proposeMemoriesFromChat,
    updatePendingMemory,
    toggleAllPendingMemories,
    dismissPendingMemories,
    clearExtractionNotice,
    savePendingMemories,
    clearHistory,
  };
}
