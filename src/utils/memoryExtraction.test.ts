import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMemorizationIntent,
  parseExtractedMemoriesJson,
} from './memoryExtraction';

test('detectMemorizationIntent reconnaît les demandes explicites de mémorisation', () => {
  assert.equal(detectMemorizationIntent('Retiens que je préfère le café noir.'), true);
  assert.equal(detectMemorizationIntent('Conserve ces décisions pour plus tard'), true);
  assert.equal(detectMemorizationIntent('Enregistre en mémoire cette contrainte'), true);
  assert.equal(detectMemorizationIntent('Mémorise mon numéro de dossier'), true);
  assert.equal(detectMemorizationIntent("N'oublie pas la deadline de vendredi"), true);
  assert.equal(detectMemorizationIntent('Quel temps fait-il à Lyon ?'), false);
  assert.equal(detectMemorizationIntent('Résume ce fichier CSV'), false);
});

test('parseExtractedMemoriesJson gère JSON pur, balises Markdown, déduplication et fallback catégorie', () => {
  const fenced = '```json\n[\n  {"content":"Préfère les réponses courtes.","category":"preference"},\n  {"content":"Préfère les réponses courtes.","category":"preference"},\n  {"content":"Budget max 1500 EUR","category":"unknown_cat"},\n  {"content":"   ","category":"note"}\n]\n```';
  const parsed = parseExtractedMemoriesJson(fenced);
  assert.deepEqual(parsed, [
    { content: 'Préfère les réponses courtes.', category: 'preference' },
    { content: 'Budget max 1500 EUR', category: 'note' },
  ]);

  assert.deepEqual(parseExtractedMemoriesJson('[]'), []);
  assert.deepEqual(parseExtractedMemoriesJson('pas du json'), []);
  assert.deepEqual(parseExtractedMemoriesJson('{"content":"objet seul"}'), []);
});
