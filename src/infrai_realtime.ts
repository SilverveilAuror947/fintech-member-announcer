import { randomUUID } from "node:crypto";

type InfraiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string; [key: string]: unknown };
  metadata?: unknown;
};

export class InfraiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(code: string, status: number, details: unknown) {
    super(`Infrai request rejected: ${code}`);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class InfraiRealtime {
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;

  constructor(apiKey: string, fetchImpl: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.fetchImpl = fetchImpl;
  }

  async createChannel(channel: string): Promise<unknown> {
    return this.post(
      "https://api.infrai.cc/v1/realtime/channel/create",
      { channel },
      randomUUID(),
    );
  }

  async publish(
    input: { channel: string; event: string; data: unknown; account_id: string },
    idempotencyKey: string,
  ): Promise<unknown> {
    return this.post("https://api.infrai.cc/v1/realtime/publish", input, idempotencyKey);
  }

  private async post(url: string, body: object, idempotencyKey: string): Promise<unknown> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey || randomUUID(),
        },
        body: JSON.stringify(body),
      });

      let envelope: InfraiEnvelope<unknown>;
      try {
        envelope = (await response.json()) as InfraiEnvelope<unknown>;
      } catch (cause) {
        throw new Error(`Infrai returned an unreadable response (${response.status})`, { cause });
      }

      if (!envelope.ok) {
        if (response.status === 429 && attempt < 3) {
          await delay(retryDelayMs(response.headers.get("Retry-After"), attempt));
          continue;
        }
        const code = envelope.error?.code;
        if (!code) throw new Error("Infrai request was rejected without an error code");
        throw new InfraiError(code, response.status, envelope.error);
      }

      return envelope.data;
    }
    throw new Error("Retry loop ended unexpectedly");
  }
}

function retryDelayMs(retryAfter: string | null, attempt: number): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay)) return Math.max(0, dateDelay);
  }
  return 250 * 2 ** attempt;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
