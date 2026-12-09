import { defineCollection } from "astro:content";
import { micropubLoader } from "@luther-io/astro-micropub-loader";

export const collections = {
  journal: defineCollection({ loader: micropubLoader() }),
};
