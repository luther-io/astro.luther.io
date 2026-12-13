/** The site's author, as declared once by StructuredData.astro and referenced by `@id`. */
export function authorLd(site: string): Record<string, unknown> {
  return {
    "@type": "Person",
    "@id": new URL("#person", site).href,
    name: "Vidyut Luther",
    alternateName: ["Vid Luther", "Vid"],
    url: new URL("about/", site).href,
  };
}

export interface PostDatesLd {
  datePublished: string;
  dateModified: string;
}
