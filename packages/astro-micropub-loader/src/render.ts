import type { LoaderContext } from "astro/loaders";
import sanitizeHtml from "sanitize-html";

const youtubeHosts = ["www.youtube.com", "www.youtube-nocookie.com"];
const imageAttributes = ["src", "alt", "title", "width", "height"];
const options: sanitizeHtml.IOptions = {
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
          if (typeof value === "string" || typeof value === "number") attribs[key] = String(value);
        }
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

export async function renderPostBody(
  content: (string | { html: string })[],
  renderMarkdown: LoaderContext["renderMarkdown"],
): Promise<{ html: string }> {
  const fragments: string[] = [];
  for (const part of content) {
    fragments.push(typeof part === "string" ? (await renderMarkdown(part)).html : part.html);
  }
  return { html: sanitizeHtml(fragments.join("\n"), options) };
}
