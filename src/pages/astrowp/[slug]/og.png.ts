import { generateOgImage } from "../../../lib/og";
import type { WPPost, WPPage, WPContent } from "../../../lib/wp-types";

export const prerender = true;

interface AstroParams {
  params: {
    slug: string;
  };
}

export async function GET({ params }: AstroParams) {
  const { slug } = params;
  const WP_API = import.meta.env.PUBLIC_WP_API_URL;

  // Try posts first, then pages
  let content: WPContent | undefined;

  const postsRes = await fetch(`${WP_API}/posts?slug=${slug}`);
  const posts = (await postsRes.json()) as WPPost[];
  if (posts.length > 0) {
    content = posts[0];
  } else {
    const pagesRes = await fetch(`${WP_API}/pages?slug=${slug}`);
    const pages = (await pagesRes.json()) as WPPage[];
    if (pages.length > 0) {
      content = pages[0];
    }
  }

  if (!content) {
    return new Response("Content not found", { status: 404 });
  }

  const description = content.excerpt.rendered.replace(/<[^>]*>?/gm, "").slice(0, 100);

  const buffer = await generateOgImage({
    title: content.title.rendered,
    description,
    category: "AstroWP",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const WP_API = import.meta.env.PUBLIC_WP_API_URL;

  const [postsRes, pagesRes] = await Promise.all([
    fetch(`${WP_API}/posts`),
    fetch(`${WP_API}/pages`),
  ]);

  const posts = (await postsRes.json()) as WPPost[];
  const pages = (await pagesRes.json()) as WPPage[];

  return [
    ...posts.map((post) => ({ params: { slug: post.slug } })),
    ...pages.map((page) => ({ params: { slug: page.slug } })),
  ];
}
