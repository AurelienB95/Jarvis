import { useEffect } from 'react';
import { Check, ChevronDown, Loader2, X } from 'lucide-react';
import type { MemoryCategory, PendingMemory } from '../../types';
import { MEMORY_CATEGORY_LABELS } from '../memory/MemoryCard';
import { VALID_MEMORY_CATEGORIES } from '../../utils/memoryExtraction';

interface MemoryReviewModalProps {
  items: PendingMemory[];
  isSaving: boolean;
  error?: string | null;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<PendingMemory, 'content' | 'category' | 'selected'>>
  ) => void;
  onToggleAll: (selected: boolean) => void;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function MemoryReviewModal({
  items,
  isSaving,
  error,
  onUpdateItem,
  onToggleAll,
  onConfirm,
  onClose,
}: MemoryReviewModalProps) {
  useEffect(() => {
    if (items.length === 0) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items.length, isSaving, onClose]);

  if (items.length === 0) {
    return null;
  }

  const selectedCount = items.filter(
    (item) => item.selected && item.content.trim().length > 0
  ).length;
  const allSelected = items.every((item) => item.selected);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-review-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-3xl border border-zinc-800 bg-[#111114] shadow-2xl sm:rounded-2xl">
        {/* Handle mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-zinc-700" />
        </div>

        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="memory-review-title"
              className="text-base font-semibold text-zinc-100"
            >
              Valider les mémoires extraites
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Ajustez le texte ou la catégorie puis sélectionnez les éléments à sauvegarder.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Fermer la validation de mémoire"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Barre tout sélectionner */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800/60 px-5 py-2.5 text-xs">
          <span className="text-zinc-500 tabular-nums">
            {selectedCount} / {items.length} sélectionné{selectedCount > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => onToggleAll(!allSelected)}
            disabled={isSaving}
            className="font-medium text-sky-400 transition-colors hover:text-sky-300 disabled:opacity-40"
          >
            {allSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
          </button>
        </div>

        {/* Liste éditable */}
        <ul className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {items.map((item) => (
            <li
              key={item.id}
              className={`rounded-2xl border p-3.5 transition-colors ${
                item.selected
                  ? 'border-zinc-700 bg-zinc-950/70'
                  : 'border-zinc-800/70 bg-zinc-950/30 opacity-70'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.selected}
                  aria-label={
                    item.selected
                      ? 'Désélectionner cette mémoire'
                      : 'Sélectionner cette mémoire'
                  }
                  onClick={() =>
                    onUpdateItem(item.id, { selected: !item.selected })
                  }
                  disabled={isSaving}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
                    item.selected
                      ? 'border-sky-400 bg-sky-500 text-zinc-950'
                      : 'border-zinc-600 bg-transparent text-transparent hover:border-zinc-400'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <textarea
                    rows={2}
                    value={item.content}
                    disabled={isSaving}
                    onChange={(event) =>
                      onUpdateItem(item.id, { content: event.target.value })
                    }
                    aria-label="Contenu de la mémoire proposée"
                    className="w-full resize-y rounded-xl border border-zinc-800 bg-[#111114] px-3 py-2 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-60"
                  />

                  <div className="relative w-44">
                    <select
                      value={item.category}
                      disabled={isSaving}
                      onChange={(event) =>
                        onUpdateItem(item.id, {
                          category: event.target.value as MemoryCategory,
                        })
                      }
                      aria-label="Catégorie de la mémoire proposée"
                      className="h-9 w-full appearance-none rounded-lg border border-zinc-800 bg-[#111114] pl-3 pr-8 text-xs font-medium text-zinc-200 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-60"
                    >
                      {VALID_MEMORY_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {MEMORY_CATEGORY_LABELS[category]}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* Erreur éventuelle lors de la sauvegarde */}
        {error && (
          <div
            role="alert"
            className="mx-5 mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-300"
          >
            {error}
          </div>
        )}

        {/* Pied de modale */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-zinc-800/80 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-[44px] rounded-xl border border-zinc-800 px-4 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:opacity-40"
          >
            Ignorer
          </button>

          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={isSaving || selectedCount === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Sauvegarde…</span>
              </>
            ) : (
              <span>Enregistrer la sélection ({selectedCount})</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
