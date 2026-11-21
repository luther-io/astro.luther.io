import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import {
  MICROBLOG_API_BASE,
  createMicroblogClient,
  isoTimestampSchema,
  microblogIdSchema,
  webUrlSchema,
} from "./microblog-api";

// This module runs only during content loading. Never import it into browser code.
const SHELF_TYPES = ["reading", "to-read", "finished"] as const;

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
  id: microblogIdSchema,
  title: z.string().trim().min(1),
  _microblog: z.object({
    type: z.string().nullish(),
    books_count: z.number().int().nonnegative(),
  }),
});

const remoteBookSchema = z.object({
  id: microblogIdSchema,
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

function completionYear(value: string | null | undefined): number | undefined {
  if (!value || !isoTimestampSchema.safeParse(value).success) return undefined;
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

/** Only follow pagination back to the same endpoint, never forward credentials elsewhere. */
function feedUrl(value: string, path: string): string {
  const url = new URL(value, MICROBLOG_API_BASE);
  if (
    url.origin !== MICROBLOG_API_BASE ||
    url.pathname !== path ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error("Micro.blog returned an invalid bookshelf pagination URL.");
  }
  return url.href;
}

export function microblogBookshelvesLoader(options: MicroblogLoaderOptions = {}): Loader {
  return {
    name: "microblog-bookshelves",
    schema: bookshelfSchema,
    load: async ({ store, logger, generateDigest, parseData }: LoaderContext): Promise<void> => {
      const client = createMicroblogClient({
        token: options.token,
        fetchImpl: options.fetchImpl,
        sleepImpl: options.sleepImpl,
        warn: (message) => logger.warn(message),
        resource: "bookshelf",
      });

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
          const result = envelope.safeParse(await client.getJson(url));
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
