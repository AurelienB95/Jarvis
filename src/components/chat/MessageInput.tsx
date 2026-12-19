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
  getFileKey,
  getTotalFilesSize,
  isImageMimeType,
  MAX_ATTACHMENTS_PER_MESSAGE,
  readChatAttachment,
  resolveMimeType,
  validateAttachmentSelection,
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
  onSend: (text: string, attachments?: ChatAttachment[]) => Promise<void> | void;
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
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isReadingFiles, setIsReadingFiles] = useState(false);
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

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (incoming.length === 0) {
      return;
    }

    const { accepted, error } = validateAttachmentSelection(
      selectedFiles,
      incoming
    );
    setSelectedFiles(accepted);
    setFileError(error);
  };

  const removeFile = (targetKey: string) => {
    setSelectedFiles((prev) => prev.filter((file) => getFileKey(file) !== targetKey));
    setFileError(null);
  };

  const submitCurrent = async () => {
    const trimmed = value.trim();
    if (
      (!trimmed && selectedFiles.length === 0) ||
      disabled ||
      isSending ||
      isReadingFiles
    ) {
      return;
    }
    if (isListening) {
      stopListening();
    }

    const filesToSend = selectedFiles;
    setFileError(null);
    setSpeechError(null);

    let parsedAttachments: ChatAttachment[] = [];
    if (filesToSend.length > 0) {
      setIsReadingFiles(true);
      try {
        parsedAttachments = await Promise.all(
          filesToSend.map((file) => readChatAttachment(file))
        );
      } catch (err) {
        setFileError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger les pièces jointes.'
        );
        setIsReadingFiles(false);
        return;
      } finally {
        setIsReadingFiles(false);
      }
    }

    setValue('');
    setSelectedFiles([]);
    await onSend(trimmed, parsedAttachments);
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

      {selectedFiles.length > 0 && (
        <div className="mb-2 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {selectedFiles.map((file) => {
              const key = getFileKey(file);
              const mimeType = resolveMimeType(file.name, file.type);
              return (
                <div
                  key={key}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#111114] pl-2.5 pr-1 py-1 text-xs text-zinc-200"
                >
                  {isImageMimeType(mimeType) ? (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                  )}
                  <span className="max-w-[140px] truncate font-medium sm:max-w-[180px]">
                    {file.name}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatFileSize(file.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(key)}
                    aria-label={`Retirer le fichier ${file.name}`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <p className="px-1 font-mono text-[11px] text-zinc-500 tabular-nums">
            {selectedFiles.length} / {MAX_ATTACHMENTS_PER_MESSAGE} fichiers ·{' '}
            {formatFileSize(getTotalFilesSize(selectedFiles))}
          </p>
        </div>
      )}

      <div className="flex items-end gap-1 rounded-2xl border border-zinc-800 bg-[#111114] p-1.5 transition-colors focus-within:border-zinc-700 sm:gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Joindre un ou plusieurs fichiers pour analyse"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={
            disabled ||
            isReadingFiles ||
            selectedFiles.length >= MAX_ATTACHMENTS_PER_MESSAGE
          }
          aria-label="Joindre des fichiers (.pdf, image, .txt, .md, .csv, .json)"
          title={
            selectedFiles.length >= MAX_ATTACHMENTS_PER_MESSAGE
              ? `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} fichiers atteint`
              : 'Joindre des fichiers'
          }
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors duration-150 hover:bg-zinc-800/80 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:opacity-40 sm:h-11 sm:w-11"
        >
          {isReadingFiles ? (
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
            isReadingFiles ||
            (value.trim().length === 0 && selectedFiles.length === 0)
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
