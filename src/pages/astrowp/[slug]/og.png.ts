import { generateOgImage } from "../../../lib/og";
import { stripHtml } from "../../../lib/content-utils";
import type { WPContent } from "../../../lib/wp-types";
import { fetchAllWPContent } from "../../../lib/wp-types";

export const prerender = true;

interface AstroContext {
  props: {
    content: WPContent;
  };
}

export async function GET({ props }: AstroContext) {
  const { content } = props;

  if (!content) {
    return new Response("Content not found", { status: 404 });
  }

  const description = stripHtml(content.excerpt.rendered).slice(0, 100);

  const buffer = await generateOgImage({
    title: content.title.rendered,
    description,
    category: "AstroWP",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const { posts, pages } = await fetchAllWPContent();

  return [
    ...posts.map((post) => ({
      params: { slug: post.slug },
      props: { content: post as WPContent },
    })),
    ...pages.map((page) => ({
      params: { slug: page.slug },
      props: { content: page as WPContent },
    })),
  ];
}
