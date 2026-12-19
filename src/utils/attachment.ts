import type { ChatAttachment } from '../types';

export const ATTACHMENT_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json';

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo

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

const ATTACHMENT_PREFIX_REGEX = /^\[Fichier joint\s*:\s*([^\]]+)\](?:\r?\n([\s\S]*))?$/;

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

/**
 * Construit le libellé texte propre sauvegardé dans Supabase (`messages`)
 * pour éviter d'y stocker du base64 :
 * `[Fichier joint : devis.pdf]\nTa question`
 */
export function buildStoredMessageContent(
  prompt: string,
  attachmentName?: string
): string {
  const cleanPrompt = prompt.trim();
  const cleanName = attachmentName?.trim();
  if (!cleanName) {
    return cleanPrompt;
  }
  return cleanPrompt
    ? `[Fichier joint : ${cleanName}]\n${cleanPrompt}`
    : `[Fichier joint : ${cleanName}]`;
}

/**
 * Extrait le nom d'une pièce jointe depuis le libellé sauvegardé dans Supabase.
 */
export function parseStoredAttachment(content: string): {
  attachmentName?: string;
  body: string;
} {
  const match = content.match(ATTACHMENT_PREFIX_REGEX);
  if (!match) {
    return { body: content };
  }
  return {
    attachmentName: match[1].trim(),
    body: (match[2] ?? '').trim(),
  };
}

/**
 * Injecte le contenu brut d'une pièce jointe texte dans le prompt envoyé à Gemini.
 */
export function buildTextPromptWithAttachment(
  prompt: string,
  attachment?: ChatAttachment
): string {
  const cleanPrompt = prompt.trim();
  if (!attachment || attachment.kind !== 'text' || attachment.textContent === undefined) {
    return cleanPrompt;
  }

  const header = `[Contenu du fichier joint : ${attachment.name}]`;
  const block = `${header}\n\`\`\`\n${attachment.textContent}\n\`\`\``;
  return cleanPrompt ? `${block}\n\n${cleanPrompt}` : `${block}\n\nAnalyse ce fichier.`;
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
    throw new Error('Fichier trop volumineux (limite : 10 Mo).');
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
