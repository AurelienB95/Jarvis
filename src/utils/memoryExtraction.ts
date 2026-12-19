import type { MemoryCategory } from '../types';

export const VALID_MEMORY_CATEGORIES: readonly MemoryCategory[] = [
  'preference',
  'fact',
  'project',
  'task',
  'note',
  'other',
] as const;

const VALID_CATEGORY_SET = new Set<string>(VALID_MEMORY_CATEGORIES);

const MEMORIZATION_INTENT_PATTERNS: RegExp[] = [
  /\bconserve[rsz]?\b/,
  /\bretiens\b/,
  /\bretenir\b/,
  /\bmemorise[rsz]?\b/,
  /\benregistre[rsz]?\b.*\bmemoire\b/,
  /\bsauvegarde[rsz]?\b.*\bmemoire\b/,
  /\bgarde[rsz]?\b.*\bmemoire\b/,
  /\bnote[rsz]?\b.*\bmemoire\b/,
  /\bstocke[rsz]?\b.*\bmemoire\b/,
  /\bajoute[rsz]?\b.*\bmemoire\b/,
  /\bsouviens[- ]toi\b/,
  /\bn['’]oublie pas\b/,
  /\bextrai[st]\b.*\bmemoire\b/,
];

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Détecte de façon légère et fiable si un message utilisateur demande
 * explicitement de retenir / mémoriser des éléments de la discussion.
 */
export function detectMemorizationIntent(text: string): boolean {
  const normalized = stripAccents(text.trim());
  if (!normalized) {
    return false;
  }
  return MEMORIZATION_INTENT_PATTERNS.some((pattern) => pattern.test(normalized));
}

function normalizeCategory(value: unknown): MemoryCategory {
  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase();
    if (VALID_CATEGORY_SET.has(cleaned)) {
      return cleaned as MemoryCategory;
    }
  }
  return 'note';
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export interface ExtractedMemoryCandidate {
  content: string;
  category: MemoryCategory;
}

/**
 * Parse et valide strictement le tableau JSON retourné par Gemini
 * (`Array<{ content: string; category: MemoryCategory }>`).
 */
export function parseExtractedMemoriesJson(
  rawText: string
): ExtractedMemoryCandidate[] {
  const cleaned = stripMarkdownJsonFence(rawText);
  if (!cleaned) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start === -1 || end === -1 || end <= start) {
      return [];
    }
    try {
      parsed = JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const seen = new Set<string>();
  const results: ExtractedMemoryCandidate[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const candidate = item as { content?: unknown; category?: unknown };
    if (typeof candidate.content !== 'string') {
      continue;
    }
    const content = candidate.content.trim();
    if (!content) {
      continue;
    }

    const dedupeKey = stripAccents(content);
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    results.push({
      content,
      category: normalizeCategory(candidate.category),
    });
  }

  return results;
}
