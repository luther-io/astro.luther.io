import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";

// This module runs only during content loading. Never import it into browser code.
const API_BASE = "https://micro.blog";
const SHELF_TYPES = ["reading", "to-read", "finished"] as const;
const MAX_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 30_000;

const idSchema = z
  .union([z.string().trim().min(1), z.number().int().nonnegative()])
  .transform(String);
const webUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
}, "Expected an HTTP(S) URL without credentials");

export const bookSchema = z.object({
  id: z.string(),
  title: z.string().trim().min(1),
  authors: z.array(z.string()),
  url: webUrlSchema,
  image: webUrlSchema.optional(),
  isbn: z.string().optional(),
  finishedYear: z.number().int().min(1).max(9999).optional(),
});

export const bookshelfSchema = z.object({
  title: z.string().trim().min(1),
  type: z.enum(SHELF_TYPES),
  position: z.number().int().nonnegative(),
  books: z.array(bookSchema),
});

export type Book = z.infer<typeof bookSchema>;
type Bookshelf = z.infer<typeof bookshelfSchema>;

const remoteShelfSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1),
  _microblog: z.object({
    type: z.string().nullish(),
    books_count: z.number().int().nonnegative(),
  }),
});

const remoteBookSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1),
  url: webUrlSchema,
  image: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    webUrlSchema.optional(),
  ),
  authors: z.array(z.object({ name: z.string().trim() })).nullish(),
  date_published: z.string().nullish(),
  _microblog: z.object({ isbn: z.string().nullish() }).nullish(),
});

const timestampSchema = z.iso.datetime({ offset: true });

function completionYear(value: string | null | undefined): number | undefined {
  if (!value || !timestampSchema.safeParse(value).success) return undefined;
  // Preserve the calendar year in Micro.blog's timestamp without a timezone conversion.
  // January 1 may be a placeholder when only the completion year is known.
  const year = Number(value.slice(0, 4));
  return year > 0 ? year : undefined;
}

export interface MicroblogLoaderOptions {
  token?: string;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

function resolveToken(explicit: string | undefined): string {
  const token = explicit ?? import.meta.env?.MB_APP_TOKEN ?? process.env.MB_APP_TOKEN;
  if (!token?.trim()) {
    throw new Error("MB_APP_TOKEN is required to load Micro.blog bookshelves at build time.");
  }
  return token.trim();
}

/** Only follow pagination back to the same endpoint, never forward credentials elsewhere. */
function feedUrl(value: string, path: string): string {
  const url = new URL(value, API_BASE);
  if (
    url.origin !== API_BASE ||
    url.pathname !== path ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error("Micro.blog returned an invalid bookshelf pagination URL.");
  }
  return url.href;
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

export function microblogBookshelvesLoader(options: MicroblogLoaderOptions = {}): Loader {
  return {
    name: "microblog-bookshelves",
    schema: bookshelfSchema,
    load: async ({ store, logger, generateDigest, parseData }: LoaderContext): Promise<void> => {
      const token = resolveToken(options.token);
      const fetchImpl = options.fetchImpl ?? fetch;
      const sleep =
        options.sleepImpl ??
        ((ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms)));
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
              throw new Error("Micro.blog returned an unreadable bookshelf response.");
            }
          }
          const status = response?.status;
          await response?.body?.cancel();
          if (status === 401 || status === 403) {
            throw new Error(`Micro.blog rejected MB_APP_TOKEN (HTTP ${status}).`);
          }
          if (status !== undefined && status !== 429 && status < 500) {
            throw new Error(`Micro.blog bookshelf request failed (HTTP ${status}).`);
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
            throw new Error("Micro.blog bookshelf retry budget exhausted.");
          }
          totalWaitMs += delay;
          logger.warn(
            `Micro.blog ${path} request failed: ${lastFailure}; retrying in ${Math.ceil(delay / 1000)}s.`,
          );
          await sleep(delay);
        }
        throw new Error("Micro.blog bookshelf request failed.");
      }

      async function readFeed<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>[]> {
        const envelope = z.object({ items: z.array(schema), next_url: z.url().nullish() });
        const items: z.infer<T>[] = [];
        const visited = new Set<string>();
        let url: string | undefined = feedUrl(path, path);
        while (url) {
          if (visited.has(url) || visited.size >= 100) {
            throw new Error(
              "Micro.blog bookshelf pagination did not terminate; refusing to publish partial data.",
            );
          }
          visited.add(url);
          const result = envelope.safeParse(await getJson(url));
          if (!result.success) {
            throw new Error(`Micro.blog returned malformed bookshelf data for ${path}.`);
          }
          items.push(...result.data.items);
          url = result.data.next_url ? feedUrl(result.data.next_url, path) : undefined;
        }
        return items;
      }

      const shelves = await readFeed("/books/bookshelves", remoteShelfSchema);
      const entries: Array<{ id: string; data: Record<string, unknown> }> = [];
      for (const [position, type] of SHELF_TYPES.entries()) {
        const matches = shelves.filter((shelf) => shelf._microblog.type === type);
        if (matches.length > 1) throw new Error(`Micro.blog returned duplicate ${type} shelves.`);
        const shelf = matches[0];
        if (!shelf) continue;
        const remoteBooks = await readFeed(
          `/books/bookshelves/${encodeURIComponent(shelf.id)}`,
          remoteBookSchema,
        );
        // Keep API order and separate shelf memberships, even if a book is on two shelves.
        const books = [...new Map(remoteBooks.map((book) => [book.id, book])).values()];
        if (books.length !== shelf._microblog.books_count) {
          throw new Error(
            `Micro.blog ${type} shelf count changed or is incomplete; rebuild to retry.`,
          );
        }
        const data: Bookshelf = {
          title: shelf.title,
          type,
          position,
          books: books.map((book) => ({
            id: book.id,
            title: book.title,
            authors: (book.authors ?? []).map((author) => author.name).filter(Boolean),
            url: book.url,
            image: book.image,
            isbn: book._microblog?.isbn?.trim() || undefined,
            finishedYear: type === "finished" ? completionYear(book.date_published) : undefined,
          })),
        };
        entries.push({ id: shelf.id, data: await parseData({ id: shelf.id, data }) });
      }

      // Fetch and validate everything first. Failures must not publish an empty or partial shelf.
      store.clear();
      for (const { id, data } of entries) {
        store.set({ id, data, digest: generateDigest(data) });
      }
      logger.info(`Micro.blog: stored ${entries.length} bookshelves`);
    },
  };
}
