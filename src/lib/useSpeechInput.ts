import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal typings for the browser Web Speech API (Chrome, Edge, Safari).
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speech-to-text for the interview composer. Appends what the user says to
 * the current draft. Hidden entirely where the browser has no support.
 */
export function useSpeechInput(
  currentText: string,
  onTextChange: (text: string) => void,
) {
  const [isSupported] = useState(() => getRecognitionCtor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef('');
  const finalTextRef = useRef('');
  const onTextChangeRef = useRef(onTextChange);
  const ignoreResultsRef = useRef(false);

  useEffect(() => {
    onTextChangeRef.current = onTextChange;
  }, [onTextChange]);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  // Used when the answer is sent: drop anything still being transcribed.
  const cancel = useCallback(() => {
    ignoreResultsRef.current = true;
    recognitionRef.current?.abort();
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recognitionRef.current) return;

    setError(null);
    ignoreResultsRef.current = false;
    const recognition = new Ctor();
    recognition.lang =
      (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;

    const trimmed = currentText.replace(/\s+$/, '');
    baseTextRef.current = trimmed ? `${trimmed} ` : '';
    finalTextRef.current = '';

    recognition.onresult = (event) => {
      if (ignoreResultsRef.current) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalTextRef.current += transcript;
        } else {
          interim += transcript;
        }
      }
      onTextChangeRef.current(
        `${baseTextRef.current}${finalTextRef.current}${interim}`.replace(
          /\s{2,}/g,
          ' ',
        ),
      );
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone access is blocked. Allow it in your browser to speak.');
      } else if (event.error === 'no-speech') {
        setError('Didn’t catch that. Tap the mic and try again.');
      } else if (event.error !== 'aborted') {
        setError('Voice input stopped. You can keep typing.');
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError('Voice input isn’t available right now. You can keep typing.');
    }
  }, [currentText]);

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    },
    [],
  );

  return { isSupported, isListening, error, start, stop, cancel };
}
