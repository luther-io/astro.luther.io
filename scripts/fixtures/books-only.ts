// Loaded by the luther.io integration build to permit only the active Micro.blog API.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: URL | RequestInfo, init?: RequestInit): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.hostname !== "micro.blog" && url.hostname !== "mb.luther.io") {
    return originalFetch(input, init);
  }
  if (url.origin === "https://micro.blog") {
    if (url.pathname === "/books/bookshelves") {
      return Response.json({
        items: [
          { id: "finished", title: "Finished", _microblog: { type: "finished", books_count: 1 } },
          { id: "shelf", title: "Reading", _microblog: { type: "reading", books_count: 1 } },
          {
            id: "custom",
            title: "Fixture custom shelf",
            _microblog: { type: "custom", books_count: 0 },
          },
          { id: "to-read", title: "To read", _microblog: { type: "to-read", books_count: 0 } },
        ],
      });
    }
    if (url.pathname === "/books/bookshelves/shelf") {
      return Response.json({
        items: [{ id: "book", title: "Fixture bookshelf book", url: "https://example.com/book" }],
      });
    }
    if (url.pathname === "/books/bookshelves/to-read") return Response.json({ items: [] });
    if (url.pathname === "/books/bookshelves/finished") {
      return Response.json(
        process.env.BOOKS_FIXTURE_INVALID_PAGE
          ? { items: null }
          : {
              items: [
                {
                  id: "finished-book",
                  title: "Fixture finished book",
                  url: "https://example.com/finished",
                  date_published: "2025-01-01T00:00:00+05:30",
                },
              ],
            },
      );
    }
  }
  console.error(`Unexpected Micro.blog request: ${url.pathname}`);
  return new Response(null, { status: 410 });
};
