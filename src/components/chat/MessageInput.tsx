import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  X,
} from 'lucide-react';
import type { ChatAttachment } from '../../types';
import {
  ATTACHMENT_ACCEPT,
  formatFileSize,
  isImageMimeType,
  readChatAttachment,
} from '../../utils/attachment';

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
  onSend: (text: string, attachment?: ChatAttachment) => Promise<void> | void;
  disabled?: boolean;
  isSending?: boolean;
  placeholder?: string;
}

export function MessageInput({
  onSend,
  disabled = false,
  isSending = false,
  placeholder = 'Votre message…',
}: MessageInputProps) {
  const [value, setValue] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setFileError(null);
    setIsReadingFile(true);
    try {
      const parsed = await readChatAttachment(file);
      setAttachment(parsed);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger la pièce jointe.'
      );
      setAttachment(null);
    } finally {
      setIsReadingFile(false);
    }
  };

  const removeAttachment = () => {
    setAttachment(null);
    setFileError(null);
  };

  const submitCurrent = async () => {
    const trimmed = value.trim();
    if ((!trimmed && !attachment) || disabled || isSending || isReadingFile) {
      return;
    }
    if (isListening) {
      stopListening();
    }
    const currentAttachment = attachment ?? undefined;
    setValue('');
    setAttachment(null);
    setSpeechError(null);
    setFileError(null);
    await onSend(trimmed, currentAttachment);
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

      {fileError && (
        <p className="mb-1.5 text-xs text-rose-400" role="alert">
          {fileError}
        </p>
      )}

      {isListening && (
        <p className="mb-1.5 text-xs font-medium text-sky-400" role="status">
          Écoute en cours (fr-FR)… Parlez maintenant.
        </p>
      )}

      {attachment && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#111114] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-200">
            {isImageMimeType(attachment.mimeType) ? (
              <ImageIcon className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            ) : (
              <FileText className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            )}
            <span className="truncate font-medium">{attachment.name}</span>
            <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
              {formatFileSize(attachment.size)}
            </span>
          </div>
          <button
            type="button"
            onClick={removeAttachment}
            aria-label={`Retirer le fichier ${attachment.name}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-1 rounded-2xl border border-zinc-800 bg-[#111114] p-1.5 transition-colors focus-within:border-zinc-700 sm:gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label="Joindre un fichier pour analyse"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isReadingFile}
          aria-label="Joindre un fichier (.pdf, image, .txt, .md, .csv, .json)"
          title="Joindre un fichier"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors duration-150 hover:bg-zinc-800/80 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:opacity-40 sm:h-11 sm:w-11"
        >
          {isReadingFile ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Paperclip className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={toggleListening}
          disabled={disabled}
          aria-label={isListening ? 'Arrêter la dictée vocale' : 'Dicter un message (fr-FR)'}
          title={speechSupported ? 'Dictée vocale (fr-FR)' : 'Dictée non supportée'}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:opacity-40 sm:h-11 sm:w-11 ${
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
          className="max-h-36 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-2 text-[15px] leading-6 text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-50 sm:min-h-[44px] sm:py-2.5"
        />

        <button
          type="submit"
          disabled={
            disabled ||
            isSending ||
            isReadingFile ||
            (value.trim().length === 0 && !attachment)
          }
          aria-label="Envoyer le message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-zinc-950 transition-colors duration-150 hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:bg-zinc-800 disabled:text-zinc-600 sm:h-11 sm:w-11"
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
