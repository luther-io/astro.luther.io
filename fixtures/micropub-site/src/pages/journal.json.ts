import { getCollection } from "astro:content";

export async function GET(): Promise<Response> {
  const posts = await getCollection("journal");
  return Response.json(posts.map(({ id, data }) => ({ id, data })));
}
