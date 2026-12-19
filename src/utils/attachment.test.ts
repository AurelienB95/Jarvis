import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStoredMessageContent,
  buildTextPromptWithAttachments,
  formatFileSize,
  getAttachmentKind,
  parseStoredAttachment,
  parseStoredAttachments,
  resolveMimeType,
  validateAttachmentSelection,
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

test('validateAttachmentSelection applique déduplication, limite de 5 fichiers et taille totale de 15 Mo', () => {
  const mkFile = (name: string, size: number, type = 'text/plain', lastModified = 1) => ({
    name,
    size,
    type,
    lastModified,
  });

  // Ajout incrémental + déduplication + format invalide
  const step1 = validateAttachmentSelection(
    [mkFile('a.txt', 1000)],
    [mkFile('a.txt', 1000), mkFile('b.pdf', 2000, 'application/pdf'), mkFile('bad.exe', 100, 'application/octet-stream')]
  );
  assert.equal(step1.accepted.length, 2);
  assert.match(step1.error ?? '', /Format non pris en charge/);

  // Limite max 5 fichiers
  const step2 = validateAttachmentSelection(
    [mkFile('1.txt', 10), mkFile('2.txt', 10), mkFile('3.txt', 10), mkFile('4.txt', 10)],
    [mkFile('5.txt', 10), mkFile('6.txt', 10)]
  );
  assert.equal(step2.accepted.length, 5);
  assert.match(step2.error ?? '', /maximum 5 fichiers/);

  // Limite taille totale 15 Mo
  const step3 = validateAttachmentSelection(
    [mkFile('big1.pdf', 10 * 1024 * 1024, 'application/pdf')],
    [mkFile('big2.pdf', 6 * 1024 * 1024, 'application/pdf'), mkFile('ok.txt', 1024)]
  );
  assert.equal(step3.accepted.length, 2);
  assert.deepEqual(
    step3.accepted.map((f) => f.name),
    ['big1.pdf', 'ok.txt']
  );
  assert.match(step3.error ?? '', /15,0 Mo/);
});

test('buildStoredMessageContent et parseStoredAttachments gèrent un ou plusieurs fichiers sans base64', () => {
  const single = buildStoredMessageContent('Résume ce devis', 'devis.pdf');
  assert.equal(single, '[Fichier joint : devis.pdf]\nRésume ce devis');
  assert.deepEqual(parseStoredAttachments(single), {
    attachmentNames: ['devis.pdf'],
    body: 'Résume ce devis',
  });
  assert.equal(parseStoredAttachment(single).attachmentName, 'devis.pdf');

  const multi = buildStoredMessageContent('Compare ces documents', ['plan.pdf', 'devis.csv']);
  assert.equal(multi, '[Fichiers joints : plan.pdf, devis.csv]\nCompare ces documents');
  assert.deepEqual(parseStoredAttachments(multi), {
    attachmentNames: ['plan.pdf', 'devis.csv'],
    body: 'Compare ces documents',
  });

  const filesOnly = buildStoredMessageContent('', ['a.png', 'b.md']);
  assert.equal(filesOnly, '[Fichiers joints : a.png, b.md]');
  assert.deepEqual(parseStoredAttachments(filesOnly), {
    attachmentNames: ['a.png', 'b.md'],
    body: '',
  });

  const plain = parseStoredAttachments('Simple question');
  assert.deepEqual(plain, {
    attachmentNames: [],
    body: 'Simple question',
  });
});

test('buildTextPromptWithAttachments identifie chaque fichier texte avec --- Fichier : nom ---', () => {
  const result = buildTextPromptWithAttachments('Compare les deux', [
    {
      name: 'ventes.csv',
      mimeType: 'text/csv',
      kind: 'text',
      size: 24,
      textContent: 'mois,total\njanvier,1200',
    },
    {
      name: 'plan.pdf',
      mimeType: 'application/pdf',
      kind: 'binary',
      size: 2048,
      inlineData: { mimeType: 'application/pdf', data: 'BASE64' },
    },
    {
      name: 'notes.txt',
      mimeType: 'text/plain',
      kind: 'text',
      size: 16,
      textContent: 'Objectif Q1',
    },
  ]);

  assert.match(result, /--- Fichier : ventes\.csv ---\nmois,total\njanvier,1200/);
  assert.match(result, /--- Fichier : notes\.txt ---\nObjectif Q1/);
  assert.match(result, /Compare les deux/);
  assert.ok(!result.includes('BASE64'));
});
