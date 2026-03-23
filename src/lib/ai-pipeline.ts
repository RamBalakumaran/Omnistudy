import { solveProblemLocally, warmLocalFallback } from './local-study-fallback';

export type ImageSource = 'camera' | 'upload';

export type SolveProblemRequest = {
  prompt?: string;
  imageBase64?: string | null;
  imageSource?: ImageSource | null;
  voiceTranscript?: string | null;
};

type AnswerResponse = {
  answer: string;
};

type HealthResponse = {
  message?: string;
  ready?: boolean;
};

type TranscriptionResponse = {
  transcript: string;
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });

const clampProgress = (value: number) => Math.min(100, Math.max(0, value));

const normalizeWhitespace = (value: string) =>
  value.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

const readBlobAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Unable to read the selected file.'));
    reader.readAsDataURL(blob);
  });

const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to prepare the image for analysis.'));
    image.src = source;
  });

const optimizeImageForAnswering = async (imageBase64: string) => {
  try {
    const image = await loadImage(imageBase64);
    const maxDimension = 1600;
    const largestSide = Math.max(image.width, image.height, 1);

    if (largestSide <= maxDimension) {
      return imageBase64;
    }

    const scale = maxDimension / largestSide;
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    if (!context) {
      return imageBase64;
    }

    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0, width, height);

    return canvas.toDataURL('image/jpeg', 0.88);
  } catch {
    return imageBase64;
  }
};

const parseErrorMessage = async (response: Response) => {
  try {
    const data = (await response.json()) as {
      error?: string;
      message?: string;
    };

    return data.error ?? data.message ?? `Request failed with status ${response.status}.`;
  } catch {
    return `Request failed with status ${response.status}.`;
  }
};

const shouldUseLocalFallback = (error: unknown) => {
  if (!(error instanceof Error)) {
    return false;
  }

  return /ai service is not ready|billing|credits|failed to fetch|insufficient|network|quota|timeout/i.test(error.message);
};

const postJSON = async <TResponse>(url: string, body: object) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return response.json() as Promise<TResponse>;
};

const requestAnswer = async (request: SolveProblemRequest) => {
  const prompt = normalizeWhitespace(request.prompt ?? '');
  const voiceTranscript = normalizeWhitespace(request.voiceTranscript ?? '');
  const imageBase64 = request.imageBase64
    ? await optimizeImageForAnswering(request.imageBase64)
    : null;

  try {
    const result = await postJSON<AnswerResponse>('/api/answer', {
      prompt,
      imageBase64,
      imageSource: request.imageSource ?? null,
      voiceTranscript,
    });

    return normalizeWhitespace(result.answer);
  } catch (error) {
    if (!shouldUseLocalFallback(error)) {
      throw error;
    }

    const localAnswer = await solveProblemLocally({
      prompt,
      imageBase64,
      imageSource: request.imageSource ?? null,
      voiceTranscript,
    });

    return localAnswer;
  }
};

export const transcribeVoiceNote = async (audioBlob: Blob) => {
  const audioBase64 = await readBlobAsDataUrl(audioBlob);
  const response = await postJSON<TranscriptionResponse>('/api/transcribe', {
    audioBase64,
    mimeType: audioBlob.type || 'audio/webm',
  });

  return normalizeWhitespace(response.transcript);
};

export const initAIEngine = async (onProgress: (pct: number) => void) => {
  const progressSteps = [12, 24, 38, 56, 74, 90, 100];
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < progressSteps.length; attempt += 1) {
    onProgress(clampProgress(progressSteps[attempt]));

    try {
      const response = await fetch('/api/health', {
        cache: 'no-store',
      });
      const data = (await response.json().catch(() => ({}))) as HealthResponse;

      if (!response.ok || !data.ready) {
        throw new Error(data.message ?? 'The AI service is not ready yet.');
      }

      onProgress(100);
      return;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Unable to reach the AI service.');

      if (attempt < progressSteps.length - 1) {
        await sleep(350);
      }
    }
  }

  await warmLocalFallback((pct) => {
    onProgress(clampProgress(Math.max(25, pct)));
  }).catch(() => undefined);
  onProgress(100);

  if (lastError) {
    console.warn('AI service is unavailable. Falling back to local mode.', lastError);
  }
};

export const solveProblemStream = async function* (request: SolveProblemRequest) {
  const answer = await requestAnswer(request);
  const chunks = answer.match(/\S+\s*/g) ?? [answer];

  for (const chunk of chunks) {
    yield chunk;
    await sleep(16);
  }
};
