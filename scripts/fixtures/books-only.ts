// Loaded by the luther.io integration build to permit only the active Micro.blog API.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.hostname !== "micro.blog" && url.hostname !== "mb.luther.io") {
    return originalFetch(input, init);
  }
  if (url.origin === "https://micro.blog") {
    if (url.pathname === "/books/bookshelves") {
      return Response.json({
        items: [{ id: "shelf", title: "Reading", _microblog: { type: "reading", books_count: 1 } }],
      });
    }
    if (url.pathname === "/books/bookshelves/shelf") {
      return Response.json({
        items: [{ id: "book", title: "Fixture bookshelf book", url: "https://example.com/book" }],
      });
    }
  }
  console.error(`Unexpected Micro.blog request: ${url.pathname}`);
  return new Response(null, { status: 410 });
};
