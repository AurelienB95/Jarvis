import { useEffect, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Eye, EyeOff, RotateCcw, Save } from 'lucide-react';
import type { AppConfig } from '../../types';
import {
  DEFAULT_GEMINI_MODEL,
  FINAL_FALLBACK_MODEL,
  SECONDARY_FALLBACK_MODEL,
} from '../../services/gemini';

const MODEL_OPTIONS = [
  { value: DEFAULT_GEMINI_MODEL, label: 'gemini-helium (Recommandé — rapide & économe)' },
  { value: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen' },
  { value: SECONDARY_FALLBACK_MODEL, label: 'gemini-2.5-flash' },
];

interface SettingsViewProps {
  config: AppConfig;
  onSave: (nextConfig: AppConfig) => AppConfig;
  onReset: () => AppConfig;
}

export function SettingsView({ config, onSave, onReset }: SettingsViewProps) {
  const [form, setForm] = useState<AppConfig>(config);
  const [showSupabaseKey, setShowSupabaseKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(config);
  }, [config]);

  const updateField = <K extends keyof AppConfig>(
    key: K,
    value: AppConfig[K]
  ) => {
    setSavedFeedback(false);
    setError(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.supabaseUrl.trim() && !/^https?:\/\//i.test(form.supabaseUrl.trim())) {
      setError("L'URL Supabase doit commencer par https:// ou http://.");
      return;
    }

    if (form.quotaResetDay < 1 || form.quotaResetDay > 31) {
      setError('Le jour de réinitialisation doit être compris entre 1 et 31.');
      return;
    }

    if (form.quotaLimit < 0) {
      setError('La limite de quota doit être un nombre positif.');
      return;
    }

    const saved = onSave(form);
    setForm(saved);
    setSavedFeedback(true);
  };

  const handleConfirmReset = () => {
    const defaults = onReset();
    setForm(defaults);
    setConfirmReset(false);
    setSavedFeedback(false);
    setError(null);
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-5 sm:px-6">
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-zinc-800/80 bg-[#111114] p-5 sm:p-6"
      >
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Connexions & quotas
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Les clés sont stockées uniquement dans le stockage local de ce navigateur (localStorage) pour le déploiement GitHub Pages.
          </p>
        </div>

        <div className="space-y-4 border-t border-zinc-800/80 pt-5">
          <div>
            <label
              htmlFor="setting-supabase-url"
              className="block text-xs font-medium text-zinc-300"
            >
              URL Supabase
            </label>
            <input
              id="setting-supabase-url"
              type="url"
              value={form.supabaseUrl}
              onChange={(e) => updateField('supabaseUrl', e.target.value)}
              placeholder="https://xxxxxxxxxxxx.supabase.co"
              autoComplete="off"
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div>
            <label
              htmlFor="setting-supabase-key"
              className="block text-xs font-medium text-zinc-300"
            >
              Clé Supabase (anon / publishable)
            </label>
            <div className="relative mt-1.5">
              <input
                id="setting-supabase-key"
                type={showSupabaseKey ? 'text' : 'password'}
                value={form.supabaseKey}
                onChange={(e) => updateField('supabaseKey', e.target.value)}
                placeholder="eyJhbGciOi..."
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 pl-3.5 pr-11 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
              <button
                type="button"
                onClick={() => setShowSupabaseKey((prev) => !prev)}
                aria-label={
                  showSupabaseKey
                    ? 'Masquer la clé Supabase'
                    : 'Afficher la clé Supabase'
                }
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
              >
                {showSupabaseKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="setting-gemini-key"
              className="block text-xs font-medium text-zinc-300"
            >
              Clé API Gemini
            </label>
            <div className="relative mt-1.5">
              <input
                id="setting-gemini-key"
                type={showGeminiKey ? 'text' : 'password'}
                value={form.geminiApiKey}
                onChange={(e) => updateField('geminiApiKey', e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 pl-3.5 pr-11 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
              <button
                type="button"
                onClick={() => setShowGeminiKey((prev) => !prev)}
                aria-label={
                  showGeminiKey
                    ? 'Masquer la clé API Gemini'
                    : 'Afficher la clé API Gemini'
                }
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
              >
                {showGeminiKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-zinc-800/80 pt-5 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label
              htmlFor="setting-model"
              className="block text-xs font-medium text-zinc-300"
            >
              Modèle Gemini principal
            </label>
            <div className="relative mt-1.5">
              <select
                id="setting-model"
                value={form.geminiModel ?? DEFAULT_GEMINI_MODEL}
                onChange={(e) => updateField('geminiModel', e.target.value)}
                className="h-11 w-full appearance-none rounded-xl border border-zinc-800 bg-zinc-950/70 pl-3.5 pr-10 text-sm text-zinc-100 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                {MODEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 text-xs text-zinc-500">
              Repli automatique en cas d’erreur 429 ou de quota dépassé :{' '}
              {SECONDARY_FALLBACK_MODEL}, puis {FINAL_FALLBACK_MODEL}.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="setting-quota-limit"
              className="block text-xs font-medium text-zinc-300"
            >
              Limite mensuelle (tokens)
            </label>
            <input
              id="setting-quota-limit"
              type="number"
              min={0}
              step={1000}
              value={form.quotaLimit}
              onChange={(e) =>
                updateField('quotaLimit', Number(e.target.value) || 0)
              }
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div>
            <label
              htmlFor="setting-reset-day"
              className="block text-xs font-medium text-zinc-300"
            >
              Jour de reset
            </label>
            <input
              id="setting-reset-day"
              type="number"
              min={1}
              max={31}
              value={form.quotaResetDay}
              onChange={(e) =>
                updateField('quotaResetDay', Number(e.target.value) || 1)
              }
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>
        </div>

        <div className="border-t border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            aria-expanded={showAdvanced}
            className="text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 rounded"
          >
            {showAdvanced
              ? 'Masquer les paramètres avancés'
              : 'Afficher les paramètres avancés'}
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="setting-threshold"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Seuil de similarité (0–1)
                  </label>
                  <input
                    id="setting-threshold"
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={form.similarityThreshold ?? 0.5}
                    onChange={(e) =>
                      updateField(
                        'similarityThreshold',
                        Number(e.target.value)
                      )
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Recommandé : 0.4 à 0.6 (repli auto à 0.3 si aucun résultat).
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="setting-max-memories"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Mémoires max par question
                  </label>
                  <input
                    id="setting-max-memories"
                    type="number"
                    min={1}
                    max={20}
                    value={form.maxMemoriesPerQuery ?? 5}
                    onChange={(e) =>
                      updateField(
                        'maxMemoriesPerQuery',
                        Number(e.target.value) || 5
                      )
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="setting-system-prompt"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Instructions système
                </label>
                <textarea
                  id="setting-system-prompt"
                  rows={3}
                  value={form.systemPrompt ?? ''}
                  onChange={(e) => updateField('systemPrompt', e.target.value)}
                  className="mt-1.5 w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm leading-relaxed text-zinc-100 focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs text-rose-400" role="alert">
            {error}
          </p>
        )}

        {savedFeedback && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400" role="status">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réglages enregistrés localement.</span>
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-zinc-800/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmReset}
                className="min-h-[44px] rounded-xl bg-rose-500/15 px-4 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                Confirmer la réinitialisation
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded-xl px-3 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-800 px-4 text-sm font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Réinitialiser</span>
            </button>
          )}

          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-6 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Enregistrer</span>
          </button>
        </div>
      </form>
    </div>
  );
}
