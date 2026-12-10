import { ogImageResponse } from "../../lib/og";
import { books } from "../../shared/sections";

export function GET(): Promise<Response> {
  return ogImageResponse({
    title: books.heading,
    description: books.blurb,
    category: books.cardKicker,
    tone: "book",
  });
}
