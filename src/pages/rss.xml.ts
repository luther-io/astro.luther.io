import type { APIContext } from "astro";
import rss from "@astrojs/rss";
import { getRssItems } from "../lib/rss";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  return rss({
    title: "EarthBound Misfit",
    description: "Thoughts on AI, Agentic Engineering, and other random things by Vidyut Luther.",
    site,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    items: await getRssItems("all"),
    customData: `<language>en-us</language><atom:link href="${new URL("rss.xml", site)}" rel="self" type="application/rss+xml"/>`,
  });
}
