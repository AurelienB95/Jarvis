import test from 'node:test';
import assert from 'node:assert/strict';
import type { Memory } from '../types';
import {
  detectMemoryRecallIntent,
  mergeMemories,
  normalizeEmbeddingVector,
} from './memoryRetrieval';

function makeMemory(id: string, similarity?: number): Memory {
  return {
    id,
    content: `Memory ${id}`,
    category: 'note',
    similarity,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
}

test('detectMemoryRecallIntent détecte les requêtes globales et ciblées', () => {
  assert.deepEqual(
    detectMemoryRecallIntent('Résume mes préférences enregistrées'),
    { isBroadRecall: true, categories: ['preference'] }
  );
  assert.deepEqual(
    detectMemoryRecallIntent('Rappelle-moi mes projets en cours'),
    { isBroadRecall: true, categories: ['project'] }
  );
  assert.deepEqual(
    detectMemoryRecallIntent('Que sais-tu sur moi ?'),
    { isBroadRecall: true, categories: [] }
  );
  assert.deepEqual(
    detectMemoryRecallIntent('Mes tâches et mes notes'),
    { isBroadRecall: true, categories: ['task', 'note'] }
  );
  assert.deepEqual(
    detectMemoryRecallIntent('Explique-moi le théorème de Pythagore'),
    { isBroadRecall: false, categories: [] }
  );
});

test('normalizeEmbeddingVector normalise en norme L2 et gère le vecteur nul', () => {
  const normalized = normalizeEmbeddingVector([3, 4]);
  assert.equal(normalized.length, 2);
  assert.ok(Math.abs(normalized[0] - 0.6) < 1e-9);
  assert.ok(Math.abs(normalized[1] - 0.8) < 1e-9);

  const norm = Math.sqrt(normalized.reduce((acc, v) => acc + v * v, 0));
  assert.ok(Math.abs(norm - 1) < 1e-9);

  assert.deepEqual(normalizeEmbeddingVector([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(normalizeEmbeddingVector([]), []);
});

test('mergeMemories déduplique par id et conserve la meilleure similarité', () => {
  const a1 = makeMemory('a', 0.62);
  const b = makeMemory('b');
  const a2 = makeMemory('a', 0.81);
  const c = makeMemory('c', 0.45);

  const merged = mergeMemories([a1, b], [a2, c]);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['a', 'b', 'c']
  );
  assert.equal(merged[0].similarity, 0.81);
  assert.equal(merged[1].similarity, undefined);
  assert.equal(merged[2].similarity, 0.45);
});
