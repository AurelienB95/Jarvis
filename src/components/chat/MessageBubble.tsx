import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Loader2,
  Paperclip,
  Square,
  Volume2,
} from 'lucide-react';
import type { Memory, MemoryCategory, Message } from '../../types';
import { parseStoredAttachments } from '../../utils/attachment';
import { formatTime, formatTokens } from '../../utils/format';
import { MemoryBadge } from './MemoryBadge';

interface MessageBubbleProps {
  message: Message;
  referencedMemories?: Memory[];
  onMemorize?: (content: string, category: MemoryCategory) => Promise<void>;
}

export function MessageBubble({
  message,
  referencedMemories,
  onMemorize,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMemorizing, setIsMemorizing] = useState(false);
  const [isMemorized, setIsMemorized] = useState(false);
  const [memorizeError, setMemorizeError] = useState<string | null>(null);

  const canSpeak =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (isSpeaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeaking]);

  const handleToggleSpeech = () => {
    if (!canSpeak) {
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message.content);
    utterance.lang = 'fr-FR';
    utterance.rate = 1.02;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleMemorize = async () => {
    if (!onMemorize || isMemorizing || isMemorized) {
      return;
    }
    setIsMemorizing(true);
    setMemorizeError(null);
    try {
      await onMemorize(message.content, 'note');
      setIsMemorized(true);
    } catch (err) {
      setMemorizeError(
        err instanceof Error ? err.message : 'Erreur de mémorisation.'
      );
    } finally {
      setIsMemorizing(false);
    }
  };

  if (isUser) {
    const parsed = parseStoredAttachments(message.content);
    const attachmentNames =
      message.attachmentNames && message.attachmentNames.length > 0
        ? message.attachmentNames
        : message.attachmentName
          ? [message.attachmentName]
          : parsed.attachmentNames;
    const displayText =
      parsed.attachmentNames.length > 0 ? parsed.body : message.content;

    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[72%]">
          <div className="rounded-2xl rounded-br-sm bg-zinc-800/90 px-4 py-3 text-[15px] leading-relaxed text-zinc-100 whitespace-pre-wrap break-words">
            {attachmentNames.length > 0 && (
              <div className="mb-1.5 flex flex-wrap gap-1.5">
                {attachmentNames.map((name, index) => (
                  <div
                    key={`${name}-${index}`}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-zinc-900/70 px-2.5 py-1 text-xs font-medium text-sky-300"
                  >
                    <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{name}</span>
                  </div>
                ))}
              </div>
            )}
            {displayText && <p>{displayText}</p>}
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-2 px-1 text-xs text-zinc-500">
            <span className="tabular-nums">{formatTime(message.createdAt)}</span>
            {message.status === 'pending' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Envoi…</span>
              </>
            )}
            {message.status === 'error' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-rose-400">Échec</span>
              </>
            )}
          </div>
          {message.error && (
            <p className="mt-1 px-1 text-right text-xs text-rose-400">
              {message.error}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <article className="flex justify-start">
      <div className="w-full max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-bl-sm border border-zinc-800/80 bg-[#111114] px-4 py-3.5">
        <div className="text-[15px] leading-relaxed text-zinc-100 whitespace-pre-wrap break-words">
          {message.content}
        </div>

        {(message.memoryChecked || (referencedMemories && referencedMemories.length > 0)) && (
          <MemoryBadge
            memories={referencedMemories ?? []}
            checked={message.memoryChecked}
          />
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/60 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
            <span className="tabular-nums">{formatTime(message.createdAt)}</span>
            {message.model && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{message.model}</span>
              </>
            )}
            {typeof message.tokensUsed === 'number' && message.tokensUsed > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {formatTokens(message.tokensUsed)} tok
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            {canSpeak && (
              <button
                type="button"
                onClick={handleToggleSpeech}
                aria-label={
                  isSpeaking
                    ? 'Arrêter la lecture audio'
                    : 'Lire la réponse à voix haute'
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 whitespace-nowrap ${
                  isSpeaking
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                }`}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Arrêter</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Écouter</span>
                  </>
                )}
              </button>
            )}

            {onMemorize && (
              <button
                type="button"
                onClick={() => void handleMemorize()}
                disabled={isMemorizing || isMemorized}
                aria-label={
                  isMemorized
                    ? 'Réponse déjà mémorisée'
                    : 'Mémoriser cette réponse'
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 whitespace-nowrap disabled:cursor-default ${
                  isMemorized
                    ? 'text-emerald-400'
                    : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                }`}
              >
                {isMemorizing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Sauvegarde…</span>
                  </>
                ) : isMemorized ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mémorisé</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mémoriser</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {memorizeError && (
          <p className="mt-2 text-xs text-rose-400">{memorizeError}</p>
        )}
      </div>
    </article>
  );
}
