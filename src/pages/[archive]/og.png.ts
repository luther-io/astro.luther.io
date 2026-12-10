import { getFeedItems } from "../../lib/feed";
import { ogImageResponse } from "../../lib/og";
import type { Section } from "../../shared/sections";
import { archives } from "../../shared/sections";

export async function getStaticPaths(): Promise<
  { params: { archive: string }; props: { section: Section; count: number } }[]
> {
  const items = await getFeedItems();
  return Object.entries(archives).map(([kind, section]) => ({
    params: { archive: section.path.slice(1, -1) },
    props: { section, count: items.filter((item) => item.kind === kind).length },
  }));
}

export function GET({ props }: { props: { section: Section; count: number } }): Promise<Response> {
  const { section, count } = props;
  return ogImageResponse({
    title: section.heading,
    description: section.blurb,
    category: section.cardKicker,
    count: { value: count, label: section.countLabel ?? section.heading },
    tone: "book",
  });
}
