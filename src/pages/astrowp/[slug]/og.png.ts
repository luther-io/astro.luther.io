import { generateOgImage } from "../../../lib/og";

interface WPPost {
  slug: string;
  title: {
    rendered: string;
  };
  excerpt: {
    rendered: string;
  };
}

interface AstroParams {
  params: {
    slug: string;
  };
}

export async function GET({ params }: AstroParams) {
  const { slug } = params;
  const WP_POST_URL = `${import.meta.env.PUBLIC_WP_API_URL}/posts?slug=${slug}`;

  const res = await fetch(WP_POST_URL);
  const [post] = (await res.json()) as WPPost[];

  if (!post) {
    return new Response("Post not found", { status: 404 });
  }

  const description = post.excerpt.rendered
    .replace(/<[^>]*>?/gm, "")
    .slice(0, 100);

  const buffer = await generateOgImage({
    title: post.title.rendered,
    description,
    category: "AstroWP",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}

export async function getStaticPaths() {
  const WP_API_URL = `${import.meta.env.PUBLIC_WP_API_URL}/posts`;
  const data = await fetch(WP_API_URL);
  const posts = (await data.json()) as WPPost[];
  return posts.map((post: WPPost) => ({
    params: { slug: post.slug },
  }));
}
