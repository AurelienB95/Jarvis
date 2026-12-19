import { GoogleGenAI } from '@google/genai';
import type { AppConfig, Memory, Message } from '../types';
import { formatSimilarity } from '../utils/format';

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';
export const SECONDARY_FALLBACK_MODEL = 'gemini-2.5-flash';
export const FINAL_FALLBACK_MODEL = 'gemini-2.5-flash-lite';
export const DEFAULT_EMBEDDING_MODEL = 'text-embedding-004';

/**
 * Construit la chaîne ordonnée des modèles à tenter en cas d'erreur 429 / quota dépassé :
 * - `gemini-helium` / `gemini-4-hydrogen` -> `gemini-2.5-flash` -> `gemini-2.5-flash-lite`
 * - `gemini-2.5-flash` -> `gemini-2.5-flash-lite`
 */
export function getModelAttemptChain(primaryModel: string): string[] {
  const primary = primaryModel.trim() || DEFAULT_GEMINI_MODEL;
  const chain: string[] = [primary];

  if (primary === 'gemini-2.5-flash-lite') {
    return chain;
  }

  if (primary !== SECONDARY_FALLBACK_MODEL) {
    chain.push(SECONDARY_FALLBACK_MODEL);
  }

  chain.push(FINAL_FALLBACK_MODEL);
  return chain;
}

export interface GeminiUsageMetadata {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface JarvisGenerationResult {
  text: string;
  model: string;
  fallbackUsed: boolean;
  usageMetadata: GeminiUsageMetadata;
}

const DEFAULT_SYSTEM_PROMPT =
  "Tu es Jarvis, un assistant personnel francophone concis, précis et proactif. Appuie-toi sur les mémoires contextuelles fournies lorsqu'elles sont pertinentes, sans jamais inventer de faits.";

function createClient(apiKey: string): GoogleGenAI {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Clé API Gemini manquante dans AppConfig.');
  }
  return new GoogleGenAI({ apiKey: key });
}

/**
 * Détecte une erreur de limitation de débit / quota dépassé (HTTP 429 / RESOURCE_EXHAUSTED).
 */
export function isQuotaOrRateLimitError(error: unknown): boolean {
  if (!error) {
    return false;
  }

  if (typeof error === 'object') {
    const errObj = error as {
      status?: number | string;
      code?: number | string;
      message?: string;
      error?: { code?: number | string; status?: string; message?: string };
    };

    const statusCode = Number(errObj.status ?? errObj.code ?? errObj.error?.code);
    if (statusCode === 429) {
      return true;
    }

    const statusText = String(errObj.status ?? errObj.error?.status ?? '').toUpperCase();
    if (statusText.includes('RESOURCE_EXHAUSTED')) {
      return true;
    }

    const msg = String(errObj.message ?? errObj.error?.message ?? '').toLowerCase();
    return (
      msg.includes('429') ||
      msg.includes('resource_exhausted') ||
      msg.includes('quota') ||
      msg.includes('rate limit') ||
      msg.includes('too many requests')
    );
  }

  const text = String(error).toLowerCase();
  return (
    text.includes('429') ||
    text.includes('resource_exhausted') ||
    text.includes('quota') ||
    text.includes('rate limit')
  );
}

/**
 * Injecte les mémoires récupérées (pgvector) dans le prompt système.
 */
export function buildSystemPrompt(
  basePrompt: string | undefined,
  memories: Memory[]
): string {
  const base = (basePrompt ?? '').trim() || DEFAULT_SYSTEM_PROMPT;
  if (!memories || memories.length === 0) {
    return base;
  }

  const memoryLines = memories.map((memory, index) => {
    const score =
      typeof memory.similarity === 'number'
        ? ` — pertinence ${formatSimilarity(memory.similarity)}`
        : '';
    return `${index + 1}. [${memory.category}${score}] ${memory.content.trim()}`;
  });

  return [
    base,
    '',
    '### Mémoires contextuelles pertinentes',
    "Utilise ces informations sur l'utilisateur si elles aident à répondre avec précision :",
    ...memoryLines,
  ].join('\n');
}

function buildInteractionInput(
  prompt: string,
  history: Message[]
): Array<
  | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
  | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
> {
  const turns: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const message of history) {
    const text = message.content.trim();
    if (!text || message.role === 'system') {
      continue;
    }

    if (message.role === 'assistant') {
      turns.push({
        type: 'model_output',
        content: [{ type: 'text', text }],
      });
    } else {
      turns.push({
        type: 'user_input',
        content: [{ type: 'text', text }],
      });
    }
  }

  turns.push({
    type: 'user_input',
    content: [{ type: 'text', text: prompt.trim() }],
  });

  return turns;
}

function extractUsageMetadata(usage: {
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_tokens?: number;
} | null | undefined): GeminiUsageMetadata {
  const promptTokens = Number(usage?.total_input_tokens ?? 0) || 0;
  const completionTokens = Number(usage?.total_output_tokens ?? 0) || 0;
  const reportedTotal = Number(usage?.total_tokens ?? 0) || 0;
  const totalTokens = reportedTotal > 0 ? reportedTotal : promptTokens + completionTokens;

  return {
    promptTokens,
    completionTokens,
    totalTokens,
  };
}

/**
 * Génère un vecteur d'embedding avec `text-embedding-004` (ou `config.embeddingModel`).
 */
export async function embedText(
  config: Pick<AppConfig, 'geminiApiKey' | 'embeddingModel'>,
  text: string
): Promise<number[]> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error('Impossible de générer un embedding pour un texte vide.');
  }

  const ai = createClient(config.geminiApiKey);
  const model = config.embeddingModel?.trim() || DEFAULT_EMBEDDING_MODEL;

  const result = await ai.models.embedContent({
    model,
    contents: cleanText,
  });

  const values = result.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Aucun vecteur d'embedding retourné par l'API Gemini.");
  }

  return values;
}

/**
 * Génère une réponse Jarvis avec injection des mémoires dans `system_instruction`,
 * modèle principal configurable (`gemini-helium` par défaut), bascule automatique
 * (`gemini-helium` / `gemini-4-hydrogen` -> `gemini-2.5-flash` -> `gemini-2.5-flash-lite`)
 * en cas de 429 / quota dépassé, et retour de `usageMetadata`.
 */
export async function generateJarvisResponse(
  config: Pick<AppConfig, 'geminiApiKey' | 'geminiModel' | 'systemPrompt'>,
  prompt: string,
  history: Message[],
  memories: Memory[]
): Promise<JarvisGenerationResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new Error('Le message utilisateur ne peut pas être vide.');
  }

  const ai = createClient(config.geminiApiKey);
  const primaryModel = config.geminiModel?.trim() || DEFAULT_GEMINI_MODEL;
  const attemptChain = getModelAttemptChain(primaryModel);
  const systemInstruction = buildSystemPrompt(config.systemPrompt, memories);
  const input = buildInteractionInput(cleanPrompt, history);

  const runWithModel = async (
    model: string,
    fallbackUsed: boolean
  ): Promise<JarvisGenerationResult> => {
    const interaction = await ai.interactions.create({
      model,
      input,
      system_instruction: systemInstruction,
      store: false,
    });

    const text = interaction.output_text?.trim() ?? '';
    const usageMetadata = extractUsageMetadata(interaction.usage);

    return {
      text,
      model,
      fallbackUsed,
      usageMetadata,
    };
  };

  let lastError: unknown;
  for (let index = 0; index < attemptChain.length; index++) {
    const model = attemptChain[index];
    const hasNextFallback = index < attemptChain.length - 1;
    try {
      return await runWithModel(model, index > 0);
    } catch (error) {
      lastError = error;
      if (!isQuotaOrRateLimitError(error) || !hasNextFallback) {
        throw error;
      }
    }
  }

  throw lastError;
}

/**
 * Fabrique liée à une instance de `AppConfig`, exposant les signatures directes
 * `embedText(text)` et `generateJarvisResponse(prompt, history, memories)`.
 */
export function createGeminiService(config: AppConfig) {
  return {
    embedText: (text: string) => embedText(config, text),
    generateJarvisResponse: (
      prompt: string,
      history: Message[],
      memories: Memory[]
    ) => generateJarvisResponse(config, prompt, history, memories),
  };
}
