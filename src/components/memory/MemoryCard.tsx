import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import type { Memory, MemoryCategory } from '../../types';
import { formatRelativeTime, formatSimilarity } from '../../utils/format';

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preference: 'Préférence',
  fact: 'Fait',
  project: 'Projet',
  task: 'Tâche',
  note: 'Note',
  other: 'Autre',
};

interface MemoryCardProps {
  memory: Memory;
  onDelete: (id: string) => Promise<void>;
}

export function MemoryCard({ memory, onDelete }: MemoryCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const chunkIndex =
    typeof memory.metadata?.chunkIndex === 'number'
      ? memory.metadata.chunkIndex
      : null;
  const chunkCount =
    typeof memory.metadata?.chunkCount === 'number'
      ? memory.metadata.chunkCount
      : null;

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(memory.id);
    } finally {
      setIsDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <article className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4 transition-colors hover:border-zinc-700/80">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
          <span className="font-medium text-zinc-400">
            {MEMORY_CATEGORY_LABELS[memory.category]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatRelativeTime(memory.createdAt)}</span>
          {typeof memory.similarity === 'number' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-sky-400 tabular-nums">
                {formatSimilarity(memory.similarity)}
              </span>
            </>
          )}
          {chunkIndex && chunkCount && chunkCount > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Partie {chunkIndex}/{chunkCount}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {confirming ? (
            <>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={isDeleting}
                className="min-h-[34px] rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                {isDeleting && (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                )}
                <span>Supprimer</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label={`Supprimer la mémoire : ${memory.content.slice(0, 40)}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-800/80 hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-zinc-200 whitespace-pre-wrap break-words">
        {memory.content}
      </p>
    </article>
  );
}
