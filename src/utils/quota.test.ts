import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampResetDayForMonth,
  getCycleStartDate,
  getCycleSinceIso,
  getNextResetDate,
  getPeriodKey,
  getQuotaPercentage,
  getRemainingTokens,
  isQuotaExceeded,
  sumQuotaLogs,
} from './quota';
import {
  formatRelativeTime,
  formatSimilarity,
  formatTokens,
  formatTokensCompact,
} from './format';
import { mapRoleFromDb, mapRoleToDb } from '../services/supabase';
import {
  buildSystemPrompt,
  DEFAULT_EMBEDDING_MODEL,
  EMBEDDING_OUTPUT_DIMENSIONALITY,
  getModelAttemptChain,
  isQuotaOrRateLimitError,
} from '../services/gemini';
import {
  DEFAULT_APP_CONFIG,
  isConfigComplete,
  normalizeAppConfig,
} from '../services/storage';

test('clampResetDayForMonth gère février non-bissextile et bissextile', () => {
  assert.equal(clampResetDayForMonth(2025, 1, 31), 28);
  assert.equal(clampResetDayForMonth(2024, 1, 31), 29);
  assert.equal(clampResetDayForMonth(2026, 3, 31), 30);
  assert.equal(clampResetDayForMonth(2026, 11, 15), 15);
});

test('getCycleStartDate et getCycleSinceIso calculent le début de cycle correctement', () => {
  const afterReset = new Date('2026-12-19T12:00:00.000Z');
  assert.equal(getCycleSinceIso(10, afterReset), '2026-12-10T00:00:00.000Z');
  assert.equal(getPeriodKey(10, afterReset), '2026-12');

  const onReset = new Date('2026-12-10T00:00:00.000Z');
  assert.equal(getCycleSinceIso(10, onReset), '2026-12-10T00:00:00.000Z');

  const beforeReset = new Date('2026-01-05T08:30:00.000Z');
  assert.equal(getCycleSinceIso(15, beforeReset), '2025-12-15T00:00:00.000Z');
  assert.equal(getPeriodKey(15, beforeReset), '2025-12');

  const marchBefore = new Date('2025-03-10T00:00:00.000Z');
  assert.equal(getCycleStartDate(31, marchBefore).toISOString(), '2025-02-28T00:00:00.000Z');
});

test('getNextResetDate calcule la prochaine date de réinitialisation', () => {
  assert.equal(
    getNextResetDate(20, new Date('2026-12-10T00:00:00.000Z')).toISOString(),
    '2026-12-20T00:00:00.000Z'
  );
  assert.equal(
    getNextResetDate(10, new Date('2026-12-10T00:00:00.000Z')).toISOString(),
    '2027-01-10T00:00:00.000Z'
  );
});

test('helpers quota pourcentage, dépassement, restant et somme', () => {
  assert.equal(getQuotaPercentage(250, 1000), 25);
  assert.equal(getQuotaPercentage(1500, 1000), 100);
  assert.equal(isQuotaExceeded(1000, 1000), true);
  assert.equal(isQuotaExceeded(999, 1000), false);
  assert.equal(getRemainingTokens(350, 1000), 650);
  assert.deepEqual(
    sumQuotaLogs([
      { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      { promptTokens: 200, completionTokens: 100, totalTokens: 300 },
    ]),
    { promptTokens: 300, completionTokens: 150, totalTokens: 450 }
  );
});

test('formatters tokens, similarité et temps relatif', () => {
  assert.match(formatTokens(12345), /12.345/);
  assert.ok(formatTokensCompact(1500).length > 0);
  assert.equal(formatSimilarity(0.874), '87 %');
  assert.equal(formatSimilarity(undefined), '—');

  const now = new Date('2026-12-19T12:00:00.000Z');
  assert.equal(formatRelativeTime('2026-12-19T11:59:40.000Z', now), "à l'instant");
  assert.equal(formatRelativeTime('2026-12-19T11:55:00.000Z', now), 'il y a 5 min');
  assert.equal(formatRelativeTime('2026-12-19T09:00:00.000Z', now), 'il y a 3 h');
  assert.equal(formatRelativeTime('2026-12-16T12:00:00.000Z', now), 'il y a 3 j');
});

test('mapping des rôles Supabase user/model <-> user/assistant', () => {
  assert.equal(mapRoleToDb('user'), 'user');
  assert.equal(mapRoleToDb('assistant'), 'model');
  assert.throws(() => mapRoleToDb('system'));

  assert.equal(mapRoleFromDb('user'), 'user');
  assert.equal(mapRoleFromDb('model'), 'assistant');
});

test('isQuotaOrRateLimitError détecte 429 et RESOURCE_EXHAUSTED uniquement', () => {
  assert.equal(isQuotaOrRateLimitError({ status: 429 }), true);
  assert.equal(isQuotaOrRateLimitError({ error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }), true);
  assert.equal(isQuotaOrRateLimitError(new Error('Quota exceeded for metric')), true);
  assert.equal(isQuotaOrRateLimitError({ status: 500, message: 'Internal error' }), false);
});

test('buildSystemPrompt injecte les mémoires récupérées dans le prompt système', () => {
  const withoutMemories = buildSystemPrompt('Base Jarvis', []);
  assert.equal(withoutMemories, 'Base Jarvis');

  const withMemories = buildSystemPrompt('Base Jarvis', [
    {
      id: 'm1',
      content: 'Préfère les réponses courtes.',
      category: 'preference',
      similarity: 0.92,
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    },
  ]);
  assert.match(withMemories, /Base Jarvis/);
  assert.match(withMemories, /preference/);
  assert.match(withMemories, /92 %/);
  assert.match(withMemories, /Préfère les réponses courtes\./);
});

test('normalizeAppConfig et isConfigComplete valident la configuration', () => {
  const cfg = normalizeAppConfig({
    supabaseUrl: ' https://demo.supabase.co ',
    supabaseKey: ' anon-key ',
    geminiApiKey: ' ai-key ',
    quotaResetDay: 45,
    quotaLimit: -10,
  });
  assert.equal(cfg.supabaseUrl, 'https://demo.supabase.co');
  assert.equal(cfg.quotaResetDay, 31);
  assert.equal(cfg.quotaLimit, 500_000);
  assert.equal(isConfigComplete(cfg), true);
  assert.equal(isConfigComplete({ ...cfg, geminiApiKey: '' }), false);
  assert.equal(DEFAULT_APP_CONFIG.embeddingModel, 'gemini-embedding-001');
  assert.equal(DEFAULT_EMBEDDING_MODEL, 'gemini-embedding-001');
  assert.equal(EMBEDDING_OUTPUT_DIMENSIONALITY, 768);
  assert.equal(
    normalizeAppConfig({ embeddingModel: 'text-embedding-004' }).embeddingModel,
    'gemini-embedding-001'
  );
});

test('getModelAttemptChain applique la chaîne de repli 429 attendue', () => {
  assert.deepEqual(getModelAttemptChain('gemini-helium'), [
    'gemini-helium',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ]);
  assert.deepEqual(getModelAttemptChain('gemini-4-hydrogen'), [
    'gemini-4-hydrogen',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ]);
  assert.deepEqual(getModelAttemptChain('gemini-2.5-flash'), [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ]);
  assert.deepEqual(getModelAttemptChain('gemini-2.5-flash-lite'), [
    'gemini-2.5-flash-lite',
  ]);
});
