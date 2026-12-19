import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { ArrowUp, Loader2, Mic, MicOff } from 'lucide-react';

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface MessageInputProps {
  onSend: (text: string) => Promise<void> | void;
  disabled?: boolean;
  isSending?: boolean;
  placeholder?: string;
}

export function MessageInput({
  onSend,
  disabled = false,
  isSending = false,
  placeholder = 'Écrivez ou dictez votre message…',
}: MessageInputProps) {
  const [value, setValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseTextRef = useRef('');

  const speechSupported = getSpeechRecognitionConstructor() !== null;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignored on teardown
      }
    };
  }, []);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignored
    }
    setIsListening(false);
  };

  const toggleListening = () => {
    setSpeechError(null);

    if (isListening) {
      stopListening();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setSpeechError(
        'La dictée vocale n’est pas prise en charge par ce navigateur.'
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = 'fr-FR';
      recognition.continuous = false;
      recognition.interimResults = true;

      baseTextRef.current = value.trim() ? `${value.trim()} ` : '';

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        setValue(`${baseTextRef.current}${transcript.trimStart()}`);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechError('Accès au microphone refusé.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSpeechError('Erreur de reconnaissance vocale.');
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setSpeechError('Impossible de démarrer le microphone.');
      setIsListening(false);
    }
  };

  const submitCurrent = async () => {
    const trimmed = value.trim();
    if (!trimmed || disabled || isSending) {
      return;
    }
    if (isListening) {
      stopListening();
    }
    setValue('');
    setSpeechError(null);
    await onSend(trimmed);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitCurrent();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitCurrent();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-5xl px-4 sm:px-6"
    >
      {speechError && (
        <p className="mb-1.5 text-xs text-rose-400" role="alert">
          {speechError}
        </p>
      )}

      {isListening && (
        <p className="mb-1.5 text-xs font-medium text-sky-400" role="status">
          Écoute en cours (fr-FR)… Parlez maintenant.
        </p>
      )}

      <div className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-[#111114] p-1.5 transition-colors focus-within:border-zinc-700">
        <button
          type="button"
          onClick={toggleListening}
          disabled={disabled}
          aria-label={isListening ? 'Arrêter la dictée vocale' : 'Dicter un message (fr-FR)'}
          title={speechSupported ? 'Dictée vocale (fr-FR)' : 'Dictée non supportée'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:opacity-40 ${
            isListening
              ? 'bg-rose-500/20 text-rose-400'
              : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
          }`}
        >
          {isListening ? (
            <MicOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Mic className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          aria-label="Message pour Jarvis"
          className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-snug text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={disabled || isSending || value.trim().length === 0}
          aria-label="Envoyer le message"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-zinc-950 transition-colors duration-150 hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:bg-zinc-800 disabled:text-zinc-600"
        >
          {isSending ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
    </form>
  );
}
