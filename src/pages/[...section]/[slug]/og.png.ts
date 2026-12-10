import { cmsDetailPaths, presentCmsPost } from "../../../lib/cms-posts";
import type { CmsEntry } from "../../../lib/cms-posts";
import { linkOgImageResponse, ogImageResponse, photoOgImageResponse } from "../../../lib/og";

export const getStaticPaths = cmsDetailPaths;

export function GET({ props }: { props: { entry: CmsEntry } }): Promise<Response> {
  const post = presentCmsPost(props.entry);
  const card = {
    title: post.title,
    description: post.description === post.title ? undefined : post.description,
    category: `${post.label} · ${post.displayDate}`,
  };
  if (post.photos.length && props.entry.data.kind === "photo") {
    return photoOgImageResponse({
      title: post.authoredTitle ?? post.summary ?? post.description,
      description: `${post.photos.length === 1 ? "1 photo" : `${post.photos.length} photos`} · ${post.displayDate}`,
      category: post.label,
      photos: post.photos.map(({ src }) => src),
    });
  }
  if (post.target)
    return linkOgImageResponse({
      ...card,
      sourceDomain: new URL(post.target).hostname,
      kind: props.entry.data.kind === "bookmark" ? "bookmark" : "reply",
    });
  return ogImageResponse({ ...card, tone: "notes" });
}
