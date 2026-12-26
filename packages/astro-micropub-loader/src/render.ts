import type { LoaderContext } from "astro/loaders";
import sanitizeHtml from "sanitize-html";

export interface MicropubMediaVariant {
  url: string;
  width: number;
  height: number;
}

export interface MicropubMediaExif {
  make?: string | undefined;
  model?: string | undefined;
  lens?: string | undefined;
  focalLengthMm?: number | undefined;
  aperture?: number | undefined;
  shutterSpeed?: string | undefined;
  iso?: number | undefined;
  capturedAt?: string | undefined;
  tzOffset?: string | undefined;
}

export interface MicropubMediaLocation {
  city: string | null;
  region: string | null;
  country: string;
  countryCode: string;
  attribution: string;
}

export interface MicropubMediaAsset {
  url: string;
  width?: number | null | undefined;
  height?: number | null | undefined;
  variants?:
    | {
        "480"?: MicropubMediaVariant | undefined;
        "960"?: MicropubMediaVariant | undefined;
        "1200"?: MicropubMediaVariant | undefined;
        "1600"?: MicropubMediaVariant | undefined;
      }
    | undefined;
  exif?: MicropubMediaExif | null | undefined;
  location?: MicropubMediaLocation | null | undefined;
}

export function buildVariantSrcset(variants: MicropubMediaAsset["variants"]): string | undefined {
  if (!variants) return undefined;
  const uniqueByWidth = new Map<number, string>();
  for (const entry of Object.values(variants)) {
    if (entry && entry.width > 0 && !uniqueByWidth.has(entry.width)) {
      uniqueByWidth.set(entry.width, entry.url);
    }
  }
  if (uniqueByWidth.size === 0) return undefined;
  return [...uniqueByWidth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([width, url]) => `${url} ${width}w`)
    .join(", ");
}

const youtubeHosts = ["www.youtube.com", "www.youtube-nocookie.com"];
const imageAttributes = [
  "src",
  "srcset",
  "sizes",
  "alt",
  "title",
  "width",
  "height",
  "loading",
  "decoding",
];

function buildSanitizeOptions(
  mediaByUrl?: ReadonlyMap<string, MicropubMediaAsset>,
): sanitizeHtml.IOptions {
  return {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "iframe"],
    allowedAttributes: {
      a: ["href", "title"],
      img: imageAttributes,
      iframe: ["src", "title", "width", "height", "allowfullscreen", "loading"],
      code: ["class"],
      h1: ["id"],
      h2: ["id"],
      h3: ["id"],
      h4: ["id"],
      h5: ["id"],
      h6: ["id"],
    },
    allowProtocolRelative: false,
    transformTags: {
      img(tagName, attribs) {
        // Astro replaces Markdown image attributes with a JSON marker for configured image domains.
        // Restore the CMS URL before sanitization so media remains on its original host.
        const marker = attribs.__astro_image_;
        if (marker && !attribs.src) {
          let image: Record<string, unknown> | null;
          try {
            image = JSON.parse(marker);
          } catch {
            return { tagName, attribs };
          }
          for (const key of imageAttributes) {
            const value = image?.[key];
            if (typeof value === "string" || typeof value === "number")
              attribs[key] = String(value);
          }
        }

        const matched = attribs.src ? mediaByUrl?.get(attribs.src) : undefined;
        if (matched) {
          const preferred =
            matched.variants?.["960"]?.url ??
            matched.variants?.["1600"]?.url ??
            matched.variants?.["480"]?.url;
          if (preferred) attribs.src = preferred;
          const srcset = buildVariantSrcset(matched.variants);
          if (srcset) {
            attribs.srcset = srcset;
            attribs.sizes ??= "(max-width: 720px) calc(100vw - 40px), 680px";
          }
          if (matched.width && matched.height) {
            attribs.width ??= String(matched.width);
            attribs.height ??= String(matched.height);
          }
          attribs.loading ??= "lazy";
          attribs.decoding ??= "async";
        }
        return { tagName, attribs };
      },
    },
    allowedIframeHostnames: youtubeHosts,
    exclusiveFilter(frame) {
      if (frame.tag !== "iframe") return false;
      const url = URL.parse(frame.attribs.src ?? "");
      return (
        !url ||
        url.protocol !== "https:" ||
        url.username !== "" ||
        url.password !== "" ||
        url.port !== "" ||
        !youtubeHosts.includes(url.hostname) ||
        !/^\/embed\/[\w-]+$/.test(url.pathname)
      );
    },
  };
}

export async function renderPostBody(
  content: (string | { html: string })[],
  renderMarkdown: LoaderContext["renderMarkdown"],
  mediaByUrl?: ReadonlyMap<string, MicropubMediaAsset>,
): Promise<{ html: string }> {
  const fragments: string[] = [];
  for (const part of content) {
    fragments.push(typeof part === "string" ? (await renderMarkdown(part)).html : part.html);
  }
  return { html: sanitizeHtml(fragments.join("\n"), buildSanitizeOptions(mediaByUrl)) };
}
