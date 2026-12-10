import { getCollection, type CollectionEntry } from "astro:content";
import { ogImageResponse } from "../../../lib/og";
import { formatDate } from "../../../lib/content-utils";

interface Props {
  params: { id: string };
  props: { post: CollectionEntry<"projects"> };
}

export function GET({ props }: Props): Promise<Response> {
  const { post } = props;
  return ogImageResponse({
    title: post.data.title,
    description: post.data.description,
    category: `Project · ${formatDate(post.data.publishDate)}`,
    titleSize: 56,
    tone: "article",
  });
}

export async function getStaticPaths() {
  const projects = await getCollection("projects");
  return projects.map((post) => ({
    params: { id: post.id },
    props: { post },
  }));
}
