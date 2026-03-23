import { useEffect, useState } from 'react';
import { BrainCircuit, Loader2 } from 'lucide-react';
import { CameraView } from './components/CameraView';
import { ChatInterface } from './components/ChatInterface';
import { VoiceTutor } from './components/VoiceTutor';
import { initAIEngine } from './lib/ai-pipeline';
import type { ImageSource } from './lib/ai-pipeline';

export default function App() {
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [imageSource, setImageSource] = useState<ImageSource | null>(null);
  const [prompt, setPrompt] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');

  useEffect(() => {
    const bootAIService = async () => {
      setEngineError(null);

      try {
        await initAIEngine((progress) => setLoadProgress(Math.round(progress)));
        setIsModelLoaded(true);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown initialization error';
        setIsModelLoaded(false);
        setEngineError(message);
      }
    };

    void bootAIService();
  }, []);

  const handleImageCapture = (base64: string, source: ImageSource) => {
    setCapturedImage(base64);
    setImageSource(source);
  };

  const handleImageReset = () => {
    setCapturedImage(null);
    setImageSource(null);
  };

  const handleVoiceTranscript = (transcript: string) => {
    const cleanedTranscript = transcript.trim();

    if (!cleanedTranscript) {
      return;
    }

    setVoiceTranscript(cleanedTranscript);
    setPrompt((currentPrompt) => {
      const trimmedCurrentPrompt = currentPrompt.trim();

      if (!trimmedCurrentPrompt) {
        return cleanedTranscript;
      }

      if (trimmedCurrentPrompt.includes(cleanedTranscript)) {
        return currentPrompt;
      }

      return `${trimmedCurrentPrompt}\n${cleanedTranscript}`;
    });
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col font-sans">
      <header className="w-full p-4 bg-gray-800 border-b border-gray-700 flex items-center justify-between sticky top-0 z-10 shadow-md">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-500/10 rounded-lg">
            <BrainCircuit className="text-blue-500" size={26} />
          </div>
          <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400 tracking-tight">
            OmniStudy
          </h1>
        </div>

        <div className="flex items-center text-sm font-medium">
          {isModelLoaded ? (
            <span className="flex items-center gap-2 text-green-400 bg-green-400/10 px-3 py-1.5 rounded-full border border-green-500/20 shadow-sm">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
              </span>
              AI Tutor Ready
            </span>
          ) : (
            <span className="flex items-center gap-2 text-yellow-400 bg-yellow-400/10 px-3 py-1.5 rounded-full border border-yellow-500/20 shadow-sm">
              <Loader2 className="animate-spin" size={16} />
              Connecting AI Service ({loadProgress}%)
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 md:p-6 flex flex-col items-center justify-center">
        {!isModelLoaded ? (
          <div className="flex flex-col items-center justify-center w-full max-w-md bg-gray-800 p-8 rounded-2xl border border-gray-700 shadow-xl text-center transform transition-all">
            <div className="p-4 bg-blue-500/10 rounded-full mb-6">
              <BrainCircuit size={48} className="text-blue-500 animate-pulse" />
            </div>
            <h2 className="text-xl font-bold mb-2 text-white">Starting OmniStudy AI</h2>
            <p className="text-gray-400 mb-8 text-sm leading-relaxed">
              Connecting the frontend to the answer and transcription service so text, camera, uploads, and voice can work together.
              <span className="block mt-2 text-blue-400 font-medium">Make sure the server is running and `OPENAI_API_KEY` is set.</span>
            </p>

            <div className="w-full bg-gray-900 rounded-full h-3 mb-3 overflow-hidden border border-gray-700 shadow-inner">
              <div
                className="bg-gradient-to-r from-blue-500 to-indigo-500 h-3 rounded-full transition-all duration-300 ease-out relative"
                style={{ width: `${loadProgress}%` }}
              >
                <div className="absolute top-0 left-0 w-full h-full bg-white/20 animate-[pulse_1s_ease-in-out_infinite]"></div>
              </div>
            </div>
            <p className="text-sm text-gray-300 font-mono font-medium">{loadProgress}% Ready</p>
            {engineError ? (
              <p className="mt-4 text-sm text-red-300">
                Failed to initialize the AI service: {engineError}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="w-full flex flex-col gap-6 transition-all duration-500 ease-in-out">
            <div className="text-center mb-2">
              <h2 className="text-3xl md:text-4xl font-extrabold mb-4 text-white tracking-tight">
                Learn from text, voice, camera, or uploads.
              </h2>
              <p className="text-gray-400 max-w-2xl mx-auto text-base md:text-lg">
                Type a question, speak it with the mic button, or attach an image from your camera or gallery.
                OmniStudy combines those inputs into one AI request so programming and tech questions can be answered precisely.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr] items-start">
              <CameraView
                imageBase64={capturedImage}
                onCapture={handleImageCapture}
                onClear={handleImageReset}
              />
              <ChatInterface
                imageBase64={capturedImage}
                imageSource={imageSource}
                onResetImage={handleImageReset}
                prompt={prompt}
                voiceTranscript={voiceTranscript}
                onPromptChange={setPrompt}
              />
            </div>
          </div>
        )}
      </main>

      {isModelLoaded ? <VoiceTutor onTranscript={handleVoiceTranscript} /> : null}
    </div>
  );
}
