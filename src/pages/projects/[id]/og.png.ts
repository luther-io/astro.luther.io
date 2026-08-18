export const prerender = true;

import { getCollection, type CollectionEntry } from "astro:content";
import { generateOgImage } from "../../../lib/og";
import { formatDate } from "../../../lib/content-utils";

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<"projects"> };
}

export async function GET({ props }: Props) {
  const { post } = props;
  const buffer = await generateOgImage({
    title: post.data.title,
    description: post.data.description,
    category: `Project · ${formatDate(post.data.publishDate)}`,
    titleSize: 36,
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const projects = await getCollection("projects");
  return projects.map((post) => ({
    params: { id: post.id },
    props: { post },
  }));
}
