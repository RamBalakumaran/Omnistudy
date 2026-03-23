# OmniStudy

OmniStudy is a React + Vite app for answering programming and technology questions from:

- typed text
- camera captures
- uploaded images
- recorded voice notes

The frontend sends text and images to the OpenAI Responses API, and voice notes are first transcribed with the OpenAI transcription API before being added to the prompt.

## Setup

1. Copy `.env.example` to `.env` or set the same variables in your shell.
2. Add your `OPENAI_API_KEY`.
3. Install dependencies:

```bash
npm install
```

## Run locally

```bash
npm run dev
```

This starts:

- the Vite frontend
- the local Express API server on `http://127.0.0.1:8787`

## Production-style run

```bash
npm run build
npm run start
```

The backend serves the built frontend from `dist/` and exposes the same `/api/*` routes.

## Environment variables

- `OPENAI_API_KEY`: required
- `OPENAI_RESPONSE_MODEL`: optional, defaults to `gpt-5.4`
- `OPENAI_TRANSCRIPTION_MODEL`: optional, defaults to `gpt-4o-transcribe`
- `PORT`: optional, defaults to `8787`

## Notes

- The OpenAI API key stays on the server and is never exposed in the browser bundle.
- Image input is sent directly to the model for multimodal understanding.
- Voice input is recorded in the browser, then transcribed server-side before the final answer request is made.
