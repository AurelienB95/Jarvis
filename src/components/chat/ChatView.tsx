import { useEffect, useRef, useState } from 'react';
import { Loader2, Settings } from 'lucide-react';
import type { Memory, MemoryCategory, Message } from '../../types';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';

interface ChatViewProps {
  messages: Message[];
  isConfigured: boolean;
  isLoadingHistory: boolean;
  isSending: boolean;
  error: string | null;
  lastUsedMemories: Memory[];
  lastModelUsed?: string | null;
  lastFallbackUsed: boolean;
  onSendMessage: (prompt: string) => Promise<Message | null>;
  onMemorizeMessage: (content: string, category: MemoryCategory) => Promise<Memory[]>;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  'Résume mes préférences enregistrées',
  'Aide-moi à structurer ma journée',
  'Rappelle-moi mes projets en cours',
];

export function ChatView({
  messages,
  isConfigured,
  isLoadingHistory,
  isSending,
  error,
  lastUsedMemories,
  lastModelUsed,
  lastFallbackUsed,
  onSendMessage,
  onMemorizeMessage,
  onOpenSettings,
}: ChatViewProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [memoryMap, setMemoryMap] = useState<Record<string, Memory[]>>({});

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    const lastAssistant = [...messages]
      .reverse()
      .find((item) => item.role === 'assistant');

    if (lastAssistant && lastUsedMemories.length > 0 && !memoryMap[lastAssistant.id]) {
      setMemoryMap((prev) => ({
        ...prev,
        [lastAssistant.id]: lastUsedMemories,
      }));
    }
  }, [messages, lastUsedMemories, memoryMap]);

  const handleSend = async (prompt: string) => {
    await onSendMessage(prompt);
  };

  const handleMemorize = async (content: string, category: MemoryCategory) => {
    await onMemorizeMessage(content, category);
  };

  if (!isConfigured) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-md flex-col items-center justify-center px-6 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
          Connectez Jarvis
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          Renseignez votre projet Supabase et votre clé Gemini dans les réglages pour démarrer les échanges et la mémoire sémantique.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>Ouvrir les réglages</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-44 pt-5 sm:px-6">
        {isLoadingHistory ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Chargement de l’historique…</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
              Comment puis-je vous aider ?
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-400">
              Vos questions interrogent automatiquement votre mémoire vectorielle Supabase avant de répondre.
            </p>
            <div className="mt-7 flex w-full max-w-lg flex-col gap-2">
              {STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void handleSend(starter)}
                  className="min-h-[44px] rounded-xl border border-zinc-800 bg-[#111114] px-4 py-3 text-left text-sm text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                referencedMemories={memoryMap[message.id]}
                onMemorize={
                  message.role === 'assistant' ? handleMemorize : undefined
                }
              />
            ))}

            {isSending && (
              <div className="flex items-center gap-2.5 px-1 py-2 text-xs text-zinc-400" role="status">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" aria-hidden="true" />
                <span>Recherche mémoire et rédaction…</span>
              </div>
            )}
          </div>
        )}

        {lastFallbackUsed && !isSending && (
          <p className="mt-3 text-xs text-amber-400/90" role="status">
            Quota principal temporairement atteint : réponse générée via le modèle de secours{' '}
            {lastModelUsed ?? 'gemini-2.5-flash'}.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-300"
          >
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="fixed inset-x-0 bottom-16 z-30 bg-gradient-to-t from-[#09090b] via-[#09090b]/95 to-transparent pb-3 pt-4 pb-safe">
        <MessageInput
          onSend={handleSend}
          isSending={isSending}
          disabled={!isConfigured}
        />
      </div>
    </div>
  );
}
