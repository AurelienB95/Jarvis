export type MessageRole = 'user' | 'assistant' | 'system';

export type MessageStatus = 'pending' | 'sent' | 'error';

export type MemoryCategory =
  | 'preference'
  | 'fact'
  | 'project'
  | 'task'
  | 'note'
  | 'other';

export type QuotaAction = 'chat' | 'embedding' | 'memory_extraction';

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  status?: MessageStatus;
  tokensUsed?: number;
  memoryIds?: string[];
  model?: string;
  error?: string;
}

export interface Memory {
  id: string;
  content: string;
  category: MemoryCategory;
  /** Vecteur pgvector retourné ou généré pour la recherche sémantique. */
  embedding?: number[];
  metadata?: Record<string, unknown>;
  /** Score de similarité cosinus (0 à 1) retourné par la RPC match_memories. */
  similarity?: number;
  sourceMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuotaLog {
  id: string;
  action: QuotaAction;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Clé de période mensuelle (ex: "2026-12") calculée selon quotaResetDay. */
  periodKey: string;
  estimatedCostUsd?: number;
  createdAt: string;
}

export interface AppConfig {
  supabaseUrl: string;
  supabaseKey: string;
  geminiApiKey: string;
  /** Nombre maximal de tokens (ou requêtes) autorisés par cycle. */
  quotaLimit: number;
  /** Jour du mois (1 à 28/31) de réinitialisation du quota. */
  quotaResetDay: number;
  geminiModel?: string;
  embeddingModel?: string;
  similarityThreshold?: number;
  maxMemoriesPerQuery?: number;
  systemPrompt?: string;
}
