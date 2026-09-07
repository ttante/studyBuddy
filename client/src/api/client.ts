const API_BASE = (import.meta.env.VITE_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, (body as { error?: string }).error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ─── Ingest ───────────────────────────────────────────────────────────────────

export interface IngestRequest {
  text: string;
  userId: string;
  title?: string;
}

export interface IngestResponse {
  packId: string;
  jobId: string;
}

export function ingest(body: IngestRequest): Promise<IngestResponse> {
  return apiFetch("/ingest", { method: "POST", body: JSON.stringify(body) });
}

// ─── Pack ─────────────────────────────────────────────────────────────────────

export interface Pack {
  id: string;
  title: string;
  sourceType: string;
  status: string;
  createdAt: string;
}

export function getPack(packId: string): Promise<Pack> {
  return apiFetch(`/packs/${packId}`);
}

export interface PackOutput {
  type: string;
  status: SectionStatus;
  content: unknown;
}

export function getPackOutputs(packId: string): Promise<{ outputs: PackOutput[] }> {
  return apiFetch(`/packs/${packId}/outputs`);
}

// ─── SSE stream ───────────────────────────────────────────────────────────────

export type SectionStatus = "pending" | "done" | "error";

export interface SectionEvent {
  type: string;
  status: SectionStatus;
  progress: number;
}

export function openJobStream(
  packId: string,
  handlers: {
    onSection: (event: SectionEvent) => void;
    onDone: () => void;
    onError?: (err: Event) => void;
  },
): () => void {
  const es = new EventSource(`${API_BASE}/jobs/${packId}/stream`);

  es.addEventListener("section", (e: MessageEvent) => {
    handlers.onSection(JSON.parse(e.data) as SectionEvent);
  });

  es.addEventListener("done", () => {
    handlers.onDone();
    es.close();
  });

  if (handlers.onError) {
    es.addEventListener("error", handlers.onError);
  }

  return () => es.close();
}
