import CircuitBreaker from "opossum";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatResult {
  content: string;
  promptTokens: number;
  completionTokens: number;
}

const LM_STUDIO_URL = (process.env.LM_STUDIO_URL ?? "http://localhost:1234").replace(/\/$/, "");
const TIMEOUT_MS = 120_000;

async function callLmStudio(opts: ChatOptions): Promise<ChatResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${LM_STUDIO_URL}/v1/chat/completions`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        model:       opts.model,
        messages:    opts.messages,
        temperature: opts.temperature ?? 0.2,
        max_tokens:  opts.maxTokens ?? 2048,
        stream:      false,
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`LM Studio ${res.status}: ${await res.text()}`);
  }

  const json = (await res.json()) as {
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  return {
    content:          json.choices[0].message.content,
    promptTokens:     json.usage?.prompt_tokens     ?? 0,
    completionTokens: json.usage?.completion_tokens ?? 0,
  };
}

const breaker = new CircuitBreaker(callLmStudio, {
  timeout:              TIMEOUT_MS,
  errorThresholdPercentage: 60,   // trip when ≥60% of requests in the window fail
  volumeThreshold:      3,        // need at least 3 calls before tripping
  resetTimeout:         30_000,   // half-open after 30s
  rollingCountTimeout:  10_000,   // 10s sliding window
});

breaker.on("open",     () => console.error("[llm] circuit breaker OPEN — LM Studio unreachable"));
breaker.on("halfOpen", () => console.log("[llm] circuit breaker HALF-OPEN — probing LM Studio"));
breaker.on("close",    () => console.log("[llm] circuit breaker CLOSED — LM Studio healthy"));

export async function chat(opts: ChatOptions): Promise<ChatResult> {
  return breaker.fire(opts) as Promise<ChatResult>;
}
