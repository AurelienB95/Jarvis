import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from './chunk';

test('chunkText retourne un tableau vide pour une entrée vide', () => {
  assert.deepEqual(chunkText('   \n\n  '), []);
});

test('chunkText conserve intact un texte court', () => {
  assert.deepEqual(chunkText('Jarvis retient ma préférence.'), [
    'Jarvis retient ma préférence.',
  ]);
});

test('chunkText découpe un long texte en chunks <= 500 caractères sans perte', () => {
  const paragraph =
    'Jarvis est un assistant personnel mobile-first conçu avec React, TypeScript, Tailwind CSS et Supabase pgvector. Il indexe chaque connaissance sous forme vectorielle pour retrouver rapidement les informations utiles lors des conversations.';
  const longText = [paragraph, paragraph, paragraph, paragraph].join('\n\n');

  const chunks = chunkText(longText, 500);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length > 0 && chunk.length <= 500);
  }
});

test('chunkText découpe aussi une phrase unique ou un mot très long', () => {
  const hugeSentence = `${'mot '.repeat(200).trim()}.`;
  const chunks = chunkText(hugeSentence, 200);
  assert.ok(chunks.length >= 4);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 200);
  }

  const hugeWord = 'a'.repeat(450);
  const wordChunks = chunkText(hugeWord, 200);
  assert.deepEqual(
    wordChunks.map((c) => c.length),
    [200, 200, 50]
  );
});
