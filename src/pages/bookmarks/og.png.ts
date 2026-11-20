import { getCollection } from "astro:content";
import { ogImageResponse } from "../../lib/og";
import { bookmarks } from "../../shared/sections";

export async function GET(): Promise<Response> {
  const entries = await getCollection("bookmarks");
  return ogImageResponse({
    title: bookmarks.heading,
    description: bookmarks.blurb,
    category: bookmarks.cardKicker,
    count: {
      value: entries.length,
      label: bookmarks.countLabel ?? bookmarks.heading,
    },
  });
}
