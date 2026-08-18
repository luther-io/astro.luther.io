export const prerender = true;

import { getCollection, type CollectionEntry } from "astro:content";
import { generateOgImage } from "../../../lib/og";
import { formatDate, getReadingTime } from "../../../lib/content-utils";

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<"articles"> };
}

export async function GET({ props }: Props) {
  const { post } = props;
  const buffer = await generateOgImage({
    title: post.data.title,
    description: post.data.description,
    category: `Article · ${formatDate(post.data.publishDate)} · ${getReadingTime(post.body ?? "")} min read`,
    titleSize: 36,
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const articles = await getCollection("articles");
  return articles.map((post) => ({
    params: { slug: post.id },
    props: { post },
  }));
}
