import { getCollection, type CollectionEntry } from "astro:content";
import { linkOgImageResponse, ogImageResponse, photoOgImageResponse } from "../../../lib/og";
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
    if (post.data.kind === "photo" && post.data.photos.length > 0) {
      const count = post.data.photos.length;
      const countLabel = count === 1 ? "Photo" : `${count} Photos`;
      const isCaptionlessUntitled = !post.data.hasTitle && !post.data.plainText;

      return photoOgImageResponse({
        title: isCaptionlessUntitled ? formatDate(post.data.publishDate) : post.data.title,
        category: isCaptionlessUntitled
          ? countLabel
          : `${countLabel} · ${formatDate(post.data.publishDate)}`,
        description: isCaptionlessUntitled
          ? post.data.photos.find((photo) => Boolean(photo.alt))?.alt
          : post.data.hasTitle
            ? post.data.listExcerpt
            : undefined,
        photos: post.data.photos.map((photo) => photo.src),
      });
    }

    if (post.data.kind === "link" && post.data.reference) {
      const ref = post.data.reference;
      return linkOgImageResponse({
        title: post.data.title,
        description: post.data.summary ?? (post.data.hasTitle ? post.data.listExcerpt : undefined),
        category: `Link · ${formatDate(post.data.publishDate)} · ${ref.domain}`,
        sourceDomain: ref.domain,
        sourceAuthor: ref.author,
        sourceQuote: ref.title ?? ref.quoteText,
      });
    }

    return ogImageResponse({
      title: post.data.title,
      description: post.data.hasTitle ? post.data.description : post.data.listExcerpt,
      category:
        post.data.kind === "note"
          ? `Note · ${formatDate(post.data.publishDate)}`
          : `Article · ${formatDate(post.data.publishDate)} · ${post.data.readMinutes} min read`,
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
