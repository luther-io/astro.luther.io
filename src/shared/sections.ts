/**
 * Copy shared between a section's page and its OG card.
 *
 * The page and its `og.png.ts` endpoint used to hold separate copies of these strings and
 * had already drifted apart (books, projects, about). Both read from here now, so a card
 * cannot describe a page differently from how the page describes itself.
 *
 * `kicker` and `cardKicker` are deliberately separate: the page's label is editorial
 * ("The bookshelf") while the card's names the URL ("luther.io/books"), and they coincide
 * only by chance. Sections whose page label is computed (projects counts its entries)
 * carry no `kicker` at all.
 */
export interface Section {
  /** Section root path, with a trailing slash. */
  path: string;
  /** Full `<title>` for the page — usually longer than `heading`, for search results. */
  pageTitle: string;
  /** Meta and OG description for the page. Often more explicit than `blurb`. */
  description: string;
  /** The page's `<h1>`, and the card's title. */
  heading: string;
  /** One-line blurb under the heading, and the card's description. */
  blurb: string;
  /** Small uppercase label above the page's heading. Omitted when the page computes it. */
  kicker?: string;
  /** The card's category line, above its title. */
  cardKicker: string;
  /** Label under the big number on the card, for sections whose card shows a count. */
  countLabel?: string;
}

export const home: Section = {
  path: "/",
  pageTitle: "Vid Luther (Vidyut Luther) — Writing",
  description:
    "Thoughts on AI, Agentic Engineering, and other random things by Vidyut Luther (Vid Luther).",
  heading: "Vid Luther",
  blurb: "Thoughts on AI, Agentic Engineering, and other random things.",
  kicker: "Writing",
  cardKicker: "Writing",
};

export const articles: Section = {
  path: "/articles/",
  pageTitle: "Articles on the tech landscape by Vidyut Luther",
  description:
    "Long-form writing by Vidyut Luther (Vid Luther) on AI-assisted development, agentic coding, and three decades of building software.",
  heading: "Articles",
  blurb: "One stream, newest first.",
  kicker: "luther.io/articles",
  cardKicker: "luther.io/articles",
  countLabel: "Articles",
};

export const bookmarks: Section = {
  path: "/bookmarks/",
  pageTitle: "Bookmarks — Vid Luther",
  description: "Links and articles I've bookmarked from around the web.",
  heading: "Bookmarks",
  blurb: "Links and articles I've bookmarked from around the web.",
  kicker: "luther.io/bookmarks",
  cardKicker: "luther.io/bookmarks",
  countLabel: "Bookmarks",
};

function archiveSection(heading: string, blurb: string): Section {
  const path = `/${heading.toLowerCase()}/`;
  return {
    heading,
    path,
    pageTitle: `${heading} — Vid Luther`,
    description: blurb,
    blurb,
    cardKicker: `luther.io${path.slice(0, -1)}`,
  };
}

export const archives = {
  article: articles,
  note: archiveSection("Notes", "Short updates and observations."),
  photo: archiveSection("Photos", "Photographs and galleries."),
  bookmark: bookmarks,
  reply: archiveSection("Replies", "Responses to posts from around the web."),
};
export type ArchiveKind = keyof typeof archives;

export const projects: Section = {
  path: "/projects/",
  pageTitle: "Projects that I'm working on | Vid Luther",
  description: "Side projects and experiments I'm tinkering with.",
  heading: "Projects",
  blurb: "Things I'm tinkering with, building, and experimenting on.",
  cardKicker: "luther.io/projects",
  countLabel: "Projects",
};

export const books: Section = {
  path: "/books/",
  pageTitle: "My Bookshelf | Vidyut Luther",
  description: "What I'm reading, what I've read, and what's next on my bookshelf.",
  heading: "Books",
  blurb: "What I'm reading, what I've read, and what's next.",
  kicker: "The bookshelf",
  cardKicker: "luther.io/books",
};

/** Where a section's OG card is served from. */
export const ogImagePath = (section: Section): string => `${section.path}og.png`;
