import type { APIContext } from "astro";
import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

export async function GET(context: APIContext) {
  const articles = await getCollection("articles");
  const projects = await getCollection("projects");

  const allItems = [...articles, ...projects];
  return rss({
    title: `Vid Luther's Corner of the Internet`,
    description: `Earthbound Misfit. I`,
    site: context.site,
    items: allItems.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/${post.collection}/${post.slug}/`,
    })),

    // (optional) inject custom xml
    customData: `<language>en-us</language>`,
  });
}
