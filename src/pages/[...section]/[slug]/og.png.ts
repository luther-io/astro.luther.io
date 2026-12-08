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
    return photoOgImageResponse({ ...card, photos: post.photos.map(({ src }) => src) });
  }
  if (post.target)
    return linkOgImageResponse({ ...card, sourceDomain: new URL(post.target).hostname });
  return ogImageResponse(card);
}
