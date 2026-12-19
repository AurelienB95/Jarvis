import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AppConfig,
  Memory,
  MemoryCategory,
  Message,
  MessageRole,
  QuotaLog,
} from '../types';
import { getPeriodKey } from '../utils/quota';

/** Rôles autorisés par la contrainte CHECK de la table Supabase `messages`. */
export type DbMessageRole = 'user' | 'model';

export const DEFAULT_SIMILARITY_THRESHOLD = 0.5;
export const RELAXED_SIMILARITY_THRESHOLD = 0.3;

interface DbMemoryRow {
  id: string;
  content: string;
  category: string | null;
  metadata: Record<string, unknown> | null;
  embedding: number[] | string | null;
  similarity?: number | string | null;
  created_at: string;
}

interface DbMessageRow {
  id: string;
  role: DbMessageRole;
  content: string;
  created_at: string;
}

interface DbQuotaLogRow {
  id: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  created_at: string;
}

const VALID_CATEGORIES: ReadonlySet<MemoryCategory> = new Set([
  'preference',
  'fact',
  'project',
  'task',
  'note',
  'other',
]);

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function normalizeCategory(category: string | null | undefined): MemoryCategory {
  if (category && VALID_CATEGORIES.has(category as MemoryCategory)) {
    return category as MemoryCategory;
  }
  return 'other';
}

function parseEmbedding(embedding: number[] | string | null | undefined): number[] | undefined {
  if (!embedding) {
    return undefined;
  }
  if (Array.isArray(embedding)) {
    return embedding.map(Number);
  }
  if (typeof embedding === 'string') {
    const trimmed = embedding.trim();
    if (!trimmed) {
      return undefined;
    }
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed.map(Number) : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Mappe un rôle applicatif vers la valeur attendue par Supabase (`'user' | 'model'`).
 * `'assistant'` devient `'model'`.
 */
export function mapRoleToDb(role: MessageRole): DbMessageRole {
  if (role === 'assistant') {
    return 'model';
  }
  if (role === 'user') {
    return 'user';
  }
  throw new Error(
    "Le rôle 'system' n'est pas autorisé dans la table Supabase 'messages' (attendu : 'user' | 'model')."
  );
}

/**
 * Mappe un rôle Supabase (`'user' | 'model'`) vers le rôle applicatif (`'user' | 'assistant'`).
 */
export function mapRoleFromDb(role: DbMessageRole): 'user' | 'assistant' {
  return role === 'model' ? 'assistant' : 'user';
}

function mapMemoryRow(row: DbMemoryRow): Memory {
  const parsedSimilarity =
    row.similarity !== null && row.similarity !== undefined
      ? Number(row.similarity)
      : NaN;

  return {
    id: row.id,
    content: row.content,
    category: normalizeCategory(row.category),
    metadata: row.metadata ?? undefined,
    embedding: parseEmbedding(row.embedding),
    similarity: Number.isFinite(parsedSimilarity) ? parsedSimilarity : undefined,
    createdAt: row.created_at,
    updatedAt: row.created_at,
  };
}

function mapMessageRow(row: DbMessageRow): Message {
  return {
    id: row.id,
    role: mapRoleFromDb(row.role),
    content: row.content,
    createdAt: row.created_at,
    status: 'sent',
  };
}

function mapQuotaLogRow(row: DbQuotaLogRow, quotaResetDay: number): QuotaLog {
  const isEmbedding = row.model.toLowerCase().includes('embedding');
  return {
    id: row.id,
    action: isEmbedding ? 'embedding' : 'chat',
    model: row.model,
    promptTokens: Number(row.prompt_tokens) || 0,
    completionTokens: Number(row.completion_tokens) || 0,
    totalTokens: Number(row.total_tokens) || 0,
    periodKey: getPeriodKey(quotaResetDay, new Date(row.created_at)),
    createdAt: row.created_at,
  };
}

/**
 * Initialise (et met en cache) le client Supabase à partir de `AppConfig`.
 */
export function getSupabaseClient(
  config: Pick<AppConfig, 'supabaseUrl' | 'supabaseKey'>
): SupabaseClient {
  const url = config.supabaseUrl.trim();
  const key = config.supabaseKey.trim();

  if (!url || !key) {
    throw new Error(
      'Configuration Supabase incomplète : renseignez supabaseUrl et supabaseKey.'
    );
  }

  const cacheSignature = `${url}::${key}`;
  if (!cachedClient || cachedKey !== cacheSignature) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKey = cacheSignature;
  }

  return cachedClient;
}

export function resetSupabaseClientCache(): void {
  cachedClient = null;
  cachedKey = '';
}

/* -------------------------------------------------------------------------- */
/*                                  MESSAGES                                  */
/* -------------------------------------------------------------------------- */

export async function fetchMessages(
  config: AppConfig,
  limit = 100
): Promise<Message[]> {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from('messages')
    .select('id, role, content, created_at')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error(`Erreur lecture messages Supabase : ${error.message}`);
  }

  return ((data ?? []) as DbMessageRow[]).map(mapMessageRow);
}

export async function insertMessage(
  config: AppConfig,
  input: { role: MessageRole; content: string }
): Promise<Message> {
  const supabase = getSupabaseClient(config);
  const dbRole = mapRoleToDb(input.role);

  const { data, error } = await supabase
    .from('messages')
    .insert({
      role: dbRole,
      content: input.content,
    })
    .select('id, role, content, created_at')
    .single();

  if (error) {
    throw new Error(`Erreur insertion message Supabase : ${error.message}`);
  }

  return mapMessageRow(data as DbMessageRow);
}

export async function deleteMessage(config: AppConfig, id: string): Promise<void> {
  const supabase = getSupabaseClient(config);
  const { error } = await supabase.from('messages').delete().eq('id', id);

  if (error) {
    throw new Error(`Erreur suppression message Supabase : ${error.message}`);
  }
}

export async function clearMessages(config: AppConfig): Promise<void> {
  const supabase = getSupabaseClient(config);
  const { error } = await supabase
    .from('messages')
    .delete()
    .not('id', 'is', null);

  if (error) {
    throw new Error(`Erreur vidage messages Supabase : ${error.message}`);
  }
}

/* -------------------------------------------------------------------------- */
/*                                  MEMORIES                                  */
/* -------------------------------------------------------------------------- */

export async function fetchMemories(
  config: AppConfig,
  options?: { category?: MemoryCategory; limit?: number }
): Promise<Memory[]> {
  const supabase = getSupabaseClient(config);
  let query = supabase
    .from('memories')
    .select('id, content, category, metadata, embedding, created_at')
    .order('created_at', { ascending: false })
    .limit(options?.limit ?? 100);

  if (options?.category) {
    query = query.eq('category', options.category);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Erreur lecture mémoires Supabase : ${error.message}`);
  }

  return ((data ?? []) as DbMemoryRow[]).map(mapMemoryRow);
}

export async function insertMemory(
  config: AppConfig,
  input: {
    content: string;
    category: MemoryCategory;
    metadata?: Record<string, unknown>;
    embedding?: number[];
  }
): Promise<Memory> {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from('memories')
    .insert({
      content: input.content,
      category: input.category,
      metadata: input.metadata ?? {},
      embedding: input.embedding ?? null,
    })
    .select('id, content, category, metadata, embedding, created_at')
    .single();

  if (error) {
    throw new Error(`Erreur insertion mémoire Supabase : ${error.message}`);
  }

  return mapMemoryRow(data as DbMemoryRow);
}

export async function deleteMemory(config: AppConfig, id: string): Promise<void> {
  const supabase = getSupabaseClient(config);
  const { error } = await supabase.from('memories').delete().eq('id', id);

  if (error) {
    throw new Error(`Erreur suppression mémoire Supabase : ${error.message}`);
  }
}

/**
 * Recherche vectorielle via la RPC Supabase :
 * `match_memories(query_embedding, match_threshold, match_count)`
 */
export async function matchMemories(
  config: AppConfig,
  queryEmbedding: number[],
  options?: { matchThreshold?: number; matchCount?: number }
): Promise<Memory[]> {
  const supabase = getSupabaseClient(config);
  const matchThreshold =
    options?.matchThreshold ??
    config.similarityThreshold ??
    DEFAULT_SIMILARITY_THRESHOLD;
  const matchCount = options?.matchCount ?? config.maxMemoriesPerQuery ?? 5;

  const { data, error } = await supabase.rpc('match_memories', {
    query_embedding: queryEmbedding,
    match_threshold: matchThreshold,
    match_count: matchCount,
  });

  if (error) {
    throw new Error(`Erreur RPC match_memories : ${error.message}`);
  }

  return ((data ?? []) as DbMemoryRow[]).map(mapMemoryRow);
}

/* -------------------------------------------------------------------------- */
/*                                 QUOTA LOGS                                 */
/* -------------------------------------------------------------------------- */

export async function insertQuotaLog(
  config: AppConfig,
  input: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }
): Promise<QuotaLog> {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from('quota_logs')
    .insert({
      model: input.model,
      prompt_tokens: Math.max(0, Math.round(input.promptTokens)),
      completion_tokens: Math.max(0, Math.round(input.completionTokens)),
      total_tokens: Math.max(0, Math.round(input.totalTokens)),
    })
    .select('id, model, prompt_tokens, completion_tokens, total_tokens, created_at')
    .single();

  if (error) {
    throw new Error(`Erreur insertion quota_logs Supabase : ${error.message}`);
  }

  return mapQuotaLogRow(data as DbQuotaLogRow, config.quotaResetDay);
}

export async function fetchQuotaLogs(
  config: AppConfig,
  sinceDate?: string,
  limit = 200
): Promise<QuotaLog[]> {
  const supabase = getSupabaseClient(config);
  let query = supabase
    .from('quota_logs')
    .select('id, model, prompt_tokens, completion_tokens, total_tokens, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (sinceDate) {
    query = query.gte('created_at', sinceDate);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Erreur lecture quota_logs Supabase : ${error.message}`);
  }

  return ((data ?? []) as DbQuotaLogRow[]).map((row) =>
    mapQuotaLogRow(row, config.quotaResetDay)
  );
}

/**
 * Calcule le total des tokens consommés depuis `sinceDate` via la RPC Supabase :
 * `get_quota_usage(since_date)`
 */
export async function getQuotaUsage(
  config: AppConfig,
  sinceDate: string
): Promise<number> {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase.rpc('get_quota_usage', {
    since_date: sinceDate,
  });

  if (error) {
    throw new Error(`Erreur RPC get_quota_usage : ${error.message}`);
  }

  if (typeof data === 'number' && Number.isFinite(data)) {
    return Math.max(0, data);
  }

  if (Array.isArray(data) && data.length > 0) {
    const first = data[0] as Record<string, unknown> | number;
    if (typeof first === 'number') {
      return Math.max(0, first);
    }
    const candidate =
      first?.total_tokens ?? first?.usage ?? first?.get_quota_usage ?? 0;
    const parsed = Number(candidate);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }

  const parsed = Number(data ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}
