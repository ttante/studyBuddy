import { http, HttpResponse } from "msw";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL ?? "http://localhost:8000";
const LM_STUDIO_URL  = process.env.LM_STUDIO_URL  ?? "http://localhost:1234";

// ─── AI service handlers ──────────────────────────────────────────────────────

const embedHandler = http.post(`${AI_SERVICE_URL}/embed`, async ({ request }) => {
  const body = await request.json() as { texts: string[] };
  const embeddings = body.texts.map(() => Array(768).fill(0));
  return HttpResponse.json({ embeddings });
});

const chunkHandler = http.post(`${AI_SERVICE_URL}/chunk`, async ({ request }) => {
  const body = await request.json() as { text?: string; transcript?: string };
  const content = body.text ?? body.transcript ?? "mock chunk content";
  return HttpResponse.json({
    chunks: [{ content, token_count: 50 }],
  });
});

const rerankHandler = http.post(`${AI_SERVICE_URL}/rerank`, async ({ request }) => {
  const body = await request.json() as { passages: string[] };
  const ranked_indices = body.passages.map((_, i) => i);
  const scores = body.passages.map(() => 0.9);
  return HttpResponse.json({ ranked_indices, scores });
});

const transcribeHandler = http.post(`${AI_SERVICE_URL}/transcribe`, () =>
  HttpResponse.json({
    transcript:       "This is a test transcript.",
    duration_seconds: 60,
    language:         "en",
    word_count:       6,
    words: [
      { word: "This", start_ms: 0,   end_ms: 200, probability: 0.99 },
      { word: "is",   start_ms: 200, end_ms: 350, probability: 0.99 },
    ],
  }),
);

const qaTranscriptHandler = http.post(`${AI_SERVICE_URL}/qa-transcript`, async ({ request }) => {
  const body = await request.json() as { transcript: string };
  return HttpResponse.json({
    corrections:          [],
    corrected_transcript: body.transcript,
  });
});

// ─── LM Studio / LLM handler ─────────────────────────────────────────────────

// Returns a minimal valid JSON body for the flashcards output type by default.
// Override in individual tests for other output types or failure scenarios.
const lmStudioHandler = http.post(`${LM_STUDIO_URL}/v1/chat/completions`, () =>
  HttpResponse.json({
    choices: [
      {
        message: {
          content: JSON.stringify({
            cards: [
              { front: "What is a neural network?", back: "A system of algorithms that recognize patterns." },
              { front: "What is backpropagation?", back: "An algorithm for training neural networks." },
              { front: "What is a loss function?", back: "A measure of model prediction error." },
              { front: "What is gradient descent?", back: "An optimization algorithm." },
              { front: "What is overfitting?", back: "When a model memorizes training data." },
              { front: "What is a learning rate?", back: "A hyperparameter controlling step size." },
              { front: "What is an epoch?", back: "One pass through the entire training dataset." },
              { front: "What is a batch?", back: "A subset of training examples." },
              { front: "What is dropout?", back: "A regularization technique." },
              { front: "What is a convolutional layer?", back: "A layer that applies learned filters." },
            ],
          }),
        },
      },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 200 },
  }),
);

// ─── Exports ─────────────────────────────────────────────────────────────────

export const defaultHandlers = [
  embedHandler,
  chunkHandler,
  rerankHandler,
  transcribeHandler,
  qaTranscriptHandler,
  lmStudioHandler,
];
