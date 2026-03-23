import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { solveProblemStream } from '../lib/ai-pipeline';
import type { ImageSource } from '../lib/ai-pipeline';

type ChatInterfaceProps = {
  imageBase64: string | null;
  imageSource: ImageSource | null;
  onResetImage: () => void;
  prompt: string;
  voiceTranscript: string;
  onPromptChange: (value: string) => void;
};

export const ChatInterface = ({
  imageBase64,
  imageSource,
  onResetImage,
  prompt,
  voiceTranscript,
  onPromptChange,
}: ChatInterfaceProps) => {
  const [response, setResponse] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const canSubmit = Boolean(prompt.trim() || imageBase64);

  const handleSubmit = async () => {
    if (!canSubmit) {
      setResponse('Add a prompt, voice transcript, or image before running the study assistant.');
      return;
    }

    setIsProcessing(true);
    setResponse('');

    try {
      const stream = solveProblemStream({
        prompt,
        imageBase64,
        imageSource,
        voiceTranscript,
      });

      for await (const chunk of stream) {
        setResponse((prev) => prev + chunk);
      }
    } catch (error) {
      console.error(error);
      setResponse('An error occurred while processing your local study session.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePromptKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="flex flex-col w-full bg-gray-800 rounded-xl shadow-lg border border-gray-700 overflow-hidden">
      <div className="p-4 bg-gray-900 border-b border-gray-700 flex justify-between items-center">
        <h3 className="font-semibold flex items-center gap-2">
          <Sparkles size={18} className="text-blue-400" /> Study Output
        </h3>
        {imageBase64 ? (
          <button onClick={onResetImage} className="text-sm text-gray-400 hover:text-white">
            Remove Image
          </button>
        ) : null}
      </div>

      <div className="p-4 flex flex-col gap-4">
        {imageBase64 ? (
          <div className="flex items-start gap-4 rounded-lg border border-gray-700 bg-gray-900/80 p-3">
            <img
              src={imageBase64}
              alt="Study input"
              className="h-24 w-24 object-cover rounded-lg border border-gray-700"
            />
            <div className="text-sm text-gray-300">
              <p className="font-medium text-white">Attached visual input</p>
              <p className="mt-1">Source: {imageSource ?? 'image'}</p>
              <p className="mt-1 text-gray-400">
                OCR will read the visible text before generating the answer.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-gray-700 bg-gray-900/60 p-4 text-sm text-gray-400">
            No image attached. You can still ask text-only questions or use voice input.
          </div>
        )}

        {voiceTranscript ? (
          <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm text-indigo-100">
            Latest voice transcript: {voiceTranscript}
          </div>
        ) : null}

        {response ? (
          <div className="bg-gray-700 p-4 rounded-lg text-gray-100 whitespace-pre-wrap">
            {response}
          </div>
        ) : (
          <div className="rounded-lg bg-gray-900/70 border border-gray-700 p-4 text-sm text-gray-400">
            Your answer will stream here after you submit the current text, voice, and image inputs.
          </div>
        )}
      </div>

      <div className="p-4 border-t border-gray-700 bg-gray-900 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-white">Problem text or question</p>
          {prompt ? (
            <button
              onClick={() => onPromptChange('')}
              className="text-xs text-gray-400 hover:text-white transition-colors"
            >
              Clear Text
            </button>
          ) : null}
        </div>

        <textarea
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
          onKeyDown={handlePromptKeyDown}
          rows={5}
          className="w-full resize-none bg-gray-800 border border-gray-600 rounded-lg px-4 py-3 text-white outline-none focus:border-blue-500"
          placeholder="Paste the full problem statement here, or ask a direct question like 'Explain Fibonacci series' or 'Give Java code for this problem'."
          spellCheck={false}
        />

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-gray-400">
            Tip: press Ctrl+Enter to run. Text, voice, and image inputs are combined together.
          </p>
          <button
            onClick={() => void handleSubmit()}
            disabled={isProcessing || !canSubmit}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            <Send size={18} />
            {isProcessing ? 'Processing...' : 'Generate Answer'}
          </button>
        </div>
      </div>
    </div>
  );
};
