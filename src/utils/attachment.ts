import type { ChatAttachment } from '../types';

export const ATTACHMENT_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json';

export const MAX_ATTACHMENTS_PER_MESSAGE = 5;
export const MAX_TOTAL_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 Mo
export const MAX_ATTACHMENT_SIZE_BYTES = MAX_TOTAL_ATTACHMENT_SIZE_BYTES;

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const BINARY_EXTENSIONS = new Set(['.pdf', ...IMAGE_EXTENSIONS]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
};

const ATTACHMENT_PREFIX_REGEX =
  /^\[Fichiers?\s+joints?\s*:\s*([^\]]+)\](?:\r?\n([\s\S]*))?$/i;

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

export function getAttachmentKind(
  fileName: string,
  mimeType = ''
): 'text' | 'binary' | null {
  const ext = getExtension(fileName);
  if (TEXT_EXTENSIONS.has(ext)) {
    return 'text';
  }
  if (BINARY_EXTENSIONS.has(ext)) {
    return 'binary';
  }

  const normalizedMime = mimeType.toLowerCase();
  if (
    normalizedMime === 'application/pdf' ||
    normalizedMime === 'image/png' ||
    normalizedMime === 'image/jpeg' ||
    normalizedMime === 'image/webp'
  ) {
    return 'binary';
  }
  if (
    normalizedMime === 'text/plain' ||
    normalizedMime === 'text/markdown' ||
    normalizedMime === 'text/csv' ||
    normalizedMime === 'application/json'
  ) {
    return 'text';
  }

  return null;
}

export function resolveMimeType(fileName: string, browserMimeType = ''): string {
  const ext = getExtension(fileName);
  if (EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return browserMimeType.trim() || 'application/octet-stream';
}

export function isImageMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith('image/');
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 o';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} o`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export interface FileLikeMetadata {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
}

export function getFileKey(file: FileLikeMetadata): string {
  return `${file.name}::${file.size}::${file.lastModified ?? 0}`;
}

export function getTotalFilesSize(files: ReadonlyArray<{ size: number }>): number {
  return files.reduce((sum, file) => sum + (Number.isFinite(file.size) ? file.size : 0), 0);
}

/**
 * Valide l'ajout de nouveaux fichiers par rapport aux fichiers déjà sélectionnés :
 * format autorisé, déduplication, max 5 fichiers et taille totale <= 15 Mo.
 */
export function validateAttachmentSelection<T extends FileLikeMetadata>(
  existingFiles: ReadonlyArray<T>,
  incomingFiles: ReadonlyArray<T>
): { accepted: T[]; error: string | null } {
  const accepted: T[] = [...existingFiles];
  const seenKeys = new Set(existingFiles.map(getFileKey));
  let totalSize = getTotalFilesSize(existingFiles);
  let error: string | null = null;

  for (const file of incomingFiles) {
    const key = getFileKey(file);
    if (seenKeys.has(key)) {
      continue;
    }

    if (!getAttachmentKind(file.name, file.type)) {
      error =
        'Format non pris en charge (.pdf, .png, .jpg, .webp, .txt, .md, .csv, .json).';
      continue;
    }

    if (accepted.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      error = `Limite atteinte : maximum ${MAX_ATTACHMENTS_PER_MESSAGE} fichiers par message.`;
      break;
    }

    if (totalSize + file.size > MAX_TOTAL_ATTACHMENT_SIZE_BYTES) {
      error = `Taille totale limitée à ${formatFileSize(MAX_TOTAL_ATTACHMENT_SIZE_BYTES)} par message.`;
      continue;
    }

    seenKeys.add(key);
    accepted.push(file);
    totalSize += file.size;
  }

  return { accepted, error };
}

/**
 * Construit le libellé texte propre sauvegardé dans Supabase (`messages`)
 * pour éviter d'y stocker du base64 :
 * - 1 fichier : `[Fichier joint : devis.pdf]\nTa question`
 * - Plusieurs : `[Fichiers joints : plan.pdf, devis.csv]\nTa question`
 */
export function buildStoredMessageContent(
  prompt: string,
  attachmentNames?: string | ReadonlyArray<string>
): string {
  const cleanPrompt = prompt.trim();
  const names = (
    Array.isArray(attachmentNames)
      ? attachmentNames
      : typeof attachmentNames === 'string'
        ? [attachmentNames]
        : []
  )
    .map((name) => name.trim())
    .filter((name) => name.length > 0);

  if (names.length === 0) {
    return cleanPrompt;
  }

  const label =
    names.length === 1
      ? `[Fichier joint : ${names[0]}]`
      : `[Fichiers joints : ${names.join(', ')}]`;

  return cleanPrompt ? `${label}\n${cleanPrompt}` : label;
}

/**
 * Extrait un ou plusieurs noms de pièces jointes depuis le libellé sauvegardé dans Supabase.
 */
export function parseStoredAttachments(content: string): {
  attachmentNames: string[];
  body: string;
} {
  const match = content.match(ATTACHMENT_PREFIX_REGEX);
  if (!match) {
    return { attachmentNames: [], body: content };
  }

  const attachmentNames = match[1]
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);

  return {
    attachmentNames,
    body: (match[2] ?? '').trim(),
  };
}

export function parseStoredAttachment(content: string): {
  attachmentName?: string;
  body: string;
} {
  const { attachmentNames, body } = parseStoredAttachments(content);
  return {
    attachmentName: attachmentNames[0],
    body,
  };
}

/**
 * Injecte le contenu brut de chaque pièce jointe texte dans le prompt envoyé à Gemini :
 * `--- Fichier : nom.txt ---\n...`
 */
export function buildTextPromptWithAttachments(
  prompt: string,
  attachments: ReadonlyArray<ChatAttachment> = []
): string {
  const cleanPrompt = prompt.trim();
  const textAttachments = attachments.filter(
    (attachment) =>
      attachment.kind === 'text' && attachment.textContent !== undefined
  );

  if (textAttachments.length === 0) {
    if (cleanPrompt) {
      return cleanPrompt;
    }
    return attachments.length > 1
      ? 'Analyse ces fichiers joints.'
      : 'Analyse ce fichier joint.';
  }

  const blocks = textAttachments.map(
    (attachment) => `--- Fichier : ${attachment.name} ---\n${attachment.textContent}`
  );
  const combinedBlocks = blocks.join('\n\n');

  if (cleanPrompt) {
    return `${combinedBlocks}\n\n${cleanPrompt}`;
  }

  return attachments.length > 1
    ? `${combinedBlocks}\n\nAnalyse ces fichiers joints.`
    : `${combinedBlocks}\n\nAnalyse ce fichier joint.`;
}

export function buildTextPromptWithAttachment(
  prompt: string,
  attachment?: ChatAttachment
): string {
  return buildTextPromptWithAttachments(prompt, attachment ? [attachment] : []);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('Impossible de convertir le fichier en base64.'));
        return;
      }
      resolve(result.slice(commaIndex + 1));
    };
    reader.onerror = () => {
      reject(new Error('Erreur lors de la lecture du fichier binaire.'));
    };
    reader.readAsDataURL(file);
  });
}

export async function readChatAttachment(file: File): Promise<ChatAttachment> {
  const kind = getAttachmentKind(file.name, file.type);
  if (!kind) {
    throw new Error(
      'Format non pris en charge (.pdf, .png, .jpg, .webp, .txt, .md, .csv, .json).'
    );
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new Error(
      `Fichier trop volumineux (limite : ${formatFileSize(MAX_ATTACHMENT_SIZE_BYTES)}).`
    );
  }

  const mimeType = resolveMimeType(file.name, file.type);

  if (kind === 'text') {
    const textContent = await file.text();
    return {
      name: file.name,
      mimeType,
      kind: 'text',
      size: file.size,
      textContent,
    };
  }

  const data = await readFileAsBase64(file);
  return {
    name: file.name,
    mimeType,
    kind: 'binary',
    size: file.size,
    inlineData: { mimeType, data },
  };
}
