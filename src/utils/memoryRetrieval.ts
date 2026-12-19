import type { Memory, MemoryCategory } from '../types';

export interface MemoryRecallIntent {
  isBroadRecall: boolean;
  categories: MemoryCategory[];
}

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const GLOBAL_RECALL_PATTERNS: RegExp[] = [
  /\bque sais[- ]tu\b/,
  /\bce que tu sais\b/,
  /\bqu['’]?est[- ]ce que tu sais\b/,
  /\bqui suis[- ]je\b/,
  /\bma memoire\b/,
  /\bmes memoires\b/,
  /\bmon contexte\b/,
  /\bmon profil\b/,
  /\bmes infos\b/,
  /\bmes informations\b/,
  /\bmes donnees\b/,
  /\bsur moi\b/,
  /\ba mon sujet\b/,
  /\bme concernant\b/,
  /\btu te souviens\b/,
  /\bsouviens[- ]toi\b/,
  /\brappelle[- ]moi\b/,
  /\bresume[rsz]?\b.*\b(enregistre|stocke|memoire|profil|tout)/,
  /\bliste[rsz]?\b.*\b(memoire|enregistre|stocke|profil)/,
  /\bcontexte\b.*\b(enregistre|stocke|memoire|supabase)/,
  /\bbase de donnees\b/,
  /\bsupabase\b/,
];

const CATEGORY_RECALL_PATTERNS: ReadonlyArray<{
  category: MemoryCategory;
  patterns: RegExp[];
}> = [
  {
    category: 'preference',
    patterns: [
      /\bmes preferences\b/,
      /\bma preference\b/,
      /\bce que j['’]?aime\b/,
      /\bce que je prefere\b/,
      /\bmes gouts\b/,
    ],
  },
  {
    category: 'project',
    patterns: [
      /\bmes projets\b/,
      /\bmon projet\b/,
      /\bprojets en cours\b/,
    ],
  },
  {
    category: 'task',
    patterns: [
      /\bmes taches\b/,
      /\bma tache\b/,
      /\bma to[- ]?do\b/,
      /\bmes rappels\b/,
      /\bce que je dois faire\b/,
    ],
  },
  {
    category: 'fact',
    patterns: [
      /\bmes faits\b/,
      /\bce que je fais\b/,
      /\bma situation\b/,
    ],
  },
  {
    category: 'note',
    patterns: [
      /\bmes notes\b/,
      /\bma note\b/,
      /\bnotes enregistrees\b/,
    ],
  },
];

/**
 * Détecte si une question utilisateur demande un rappel large de sa mémoire à long terme
 * (toutes catégories ou catégories spécifiques), peu adapté à une recherche cosinus stricte.
 */
export function detectMemoryRecallIntent(text: string): MemoryRecallIntent {
  const normalized = stripAccents(text.trim());
  if (!normalized) {
    return { isBroadRecall: false, categories: [] };
  }

  const categories: MemoryCategory[] = [];
  for (const entry of CATEGORY_RECALL_PATTERNS) {
    if (entry.patterns.some((pattern) => pattern.test(normalized))) {
      categories.push(entry.category);
    }
  }

  const matchesGlobal = GLOBAL_RECALL_PATTERNS.some((pattern) =>
    pattern.test(normalized)
  );

  // Une requête globale sans catégorie précise (ex. "que sais-tu sur moi ?")
  // doit interroger toutes les catégories.
  const isBroadRecall = matchesGlobal || categories.length > 0;

  return {
    isBroadRecall,
    categories: matchesGlobal && categories.length === 0 ? [] : categories,
  };
}

/**
 * Normalise un vecteur en norme L2 (norme = 1).
 * Indispensable pour `gemini-embedding-001` tronqué à 768 dimensions (MRL),
 * car l'API ne pré-normalise pas les vecteurs réduits.
 */
export function normalizeEmbeddingVector(values: number[]): number[] {
  if (values.length === 0) {
    return values;
  }

  let sumSquares = 0;
  for (const value of values) {
    if (Number.isFinite(value)) {
      sumSquares += value * value;
    }
  }

  const norm = Math.sqrt(sumSquares);
  if (!Number.isFinite(norm) || norm === 0) {
    return values;
  }

  return values.map((value) => (Number.isFinite(value) ? value / norm : 0));
}

/**
 * Fusionne plusieurs listes de mémoires sans doublon (clé : `id`),
 * en préservant l'ordre d'apparition et en conservant le meilleur score `similarity`.
 */
export function mergeMemories(
  ...lists: ReadonlyArray<ReadonlyArray<Memory>>
): Memory[] {
  const byId = new Map<string, Memory>();
  const orderedIds: string[] = [];

  for (const list of lists) {
    for (const memory of list) {
      const existing = byId.get(memory.id);
      if (!existing) {
        byId.set(memory.id, memory);
        orderedIds.push(memory.id);
        continue;
      }

      const nextSimilarity =
        typeof memory.similarity === 'number' && Number.isFinite(memory.similarity)
          ? memory.similarity
          : undefined;
      const prevSimilarity =
        typeof existing.similarity === 'number' && Number.isFinite(existing.similarity)
          ? existing.similarity
          : undefined;

      if (
        nextSimilarity !== undefined &&
        (prevSimilarity === undefined || nextSimilarity > prevSimilarity)
      ) {
        byId.set(memory.id, { ...existing, similarity: nextSimilarity });
      }
    }
  }

  return orderedIds
    .map((id) => byId.get(id))
    .filter((item): item is Memory => item !== undefined);
}
