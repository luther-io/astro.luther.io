import { getCollection } from "astro:content";
import type { CollectionEntry } from "astro:content";
import { decodeHtmlEntities } from "./microblog-api";
import { stripHtml } from "./content-utils";
import { presentPhotoFrame } from "./photo-exif";
import type { CmsPhotoExifView, CmsPhotoFrame } from "./photo-exif";

export { formatCaptureLocalWallClock, presentPhotoExif, presentPhotoFrame } from "./photo-exif";
export type { CmsPhotoExifView, CmsPhotoFrame };

export type CmsEntry = CollectionEntry<"cmsPosts">;
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const labels = {
  article: "Article",
  note: "Note",
  photo: "Photo",
  bookmark: "Bookmark",
  reply: "Reply",
} as const;

export interface CmsPostView {
  /** The post's own path on luther.io. Bookmarks have no page there; see `link`. */
  href: string;
  /** Where a reader goes from a list or feed: the bookmarked page for bookmarks, else `href`. */
  link: string;
  date: Date;
  displayDate: string;
  label: (typeof labels)[keyof typeof labels];
  target: string | undefined;
  photos: CmsPhotoFrame[];
  authoredTitle: string | undefined;
  title: string;
  bodyHtml: string;
  plainText: string;
  summary: string | undefined;
  description: string;
}

export function presentCmsPost(entry: CmsEntry): CmsPostView {
  const { data } = entry;
  const href = new URL(data.url[0]).pathname;
  const date = new Date(data.published[0]);
  const displayDate = dateFormat.format(date);
  const label = labels[data.kind];
  const target =
    data.kind === "bookmark"
      ? data["bookmark-of"]?.[0]
      : data.kind === "reply"
        ? data["in-reply-to"]?.[0]
        : undefined;
  const photos = (data.photo ?? []).map((photo): CmsPhotoFrame => {
    const rawUrl = typeof photo === "string" ? photo : photo.value;
    const alt = typeof photo === "string" ? "" : (photo.alt ?? "");
    return presentPhotoFrame(rawUrl, alt, data.media?.[rawUrl]);
  });
  const authoredTitle = data.name?.[0]?.trim();
  let title = authoredTitle;
  if (!title) {
    if (data.kind === "reply" && target) title = `Regarding ${target}`;
    else if (data.kind === "bookmark" && target) title = `Bookmarked ${target}`;
    else if (data.kind === "photo" && photos.length > 1)
      title = `${photos.length} photos · ${displayDate}`;
    else title = `${label} · ${displayDate}`;
  }
  const bodyHtml = entry.rendered?.html ?? "";
  const plainText = decodeHtmlEntities(
    stripHtml(bodyHtml.replace(/<(?:br\b|\/(?:p|li|div|blockquote|h[1-6])\b)/gi, " $&")),
  )
    .replace(/\s+/g, " ")
    .trim();
  const summary = data.summary?.[0]?.trim();
  const description = summary || plainText.slice(0, 240) || title;
  return {
    href,
    link: data.kind === "bookmark" && target ? target : href,
    date,
    displayDate,
    label,
    target,
    photos,
    authoredTitle,
    title,
    bodyHtml,
    plainText,
    summary,
    description,
  };
}

export async function cmsDetailPaths(): Promise<
  { params: { section: string; slug: string }; props: { entry: CmsEntry } }[]
> {
  // Bookmarks are shown in full on /bookmarks/ and link straight to the bookmarked page.
  const entries = (await getCollection("cmsPosts")).filter(
    (entry) => entry.data.kind !== "bookmark",
  );
  return entries.map((entry) => {
    const path = decodeURI(new URL(entry.data.url[0]).pathname).split("/").filter(Boolean);
    const slug = path.pop()!;
    return { params: { section: path.join("/"), slug }, props: { entry } };
  });
}
