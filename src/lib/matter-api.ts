/**
 * Read-only client for Matter's public API (https://docs.getmatter.com/api).
 *
 * Runs at build time only. Paces requests under Matter's sustained and burst
 * rate limits, retries 429/5xx/network errors within a bounded budget, and
 * fails fast on authentication errors. Never logs the token or response bodies.
 */
import { z } from "astro/zod";

export const MATTER_API_BASE = "https://api.getmatter.com/public/v1";

/** Matter's documented limits: 120 reads/min sustained, 5 requests/sec burst. */
const SUSTAINED_LIMIT_PER_MINUTE = 110;
const MIN_INTERVAL_MS = Math.ceil(60_000 / SUSTAINED_LIMIT_PER_MINUTE);
const QUOTA_RESET_BUFFER_MS = 250;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 5;
const MAX_TOTAL_WAIT_MS = 120_000;
const DEFAULT_RETRY_AFTER_MS = 10_000;
const MAX_PAGES = 500;

const ISO_DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Strict RFC 3339 timestamp: correct shape and a real calendar date. `Date.parse` alone
 * accepts prose dates and silently rolls "2026-02-30" into March, so both are checked.
 */
export function isStrictIsoDate(value: string): boolean {
  const match = ISO_DATETIME.exec(value);
  if (!match || Number.isNaN(Date.parse(value))) return false;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (hour > 23 || minute > 59 || second > 59) return false;
  const roundTrip = new Date(Date.UTC(year, month - 1, day));
  return (
    roundTrip.getUTCFullYear() === year &&
    roundTrip.getUTCMonth() === month - 1 &&
    roundTrip.getUTCDate() === day
  );
}

const isoDate = z.string().refine(isStrictIsoDate, { message: "invalid RFC 3339 timestamp" });

export const matterTagSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
});

export const matterItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullish(),
  url: z.string().refine((value) => URL.canParse(value), { message: "invalid URL" }),
  site_name: z.string().nullish(),
  author: z.object({ name: z.string().nullish() }).nullish(),
  excerpt: z.string().nullish(),
  tags: z.array(matterTagSchema).nullish(),
  status: z.string().nullish(),
  updated_at: isoDate,
  /** Opaque library (queue/archive) sort key; higher is nearer the top. Null when inbox-only. */
  library_position: z.number().nullish(),
  /** 0-based inbox index; lower is nearer the top. Null unless the item is in the inbox. */
  inbox_position: z.number().nullish(),
});

export const matterAnnotationSchema = z.object({
  id: z.string().min(1),
  item_id: z.string().min(1),
  text: z.string().nullish(),
  note: z.string().nullish(),
  created_at: isoDate,
  updated_at: isoDate.nullish(),
});

export type MatterTag = z.infer<typeof matterTagSchema>;
export type MatterItem = z.infer<typeof matterItemSchema>;
export type MatterAnnotation = z.infer<typeof matterAnnotationSchema>;

const listEnvelope = <T extends z.ZodTypeAny>(results: T) =>
  z.object({
    results: z.array(results),
    has_more: z.boolean(),
    next_cursor: z.string().nullish(),
  });

export class MatterApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "MatterApiError";
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function parseRetryAfterMs(header: string | null): number {
  if (!header) return DEFAULT_RETRY_AFTER_MS;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(header);
  if (!Number.isNaN(at)) return Math.max(0, at - Date.now());
  return DEFAULT_RETRY_AFTER_MS;
}

export interface MatterClientOptions {
  token: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  log?: (message: string) => void;
  /** Test hook: replace real waiting. Defaults to setTimeout. */
  sleepImpl?: (ms: number) => Promise<void>;
}

export class MatterClient {
  private readonly token: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly log: (message: string) => void;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly recentStarts: number[] = [];
  private quotaNextStart = 0;
  private totalWaitMs = 0;
  private requestCount = 0;

  constructor(options: MatterClientOptions) {
    this.token = options.token;
    this.baseUrl = options.baseUrl ?? MATTER_API_BASE;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.log = options.log ?? (() => {});
    this.sleepImpl = options.sleepImpl ?? sleep;
  }

  get requests(): number {
    return this.requestCount;
  }

  /** All tags in the library. */
  listTags(): Promise<MatterTag[]> {
    return this.paginate("/tags", new URLSearchParams({ limit: "100" }), matterTagSchema);
  }

  /** All items carrying the given tag ID, regardless of reading status. */
  listItemsByTag(tagId: string): Promise<MatterItem[]> {
    return this.paginate(
      "/items",
      new URLSearchParams({ tag: tagId, status: "all", limit: "100" }),
      matterItemSchema,
    );
  }

  /** All annotations (highlights and notes) on one item. */
  listAnnotations(itemId: string): Promise<MatterAnnotation[]> {
    return this.paginate(
      `/items/${encodeURIComponent(itemId)}/annotations`,
      new URLSearchParams({ limit: "100" }),
      matterAnnotationSchema,
    );
  }

  private async paginate<T extends z.ZodTypeAny>(
    path: string,
    params: URLSearchParams,
    schema: T,
  ): Promise<z.infer<T>[]> {
    const envelope = listEnvelope(schema);
    const results: z.infer<T>[] = [];
    const seenCursors = new Set<string>();
    let cursor: string | undefined;

    for (let page = 1; page <= MAX_PAGES; page++) {
      const query = new URLSearchParams(params);
      if (cursor) query.set("cursor", cursor);
      const body = await this.getJson(`${path}?${query}`);
      const parsed = envelope.safeParse(body);
      if (!parsed.success) {
        throw new MatterApiError(
          `Malformed response from ${path} (page ${page}): ${parsed.error.issues
            .map((issue) => `${issue.path.join(".")} ${issue.message}`)
            .join("; ")}`,
        );
      }
      results.push(...parsed.data.results);
      if (!parsed.data.has_more) return results;

      const next = parsed.data.next_cursor;
      if (!next) {
        throw new MatterApiError(`${path} reported has_more without a next_cursor (page ${page})`);
      }
      if (seenCursors.has(next)) {
        throw new MatterApiError(`${path} returned a repeated cursor (page ${page})`);
      }
      seenCursors.add(next);
      cursor = next;
    }
    throw new MatterApiError(`${path} exceeded ${MAX_PAGES} pages; refusing to truncate`);
  }

  private async getJson(pathWithQuery: string): Promise<unknown> {
    const url = `${this.baseUrl}${pathWithQuery}`;
    let lastFailure = "no attempts made";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      await this.pace();
      this.requestCount++;
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        lastFailure = `network error: ${error instanceof Error ? error.message : String(error)}`;
        this.log(`Matter ${pathWithQuery} attempt ${attempt}/${MAX_ATTEMPTS} — ${lastFailure}`);
        await this.backoff(attempt);
        continue;
      }

      this.observeQuota(response.headers);

      if (response.ok) {
        try {
          return await response.json();
        } catch {
          throw new MatterApiError(
            `Matter ${pathWithQuery} returned non-JSON body`,
            response.status,
          );
        }
      }

      if (response.status === 401 || response.status === 403) {
        throw new MatterApiError(
          `Matter rejected the API token (HTTP ${response.status}). Check MATTER_API_TOKEN.`,
          response.status,
        );
      }

      if (response.status === 429) {
        const waitMs = Math.max(
          parseRetryAfterMs(response.headers.get("Retry-After")),
          this.quotaNextStart - Date.now(),
        );
        lastFailure = `rate limited (HTTP 429), asked to wait ${Math.ceil(waitMs / 1000)}s`;
        this.log(`Matter ${pathWithQuery} attempt ${attempt}/${MAX_ATTEMPTS} — ${lastFailure}`);
        await this.wait(waitMs);
        continue;
      }

      if (response.status >= 500) {
        lastFailure = `server error (HTTP ${response.status})`;
        this.log(`Matter ${pathWithQuery} attempt ${attempt}/${MAX_ATTEMPTS} — ${lastFailure}`);
        await this.backoff(attempt);
        continue;
      }

      throw new MatterApiError(
        `Matter ${pathWithQuery} failed with HTTP ${response.status}`,
        response.status,
      );
    }

    throw new MatterApiError(
      `Matter ${pathWithQuery} failed after ${MAX_ATTEMPTS} attempts; last failure: ${lastFailure}`,
    );
  }

  private backoff(attempt: number): Promise<void> {
    return this.wait(1000 * 2 ** (attempt - 1));
  }

  /** Spread the account's remaining quota over its window, including other clients' usage. */
  private observeQuota(headers: Headers): void {
    const remainingHeader = headers.get("X-RateLimit-Remaining");
    const resetHeader = headers.get("X-RateLimit-Reset");
    if (!remainingHeader?.trim() || !resetHeader?.trim()) return;

    const remaining = Number(remainingHeader);
    const resetMs = Number(resetHeader) * 1000;
    const now = Date.now();
    if (
      !Number.isInteger(remaining) ||
      remaining < 0 ||
      !Number.isFinite(resetMs) ||
      resetMs <= now
    ) {
      return;
    }

    const delay =
      remaining === 0
        ? resetMs - now + QUOTA_RESET_BUFFER_MS
        : Math.ceil((resetMs - now) / remaining);
    this.quotaNextStart = Math.max(this.quotaNextStart, now + delay);
  }

  /** Wait as instructed, but never beyond the total retry budget. */
  private async wait(ms: number): Promise<void> {
    if (this.totalWaitMs + ms > MAX_TOTAL_WAIT_MS) {
      throw new MatterApiError(
        `Matter retry budget exhausted (would wait ${Math.ceil(ms / 1000)}s more; ${Math.ceil(
          MAX_TOTAL_WAIT_MS / 1000,
        )}s total allowed)`,
      );
    }
    this.totalWaitMs += ms;
    await this.sleepImpl(ms);
  }

  /** Pace evenly, and honor the server's quota before starting another request. */
  private async pace(): Promise<void> {
    const now = Date.now();
    while (this.recentStarts.length > 0 && now - this.recentStarts[0]! >= 60_000) {
      this.recentStarts.shift();
    }
    // Normal quota pacing is not a failed-request retry, but an individual server
    // wait is still bounded. Never truncate a longer wait and send prematurely.
    let delay = Math.max(0, this.quotaNextStart - now);
    if (delay > MAX_TOTAL_WAIT_MS) {
      throw new MatterApiError(
        `Matter quota wait exceeds the ${MAX_TOTAL_WAIT_MS / 1000}s limit; refusing to request early`,
      );
    }
    const last = this.recentStarts[this.recentStarts.length - 1];
    if (last !== undefined) delay = Math.max(delay, last + MIN_INTERVAL_MS - now);
    if (this.recentStarts.length >= SUSTAINED_LIMIT_PER_MINUTE) {
      delay = Math.max(delay, this.recentStarts[0]! + 60_000 - now);
    }
    if (delay > 0) await this.sleepImpl(delay);
    this.recentStarts.push(Date.now());
  }
}
