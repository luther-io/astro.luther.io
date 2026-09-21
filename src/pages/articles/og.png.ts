import { getCollection } from "astro:content";
import { ogImageResponse } from "../../lib/og";
import { articles } from "../../shared/sections";

export async function GET(): Promise<Response> {
  const entries = await getCollection("articles");
  return ogImageResponse({
    title: articles.heading,
    description: articles.blurb,
    category: articles.cardKicker,
    count: { value: entries.length, label: articles.countLabel ?? articles.heading },
  });
}
