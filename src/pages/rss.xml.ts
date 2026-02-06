import type { APIContext } from "astro";
import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

export async function GET(context: APIContext) {
  const articles = (await getCollection("articles")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );
  const projects = (await getCollection("projects")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );

  const allItems = [...articles, ...projects];

  const site = context.site ?? new URL("https://luther.io");
  return rss({
    title: `EarthBound Misfit`,
    description: `Earthbound Misfit. I`,
    site: site,
    xmlns: {
      atom: "http://www.w3.org/2005/Atom",
    },
    items: allItems.map((post) => ({
      title: post.data.title,
      pubDate: post.data.publishDate,
      description: post.data.description,
      link: `/${post.collection}/${post.slug}/`,
    })),
    customData: `<language>en-us</language><atom:link href="${new URL("rss.xml", site)}" rel="self" type="application/rss+xml"/>`,
  });
}
