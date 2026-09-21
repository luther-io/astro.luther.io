import { profileOgImageResponse } from "../lib/og";
import { home } from "../shared/sections";

export function GET(): Promise<Response> {
  return profileOgImageResponse({
    name: "Vidyut Luther",
    category: home.cardKicker,
    tagline: home.blurb,
  });
}
