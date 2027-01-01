import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/lib/og/card";
import { getPublicSiteSettings } from "@/server/services/settings";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt =
  "Chibueze Maxwell — AI Engineer & Entrepreneur. Work, research and writing.";

// The home page's preview carries the owner's photo, so a search for their
// name or a shared link shows their face, not only the logo. Site settings
// come from the cached public read, so most requests never reach the
// database; if anything fails, the static logo card is served instead.
export const dynamic = "force-dynamic";

async function staticCard() {
  const image = await readFile(join(process.cwd(), "public/og-default.png"));
  return new Response(image, { headers: { "Content-Type": contentType } });
}

export default async function Image() {
  try {
    const settings = await getPublicSiteSettings();
    const photo = settings.aboutImage?.url ?? settings.heroImage?.url;
    if (!photo) return await staticCard();
    return await renderOgCard({
      eyebrow: "Work / Research / Writing",
      title: settings.siteName,
      description: "AI Engineer & Entrepreneur",
      coverUrl: photo,
    });
  } catch {
    return staticCard();
  }
}
