import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ChevronDown, FileUp, Loader2, Plus, Search, X } from 'lucide-react';
import type { Memory, MemoryCategory } from '../../types';
import { chunkText, DEFAULT_CHUNK_SIZE } from '../../utils/chunk';
import { MEMORY_CATEGORY_LABELS, MemoryCard } from './MemoryCard';

const CATEGORY_OPTIONS: MemoryCategory[] = [
  'note',
  'preference',
  'fact',
  'project',
  'task',
  'other',
];

interface MemoryViewProps {
  memories: Memory[];
  searchResults: Memory[] | null;
  lastQuery: string;
  isConfigured: boolean;
  isLoading: boolean;
  isSearching: boolean;
  isSaving: boolean;
  error: string | null;
  onSearch: (query: string) => Promise<Memory[]>;
  onClearSearch: () => void;
  onAddMemory: (
    content: string,
    category: MemoryCategory,
    options?: { metadata?: Record<string, unknown> }
  ) => Promise<Memory[]>;
  onDeleteMemory: (id: string) => Promise<void>;
  onOpenSettings: () => void;
}

export function MemoryView({
  memories,
  searchResults,
  lastQuery,
  isConfigured,
  isLoading,
  isSearching,
  isSaving,
  error,
  onSearch,
  onClearSearch,
  onAddMemory,
  onDeleteMemory,
  onOpenSettings,
}: MemoryViewProps) {
  const [searchInput, setSearchInput] = useState(lastQuery);
  const [activeCategory, setActiveCategory] = useState<MemoryCategory | 'all'>('all');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('note');
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const estimatedChunks = useMemo(
    () => (content.trim() ? chunkText(content, DEFAULT_CHUNK_SIZE).length : 0),
    [content]
  );

  const displayedMemories = useMemo(() => {
    const source = searchResults !== null ? searchResults : memories;
    if (activeCategory === 'all') {
      return source;
    }
    return source.filter((item) => item.category === activeCategory);
  }, [memories, searchResults, activeCategory]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    void onSearch(searchInput);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    onClearSearch();
  };

  const handleFileImport = async (event: ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    setFeedback(null);
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.txt') && !lowerName.endsWith('.md')) {
      setLocalError('Format non pris en charge : importez un fichier .txt ou .md.');
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      setContent(text);
      setImportedFileName(file.name);
      setFeedback(`Fichier « ${file.name} » chargé. Vérifiez et enregistrez.`);
    } catch {
      setLocalError('Impossible de lire le fichier sélectionné.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSaveMemory = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    setFeedback(null);

    if (!content.trim()) {
      setLocalError('Saisissez du texte ou importez un fichier avant d’enregistrer.');
      return;
    }

    try {
      const created = await onAddMemory(content, category, {
        metadata: importedFileName ? { filename: importedFileName } : undefined,
      });
      setContent('');
      setImportedFileName(null);
      setFeedback(
        created.length > 1
          ? `${created.length} segments indexés et enregistrés dans la mémoire.`
          : 'Mémoire indexée et enregistrée.'
      );
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.'
      );
    }
  };

  if (!isConfigured) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-md flex-col items-center justify-center px-6 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
          Mémoire non connectée
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          Configurez Supabase (pgvector) et Gemini dans les réglages pour indexer et rechercher vos mémoires.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-6 min-h-[44px] rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          Ouvrir les réglages
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pb-24 pt-5 sm:px-6 lg:grid-cols-12">
      {/* Colonne ajout / import */}
      <section className="lg:col-span-5">
        <form
          onSubmit={(e) => void handleSaveMemory(e)}
          className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-100">
              Ajouter à la mémoire
            </h2>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={(e) => void handleFileImport(e)}
              className="sr-only"
              aria-label="Importer un fichier texte ou Markdown"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 whitespace-nowrap"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Importer .txt/.md</span>
            </button>
          </div>

          <div className="mt-4">
            <label
              htmlFor="memory-category"
              className="block text-xs font-medium text-zinc-400"
            >
              Catégorie
            </label>
            <div className="relative mt-1.5">
              <select
                id="memory-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                className="h-11 w-full appearance-none rounded-xl border border-zinc-800 bg-zinc-950/70 pl-3.5 pr-10 text-sm text-zinc-100 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {MEMORY_CATEGORY_LABELS[opt]}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="memory-content"
              className="block text-xs font-medium text-zinc-400"
            >
              Contenu
            </label>
            <textarea
              id="memory-content"
              rows={6}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Collez une note, un fait, une préférence ou importez un fichier .txt / .md…"
              className="mt-1.5 w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span className="tabular-nums">
                {content.length} caractères
                {estimatedChunks > 1 ? ` · ${estimatedChunks} segments` : ''}
              </span>
              {importedFileName && (
                <span className="truncate max-w-[180px] text-sky-400">
                  {importedFileName}
                </span>
              )}
            </div>
          </div>

          {localError && (
            <p className="mt-3 text-xs text-rose-400" role="alert">
              {localError}
            </p>
          )}
          {feedback && (
            <p className="mt-3 text-xs text-emerald-400" role="status">
              {feedback}
            </p>
          )}

          <button
            type="submit"
            disabled={isSaving || content.trim().length === 0}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Indexation en cours…</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Indexer et enregistrer</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* Colonne recherche & liste */}
      <section className="lg:col-span-7">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Recherche sémantique dans la mémoire…"
              aria-label="Recherche sémantique dans la mémoire"
              className="h-11 w-full rounded-xl border border-zinc-800 bg-[#111114] pl-10 pr-10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {(searchInput || searchResults !== null) && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Effacer la recherche"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isSearching || searchInput.trim().length === 0}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:opacity-40 whitespace-nowrap"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              'Chercher'
            )}
          </button>
        </form>

        {/* Filtres par catégorie */}
        <div
          className="mt-3 flex gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filtrer par catégorie"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setActiveCategory('all')}
            className={`min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
              activeCategory === 'all'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300'
            }`}
          >
            Toutes
          </button>
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              role="tab"
              aria-selected={activeCategory === opt}
              onClick={() => setActiveCategory(opt)}
              className={`min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
                activeCategory === opt
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300'
              }`}
            >
              {MEMORY_CATEGORY_LABELS[opt]}
            </button>
          ))}
        </div>

        {searchResults !== null && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="tabular-nums">
              {displayedMemories.length} résultat
              {displayedMemories.length > 1 ? 's' : ''} pour « {lastQuery} »
            </span>
            <button
              type="button"
              onClick={handleClearSearch}
              className="font-medium text-sky-400 hover:text-sky-300"
            >
              Tout afficher
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Chargement des mémoires…</span>
            </div>
          ) : displayedMemories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-12 text-center">
              <p className="text-sm text-zinc-400">
                {searchResults !== null
                  ? 'Aucune mémoire suffisamment proche n’a été trouvée.'
                  : 'Aucune mémoire enregistrée pour le moment.'}
              </p>
            </div>
          ) : (
            displayedMemories.map((memory) => (
              <MemoryCard
                key={memory.id}
                memory={memory}
                onDelete={onDeleteMemory}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
