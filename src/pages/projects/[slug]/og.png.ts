export const prerender = true;

import { getCollection, type CollectionEntry } from "astro:content";
import { generateOgImage } from "../../../lib/og";

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<"projects"> };
}

export async function GET({ props }: Props) {
  const { post } = props;
  const buffer = await generateOgImage({
    title: post.data.title,
    description: post.data.description,
    category: "Projects",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const projects = await getCollection("projects");
  return projects.map((post) => ({
    params: { slug: post.slug },
    props: { post },
  }));
}
