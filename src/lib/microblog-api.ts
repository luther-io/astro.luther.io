import { z } from "astro/zod";

// This module runs only during content loading. Never import it into browser code.
export const MICROBLOG_API_BASE = "https://micro.blog";

const MAX_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 30_000;

export const microblogIdSchema = z
  .union([z.string().trim().min(1), z.number().int().nonnegative()])
  .transform(String);

export const webUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
}, "Expected an HTTP(S) URL without credentials");

export const isoTimestampSchema = z.iso.datetime({ offset: true });

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

/** Decode standard named and numeric HTML entities in a single pass. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const codePoint = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }
    if (lower.startsWith("#")) {
      const codePoint = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }
    return NAMED_HTML_ENTITIES[lower] ?? match;
  });
}

export interface MicroblogClientOptions {
  token?: string;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  warn?: (message: string) => void;
  resource?: string;
}

export interface MicroblogClient {
  getJson(url: string): Promise<unknown>;
}

function resolveToken(explicit: string | undefined): string {
  const token = explicit ?? import.meta.env?.MB_APP_TOKEN ?? process.env.MB_APP_TOKEN;
  if (!token?.trim()) {
    throw new Error("MB_APP_TOKEN is required to load Micro.blog content at build time.");
  }
  return token.trim();
}

function retryDelay(header: string | null, attempt: number): number {
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const at = Date.parse(header);
    if (!Number.isNaN(at)) return Math.max(0, at - Date.now());
  }
  return 1000 * 2 ** (attempt - 1);
}

function networkFailureReason(error: unknown): string {
  if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) {
    return "request timed out";
  }

  const cause =
    error instanceof Error && error.cause && typeof error.cause === "object"
      ? error.cause
      : undefined;
  const code = cause && "code" in cause ? cause.code : undefined;
  switch (code) {
    case "ENOTFOUND":
      return "DNS lookup failed for micro.blog";
    case "EAI_AGAIN":
      return "DNS lookup temporarily failed for micro.blog";
    case "ECONNREFUSED":
      return "connection refused by micro.blog";
    case "ECONNRESET":
      return "connection reset by micro.blog";
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
      return "connection to micro.blog timed out";
    case "UND_ERR_HEADERS_TIMEOUT":
      return "micro.blog did not respond in time";
    default:
      return "network request failed";
  }
}

/** Authenticated Micro.blog JSON client with bounded retries and safe error messages. */
export function createMicroblogClient(options: MicroblogClientOptions = {}): MicroblogClient {
  const token = resolveToken(options.token);
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep =
    options.sleepImpl ??
    ((ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms)));
  const warn = options.warn ?? (() => {});
  const resource = options.resource ?? "API";
  let totalWaitMs = 0;

  async function getJson(url: string): Promise<unknown> {
    const path = new URL(url).pathname;
    let lastFailure = "network request failed";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let response: Response | undefined;
      try {
        response = await fetchImpl(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          signal: AbortSignal.timeout(20_000),
          redirect: "error",
        });
      } catch (error) {
        // Use a safe diagnosis; raw errors may include implementation details.
        lastFailure = networkFailureReason(error);
      }

      if (response?.ok) {
        try {
          return await response.json();
        } catch {
          throw new Error(`Micro.blog returned an unreadable ${resource} response.`);
        }
      }

      const status = response?.status;
      await response?.body?.cancel();
      if (status === 401 || status === 403) {
        throw new Error(`Micro.blog rejected MB_APP_TOKEN (HTTP ${status}).`);
      }
      if (status !== undefined && status !== 429 && status < 500) {
        throw new Error(`Micro.blog ${resource} request failed (HTTP ${status}).`);
      }
      if (status === 429) {
        lastFailure = "rate limited (HTTP 429)";
      } else if (status !== undefined) {
        lastFailure = `server error (HTTP ${status})`;
      }
      if (attempt === MAX_ATTEMPTS) {
        throw new Error(
          `Micro.blog ${path} request failed after ${MAX_ATTEMPTS} attempts: ${lastFailure}.`,
        );
      }

      const delay = retryDelay(response?.headers.get("Retry-After") ?? null, attempt);
      if (totalWaitMs + delay > MAX_RETRY_WAIT_MS) {
        throw new Error(`Micro.blog ${resource} retry budget exhausted.`);
      }
      totalWaitMs += delay;
      warn(
        `Micro.blog ${path} request failed: ${lastFailure}; retrying in ${Math.ceil(delay / 1000)}s.`,
      );
      await sleep(delay);
    }

    throw new Error(`Micro.blog ${resource} request failed.`);
  }

  return { getJson };
}
