export const DEFAULT_CHUNK_SIZE = 500;

function splitLongSegment(segment: string, maxChunkSize: number): string[] {
  const words = segment.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChunkSize) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChunkSize) {
        chunks.push(word.slice(i, i + maxChunkSize));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChunkSize) {
      current = candidate;
    } else {
      if (current) {
        chunks.push(current);
      }
      current = word;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Découpe un texte long en chunks d'environ `maxChunkSize` caractères (500 par défaut),
 * en privilégiant les coupures de paragraphes, puis de phrases, puis de mots.
 */
export function chunkText(
  text: string,
  maxChunkSize: number = DEFAULT_CHUNK_SIZE
): string[] {
  const safeMax = Math.max(50, Math.trunc(maxChunkSize || DEFAULT_CHUNK_SIZE));
  const normalized = text.replace(/\r\n/g, '\n').trim();

  if (!normalized) {
    return [];
  }

  if (normalized.length <= safeMax) {
    return [normalized];
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= safeMax) {
      units.push(paragraph);
      continue;
    }

    const sentences = paragraph
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      if (sentence.length <= safeMax) {
        units.push(sentence);
      } else {
        units.push(...splitLongSegment(sentence, safeMax));
      }
    }
  }

  const chunks: string[] = [];
  let current = '';

  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= safeMax) {
      current = candidate;
    } else {
      if (current) {
        chunks.push(current);
      }
      current = unit;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
