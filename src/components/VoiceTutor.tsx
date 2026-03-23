import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff } from 'lucide-react';
import { transcribeVoiceNote } from '../lib/ai-pipeline';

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
  disabled?: boolean;
  onTranscript: (transcript: string) => void;
};

const chooseRecorderMimeType = () => {
  if (typeof MediaRecorder === 'undefined') {
    return '';
  }

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];

  return candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) ?? '';
};

export const VoiceTutor = ({ disabled = false, onTranscript }: VoiceTutorProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Tap to speak');
  const [transcriptPreview, setTranscriptPreview] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  const speechRecognitionConstructor =
    speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;

  const stopMicrophone = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      const recorder = mediaRecorderRef.current;

      if (recorder && recorder.state !== 'inactive') {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      }

      recognitionRef.current?.stop();
      stopMicrophone();
    };
  }, []);

  useEffect(() => {
    if (isRecording || isTranscribing || statusMessage === 'Tap to speak') {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setStatusMessage('Tap to speak');

      if (!isTranscribing) {
        setTranscriptPreview('');
      }
    }, 3000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isRecording, isTranscribing, statusMessage]);

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
      setStatusMessage('Uploading your voice note...');
      return;
    }

    recognitionRef.current?.stop();
    setStatusMessage('Stopping voice input...');
  };

  const applyTranscript = (transcript: string, successMessage: string) => {
    if (!transcript.trim()) {
      setStatusMessage('No speech was captured. Please try again.');
      setTranscriptPreview('');
      return;
    }

    setTranscriptPreview(transcript);
    setStatusMessage(successMessage);
    onTranscript(transcript);
  };

  const startBrowserSpeechRecognition = () => {
    if (!speechRecognitionConstructor) {
      setStatusMessage('Voice input is not supported in this browser.');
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
        applyTranscript(cleanedTranscript, 'Voice note added with browser speech recognition.');
      } else {
        setStatusMessage('Listening with browser speech recognition...');
      }
    };

    recognition.onerror = (event) => {
      setStatusMessage(`Voice input error: ${event.error}`);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    setTranscriptPreview('');
    setStatusMessage('Listening with browser speech recognition...');
    setIsRecording(true);
    recognition.start();
  };

  const startRecording = async () => {
    if (disabled) {
      return;
    }

    if (speechRecognitionConstructor) {
      startBrowserSpeechRecognition();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startBrowserSpeechRecognition();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      const mimeType = chooseRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      audioChunksRef.current = [];
      setTranscriptPreview('');

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        setIsRecording(false);
        stopMicrophone();

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || mimeType || 'audio/webm',
        });

        audioChunksRef.current = [];

        if (audioBlob.size === 0) {
          setStatusMessage('No audio was captured. Try speaking a little longer.');
          return;
        }

        setIsTranscribing(true);
        setStatusMessage('Transcribing your voice note...');

        try {
          const transcript = await transcribeVoiceNote(audioBlob);

          applyTranscript(transcript, 'Voice note added to the prompt.');
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unable to transcribe the voice note.';
          if (/billing|credits|failed to fetch|insufficient|network|quota/i.test(message) && speechRecognitionConstructor) {
            setStatusMessage('Server transcription is unavailable. Falling back to browser speech recognition...');
            startBrowserSpeechRecognition();
          } else {
            setTranscriptPreview('');
            setStatusMessage(message);
          }
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.onerror = () => {
        setIsRecording(false);
        stopMicrophone();
        setStatusMessage('Voice recording failed. Please try again.');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setStatusMessage('Recording... Tap again to stop.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to access the microphone.';
      stopMicrophone();
      if (speechRecognitionConstructor) {
        setStatusMessage('Microphone recording failed. Falling back to browser speech recognition...');
        startBrowserSpeechRecognition();
      } else {
        setStatusMessage(message);
        setIsRecording(false);
      }
    }
  };

  const toggleTutor = () => {
    if (disabled || isTranscribing) {
      return;
    }

    if (isRecording) {
      stopRecording();
      return;
    }

    void startRecording();
  };

  const showPanel =
    isRecording ||
    isTranscribing ||
    Boolean(transcriptPreview) ||
    statusMessage !== 'Tap to speak';

  return (
    <div className="fixed bottom-6 right-6">
      {showPanel ? (
        <div className="pointer-events-none absolute bottom-20 right-0 w-72 bg-gray-800/95 text-sm px-3 py-3 rounded-lg border border-gray-600 shadow-lg">
          <p className="text-gray-100 font-medium">{statusMessage}</p>
          <p className="mt-1 text-gray-400">
            {transcriptPreview || 'Speak your question and it will be added to the prompt.'}
          </p>
        </div>
      ) : null}

      <button
        onClick={toggleTutor}
        disabled={disabled || isTranscribing}
        className={`relative z-10 p-4 rounded-full shadow-lg flex items-center justify-center transition-all transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-60 ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-indigo-600'}`}
      >
        {isTranscribing ? (
          <Loader2 size={24} className="text-white animate-spin" />
        ) : isRecording ? (
          <MicOff size={24} className="text-white" />
        ) : (
          <Mic size={24} className="text-white" />
        )}
      </button>
    </div>
  );
};
