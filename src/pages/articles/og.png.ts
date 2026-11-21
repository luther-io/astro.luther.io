import { getCollection } from "astro:content";
import { ogImageResponse } from "../../lib/og";
import { articles } from "../../shared/sections";

export async function GET(): Promise<Response> {
  const [localArticles, microblogPosts] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
  ]);
  return ogImageResponse({
    title: articles.heading,
    description: articles.blurb,
    category: articles.cardKicker,
    count: {
      value: localArticles.length + microblogPosts.length,
      label: articles.countLabel ?? articles.heading,
    },
  });
}
