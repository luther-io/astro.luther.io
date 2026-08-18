import type { APIContext } from "astro";
import rss from "@astrojs/rss";
import { getWritingItems } from "../../lib/rss";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  return rss({
    title: "EarthBound Misfit — Articles",
    description: "Articles and projects by Vidyut Luther, without the linkblog.",
    site,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    items: await getWritingItems(),
    customData: `<language>en-us</language><atom:link href="${new URL("articles/rss.xml", site)}" rel="self" type="application/rss+xml"/>`,
  });
}
