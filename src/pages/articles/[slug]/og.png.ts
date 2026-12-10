import { getCollection, type CollectionEntry } from "astro:content";
import { ogImageResponse } from "../../../lib/og";
import { formatDate, getReadingTime } from "../../../lib/content-utils";

export function GET({
  props,
}: {
  props: { post: CollectionEntry<"articles"> };
}): Promise<Response> {
  const { post } = props;
  return ogImageResponse({
    title: post.data.title,
    description: post.data.description,
    category: `Article · ${formatDate(post.data.publishDate)} · ${getReadingTime(post.body ?? "")} min read`,
    titleSize: 56,
    tone: "article",
  });
}

export async function getStaticPaths() {
  return (await getCollection("articles")).map((post) => ({
    params: { slug: post.id },
    props: { post },
  }));
}
