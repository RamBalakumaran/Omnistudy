import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

type SpeechRecognitionAlternativeLike = {
  transcript: string;
};

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: SpeechRecognitionResultLike[];
};

type SpeechRecognitionErrorEventLike = {
  error: string;
};

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

type VoiceTutorProps = {
  onTranscript: (transcript: string) => void;
};

export const VoiceTutor = ({ onTranscript }: VoiceTutorProps) => {
  const [isListening, setIsListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Tap to dictate');
  const [transcriptPreview, setTranscriptPreview] = useState('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  const speechRecognitionConstructor =
    speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
  const showPanel = isListening || Boolean(transcriptPreview) || statusMessage !== 'Tap to dictate';

  useEffect(() => {
    if (isListening || statusMessage === 'Tap to dictate') {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setStatusMessage('Tap to dictate');
      setTranscriptPreview('');
    }, 2500);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isListening, statusMessage]);

  const toggleTutor = () => {
    if (!speechRecognitionConstructor) {
      setStatusMessage('Speech recognition is not supported in this browser.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = new speechRecognitionConstructor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let combinedTranscript = '';

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        combinedTranscript += event.results[index][0].transcript;
      }

      const cleanedTranscript = combinedTranscript.trim();
      setTranscriptPreview(cleanedTranscript);

      const latestResult = event.results[event.results.length - 1];

      if (latestResult?.isFinal && cleanedTranscript) {
        onTranscript(cleanedTranscript);
        setStatusMessage('Voice note added to the prompt.');
      } else {
        setStatusMessage('Listening locally...');
      }
    };

    recognition.onerror = (event) => {
      setStatusMessage(`Voice input error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setTranscriptPreview('');
    setStatusMessage('Listening locally...');
    setIsListening(true);
    recognition.start();
  };

  return (
    <div className="fixed bottom-6 right-6">
      {showPanel ? (
        <div className="pointer-events-none absolute bottom-20 right-0 w-64 bg-gray-800/95 text-sm px-3 py-3 rounded-lg border border-gray-600 shadow-lg">
          <p className="text-gray-100 font-medium">{statusMessage}</p>
          <p className="mt-1 text-gray-400">
            {transcriptPreview || 'Speak a question and it will be inserted into the prompt box.'}
          </p>
        </div>
      ) : null}
      <button
        onClick={toggleTutor}
        className={`relative z-10 p-4 rounded-full shadow-lg flex items-center justify-center transition-all transform hover:scale-105 ${isListening ? 'bg-red-500 animate-pulse' : 'bg-indigo-600'}`}
      >
        {isListening ? <MicOff size={24} className="text-white" /> : <Mic size={24} className="text-white" />}
      </button>
    </div>
  );
};
