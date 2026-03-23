import 'dotenv/config';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import OpenAI, { toFile } from 'openai';

const app = express();
const port = Number.parseInt(process.env.PORT ?? '8787', 10);
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, 'dist');
const responseModel = process.env.OPENAI_RESPONSE_MODEL?.trim() || 'gpt-5.4';
const transcriptionModel = process.env.OPENAI_TRANSCRIPTION_MODEL?.trim() || 'gpt-4o-transcribe';

const systemPrompt = [
  'You are OmniStudy, a precise programming and technology study assistant.',
  'Combine the typed text, transcribed voice, and attached image into one answer.',
  'Answer exactly what the user asked. Do not ignore visible code, error messages, diagrams, or screenshots.',
  'For programming questions, give the direct answer first and include complete working code when the user is asking to solve or fix code.',
  'For debugging questions, identify the root cause, explain the fix clearly, and provide corrected code or commands.',
  'For technology questions, give accurate, practical guidance and avoid filler.',
  'If the user asks for current, latest, or version-specific information and web search is available, use it.',
  'If an image or transcript is unclear, say what is unreadable instead of guessing.',
  'Keep the answer concise, but complete enough to be directly useful.',
].join(' ');

let openAIClient = null;

app.use(express.json({ limit: '50mb' }));

const normalizeText = (value) => (typeof value === 'string' ? value.trim() : '');

const hasOpenAIKey = () => Boolean(process.env.OPENAI_API_KEY?.trim());

const getOpenAIClient = () => {
  if (!hasOpenAIKey()) {
    throw new Error('OPENAI_API_KEY is not set. Add it before starting the server.');
  }

  if (!openAIClient) {
    openAIClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  return openAIClient;
};

const getErrorStatus = (error) => {
  if (typeof error === 'object' && error && 'status' in error) {
    const status = Number(error.status);

    if (Number.isFinite(status) && status >= 400 && status < 600) {
      return status;
    }
  }

  return 500;
};

const getOpenAIErrorCode = (error) => {
  if (typeof error !== 'object' || !error) {
    return '';
  }

  if ('code' in error && typeof error.code === 'string') {
    return error.code;
  }

  if ('type' in error && typeof error.type === 'string') {
    return error.type;
  }

  return '';
};

const getClientSafeErrorMessage = (error, fallbackMessage) => {
  const code = getOpenAIErrorCode(error);
  const status = getErrorStatus(error);

  if (code === 'insufficient_quota') {
    return 'Your OpenAI API key is loaded, but this API project has no remaining quota. Add billing or prepaid credits in OpenAI Platform Billing, then try again.';
  }

  if (status === 401 || code === 'invalid_api_key') {
    return 'The OpenAI API key was rejected. Check OPENAI_API_KEY in your .env file and restart the server.';
  }

  if (code === 'model_not_found' || status === 404) {
    return 'The configured OpenAI model is not available for this account. Check OPENAI_RESPONSE_MODEL and OPENAI_TRANSCRIPTION_MODEL in your .env file.';
  }

  if (code === 'rate_limit_exceeded') {
    return 'Too many requests were sent in a short time. Wait a moment and try again.';
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallbackMessage;
};

const logServerError = (label, error) => {
  const code = getOpenAIErrorCode(error);
  const status = getErrorStatus(error);

  if (code === 'insufficient_quota' || code === 'invalid_api_key' || code === 'model_not_found' || code === 'rate_limit_exceeded') {
    console.warn(`${label} (${status}${code ? `/${code}` : ''})`, error instanceof Error ? error.message : error);
    return;
  }

  console.error(label, error);
};

const parseBase64Payload = (value, fallbackMimeType) => {
  const dataUrlMatch = value.match(/^data:([^;]+);base64,(.+)$/);

  if (dataUrlMatch) {
    return {
      buffer: Buffer.from(dataUrlMatch[2], 'base64'),
      mimeType: dataUrlMatch[1],
    };
  }

  return {
    buffer: Buffer.from(value, 'base64'),
    mimeType: fallbackMimeType,
  };
};

const getAudioExtension = (mimeType) => {
  const normalizedMimeType = mimeType.toLowerCase().split(';')[0].trim();
  const extensions = {
    'audio/m4a': 'm4a',
    'audio/mp3': 'mp3',
    'audio/mp4': 'mp4',
    'audio/mpeg': 'mp3',
    'audio/mpga': 'mpga',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
    'audio/webm': 'webm',
    'audio/x-m4a': 'm4a',
    'audio/x-wav': 'wav',
  };

  return extensions[normalizedMimeType] ?? 'webm';
};

const shouldUseWebSearch = (value) =>
  /\b(api|breaking change|changelog|current|deprecat|docs|documentation|framework|latest|library|news|official|package|release|sdk|today|version)\b/i.test(
    value,
  );

const buildUserInput = ({ imageSource, prompt, voiceTranscript }) => {
  const sections = [];

  if (prompt) {
    sections.push(`Typed question:\n${prompt}`);
  }

  if (voiceTranscript) {
    sections.push(`Voice transcript:\n${voiceTranscript}`);
  }

  if (!prompt && !voiceTranscript) {
    sections.push(
      'No typed or spoken question was provided. Read the attached image carefully and answer the programming or technology question shown there as exactly as possible.',
    );
  }

  if (imageSource) {
    sections.push(`Visual input source: ${imageSource}`);
  }

  sections.push(
    'Answer the user directly. If code is needed, provide complete working code. If the programming language is not explicit, infer the most likely one and state that assumption briefly.',
  );

  return sections.join('\n\n');
};

const buildResponseParams = ({ imageBase64, imageSource, prompt, voiceTranscript }) => {
  const content = [
    {
      type: 'input_text',
      text: buildUserInput({
        imageSource,
        prompt,
        voiceTranscript,
      }),
    },
  ];

  if (imageBase64) {
    content.push({
      type: 'input_image',
      detail: 'original',
      image_url: imageBase64,
    });
  }

  const queryText = [prompt, voiceTranscript].filter(Boolean).join('\n');
  const params = {
    model: responseModel,
    store: false,
    instructions: systemPrompt,
    reasoning: {
      effort: 'medium',
    },
    input: [
      {
        role: 'user',
        content,
      },
    ],
  };

  if (shouldUseWebSearch(queryText)) {
    params.tools = [
      {
        type: 'web_search',
        search_context_size: 'medium',
      },
    ];
  }

  return params;
};

const canServeBuiltClient = async () => {
  try {
    await access(path.join(distDir, 'index.html'));
    return true;
  } catch {
    return false;
  }
};

app.get('/api/health', (_request, response) => {
  if (!hasOpenAIKey()) {
    response.status(503).json({
      ready: false,
      message: 'OPENAI_API_KEY is not set. Add it before starting the app.',
    });
    return;
  }

  response.json({
    model: responseModel,
    ready: true,
    transcriptionModel,
  });
});

app.post('/api/transcribe', async (request, response) => {
  try {
    const audioBase64 = normalizeText(request.body?.audioBase64);
    const requestedMimeType = normalizeText(request.body?.mimeType) || 'audio/webm';

    if (!audioBase64) {
      response.status(400).json({
        error: 'audioBase64 is required.',
      });
      return;
    }

    const { buffer, mimeType } = parseBase64Payload(audioBase64, requestedMimeType);
    const audioFile = await toFile(buffer, `voice-note.${getAudioExtension(mimeType)}`, {
      type: mimeType,
    });
    const transcription = await getOpenAIClient().audio.transcriptions.create({
      file: audioFile,
      model: transcriptionModel,
    });
    const transcript = normalizeText(transcription.text);

    if (!transcript) {
      response.status(502).json({
        error: 'The transcription service returned an empty transcript.',
      });
      return;
    }

    response.json({
      transcript,
    });
  } catch (error) {
    logServerError('Voice transcription failed.', error);
    response.status(getErrorStatus(error)).json({
      error: getClientSafeErrorMessage(error, 'Unable to transcribe the voice note.'),
    });
  }
});

app.post('/api/answer', async (request, response) => {
  try {
    const prompt = normalizeText(request.body?.prompt);
    const voiceTranscript = normalizeText(request.body?.voiceTranscript);
    const imageBase64 = normalizeText(request.body?.imageBase64);
    const imageSource = normalizeText(request.body?.imageSource);

    if (!prompt && !voiceTranscript && !imageBase64) {
      response.status(400).json({
        error: 'Provide a question using text, voice, image, or camera input.',
      });
      return;
    }

    const aiResponse = await getOpenAIClient().responses.create(
      buildResponseParams({
        imageBase64,
        imageSource,
        prompt,
        voiceTranscript,
      }),
    );
    const answer = normalizeText(aiResponse.output_text);

    if (!answer) {
      response.status(502).json({
        error: 'The AI response was empty.',
      });
      return;
    }

    response.json({
      answer,
      responseId: aiResponse.id,
    });
  } catch (error) {
    logServerError('Answer generation failed.', error);
    response.status(getErrorStatus(error)).json({
      error: getClientSafeErrorMessage(error, 'Unable to generate an answer.'),
    });
  }
});

const startServer = async () => {
  if (await canServeBuiltClient()) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_request, response) => {
      response.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, () => {
    console.log(`OmniStudy server running on http://127.0.0.1:${port}`);

    if (!hasOpenAIKey()) {
      console.log('OPENAI_API_KEY is missing. API routes will return an error until it is set.');
    }
  });
};

void startServer();
