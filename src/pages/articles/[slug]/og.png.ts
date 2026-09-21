import { getCollection, type CollectionEntry } from "astro:content";
import { ogImageResponse } from "../../../lib/og";
import { formatDate, getReadingTime } from "../../../lib/content-utils";

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<"articles"> };
}

export function GET({ props }: Props): Promise<Response> {
  const { post } = props;
  return ogImageResponse({
    title: post.data.title,
    description: post.data.description,
    category: `Article · ${formatDate(post.data.publishDate)} · ${getReadingTime(post.body ?? "")} min read`,
    titleSize: 56,
  });
}

export async function getStaticPaths() {
  const articles = await getCollection("articles");
  return articles.map((post) => ({
    params: { slug: post.id },
    props: { post },
  }));
}
