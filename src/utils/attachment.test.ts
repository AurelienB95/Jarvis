import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStoredMessageContent,
  buildTextPromptWithAttachment,
  formatFileSize,
  getAttachmentKind,
  parseStoredAttachment,
  resolveMimeType,
} from './attachment';

test('getAttachmentKind classe correctement texte vs binaire et rejette les autres', () => {
  assert.equal(getAttachmentKind('devis.pdf'), 'binary');
  assert.equal(getAttachmentKind('photo.PNG'), 'binary');
  assert.equal(getAttachmentKind('capture.jpg'), 'binary');
  assert.equal(getAttachmentKind('image.webp'), 'binary');
  assert.equal(getAttachmentKind('notes.md'), 'text');
  assert.equal(getAttachmentKind('data.csv'), 'text');
  assert.equal(getAttachmentKind('config.json'), 'text');
  assert.equal(getAttachmentKind('readme.txt'), 'text');
  assert.equal(getAttachmentKind('malware.exe'), null);
});

test('resolveMimeType infère les types MIME standards depuis l’extension', () => {
  assert.equal(resolveMimeType('devis.pdf', ''), 'application/pdf');
  assert.equal(resolveMimeType('notes.md', ''), 'text/markdown');
  assert.equal(resolveMimeType('table.csv', ''), 'text/csv');
  assert.equal(resolveMimeType('payload.json', ''), 'application/json');
  assert.equal(resolveMimeType('img.jpg', ''), 'image/jpeg');
});

test('formatFileSize formate octets, Ko et Mo en français', () => {
  assert.equal(formatFileSize(512), '512 o');
  assert.equal(formatFileSize(2048), '2 Ko');
  assert.equal(formatFileSize(1.5 * 1024 * 1024), '1,5 Mo');
});

test('buildStoredMessageContent et parseStoredAttachment préservent le libellé propre sans base64', () => {
  const stored = buildStoredMessageContent('Résume ce devis', 'devis.pdf');
  assert.equal(stored, '[Fichier joint : devis.pdf]\nRésume ce devis');

  const parsed = parseStoredAttachment(stored);
  assert.equal(parsed.attachmentName, 'devis.pdf');
  assert.equal(parsed.body, 'Résume ce devis');

  const fileOnly = buildStoredMessageContent('', 'facture.png');
  assert.equal(fileOnly, '[Fichier joint : facture.png]');
  assert.deepEqual(parseStoredAttachment(fileOnly), {
    attachmentName: 'facture.png',
    body: '',
  });

  const plain = parseStoredAttachment('Simple question');
  assert.equal(plain.attachmentName, undefined);
  assert.equal(plain.body, 'Simple question');
});

test('buildTextPromptWithAttachment injecte le contenu texte brut dans le prompt Gemini', () => {
  const result = buildTextPromptWithAttachment('Explique ce CSV', {
    name: 'ventes.csv',
    mimeType: 'text/csv',
    kind: 'text',
    size: 24,
    textContent: 'mois,total\njanvier,1200',
  });
  assert.match(result, /\[Contenu du fichier joint : ventes\.csv\]/);
  assert.match(result, /mois,total\njanvier,1200/);
  assert.match(result, /Explique ce CSV/);
});
