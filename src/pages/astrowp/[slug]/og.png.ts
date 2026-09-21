import { ogImageResponse } from "../../../lib/og";
import { stripHtml } from "../../../lib/content-utils";
import type { WPContent } from "../../../lib/wp-types";
import { fetchAllWPContent } from "../../../lib/wp-types";

interface Props {
  params: { slug: string };
  props: { content: WPContent };
}

export function GET({ props }: Props): Promise<Response> {
  const { content } = props;
  return ogImageResponse({
    title: content.title.rendered,
    description: stripHtml(content.excerpt.rendered).slice(0, 100),
    category: "AstroWP",
  });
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
