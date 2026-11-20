import { getCollection, type CollectionEntry } from "astro:content";
import { ogImageResponse } from "../../../lib/og";
import { formatDate, getReadingTime } from "../../../lib/content-utils";
import { assertUniqueArticleSlugs } from "../../../lib/feed";

type Props =
  | {
      params: { slug: string };
      props: { source: "local"; post: CollectionEntry<"articles"> };
    }
  | {
      params: { slug: string };
      props: { source: "microblog"; post: CollectionEntry<"microblogPosts"> };
    };

export function GET({ props }: Props): Promise<Response> {
  if (props.source === "microblog") {
    const { post } = props;
    return ogImageResponse({
      title: post.data.title,
      description: post.data.hasTitle ? post.data.description : post.data.listExcerpt,
      category: post.data.hasTitle
        ? `Article · ${formatDate(post.data.publishDate)} · ${post.data.readMinutes} min read`
        : `Note · ${formatDate(post.data.publishDate)}`,
      titleSize: 56,
    });
  }

  const { post } = props;
  return ogImageResponse({
    title: post.data.title,
    description: post.data.description,
    category: `Article · ${formatDate(post.data.publishDate)} · ${getReadingTime(post.body ?? "")} min read`,
    titleSize: 56,
  });
}

export async function getStaticPaths() {
  const [articles, microblogPosts] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
  ]);

  assertUniqueArticleSlugs(
    articles.map((post) => post.id),
    microblogPosts.map((post) => post.id),
  );

  return [
    ...articles.map((post) => ({
      params: { slug: post.id },
      props: { source: "local" as const, post },
    })),
    ...microblogPosts.map((post) => ({
      params: { slug: post.id },
      props: { source: "microblog" as const, post },
    })),
  ];
}
