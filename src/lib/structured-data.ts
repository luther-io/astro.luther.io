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

/** A post's publish date as `YYYY-MM-DD`; posts aren't tracked for edits, so it's also the modified date. */
export function postDatesLd(publishDate: Date): { datePublished: string; dateModified: string } {
  const day = new Date(publishDate).toISOString().split("T")[0];
  return { datePublished: day, dateModified: day };
}
