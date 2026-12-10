// src/shared/links.js

// Primary navigation, in order, on every page.
export const textLinks = [
  { label: "Articles", href: "/articles/" },
  { label: "Photos", href: "/photos/" },
  { label: "Books", href: "/books/" },
  { label: "About", href: "/about/" },
];

// Secondary links that live in the footer.
export const footerLinks = [
  { label: "Projects", href: "/projects/" },
  { label: "Bookmarks", href: "/bookmarks/" },
  { label: "Notes", href: "/notes/" },
  { label: "Replies", href: "/replies/" },
  { label: "GitHub", href: "https://github.com/vidluther", external: true },
  { label: "RSS", href: "/rss.xml" },
];

export const socialLinks = [
  { label: "GitHub", href: "https://github.com/vidluther", icon: "github" },
  {
    label: "Threads",
    href: "https://www.threads.net/@vidluther",
    icon: "threads",
  },
  {
    label: "Bluesky",
    href: "https://bsky.app/profile/vid.luther.io",
    icon: "bluesky",
  },
  {
    label: "Mastodon",
    href: "https://mastodon.social/@vidluther",
    icon: "mastodon",
  },
  { label: "X", href: "https://x.com/vidluther", icon: "x" },
];
