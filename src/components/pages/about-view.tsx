import type { AboutPageContent } from "@/lib/validation/page";
import type { SiteImage } from "@/lib/validation/settings";

import { CvDownload, type CvInfo } from "@/components/cv-download";
import { SplitText } from "@/components/motion/split-text";
import { MediaImage } from "@/components/media-image";
import { PortraitReveal } from "@/components/motion/portrait-reveal";

import { Paragraphs } from "./paragraphs";

const SECTIONS = [
  { key: "bio", title: "Biography" },
  { key: "whatIBuild", title: "What I build" },
  { key: "howIThink", title: "How I think" },
  { key: "interests", title: "Areas of interest" },
  { key: "capabilities", title: "Capabilities" },
  { key: "direction", title: "Current direction" },
] as const satisfies readonly { key: keyof AboutPageContent; title: string }[];

export function AboutView({
  content,
  image,
  name,
  cv = null,
}: {
  content: AboutPageContent;
  image: SiteImage | null;
  name: string;
  cv?: CvInfo | null;
}) {
  return (
    <article>
      <header className="container-site pt-16 pb-20 md:pt-24 md:pb-28">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7 lg:pt-8">
            <p className="animate-rise index-label">
              <span aria-hidden="true" className="h-px w-6 bg-current" />
              <span>About</span>
            </p>
            <h1 className="text-display text-text mt-6 font-sans font-semibold">
              <SplitText text={name} baseDelay={80} />
            </h1>
            <div className="animate-rise mt-10" style={{ animationDelay: "200ms" }}>
              <Paragraphs
                text={content.intro}
                className="text-text space-y-5 font-serif text-xl leading-relaxed md:text-2xl"
              />
            </div>
            {cv ? (
              <CvDownload
                cv={cv}
                className="animate-rise mt-10 [animation-delay:300ms]"
              />
            ) : null}
          </div>

          <figure
            className="animate-rise lg:col-span-5"
            style={{ animationDelay: "250ms" }}
          >
            <div className="rounded-panel border-border bg-surface grain relative aspect-[5/6] overflow-hidden border md:aspect-[4/5]">
              {image ? (
                // Black and white at rest; the original colour follows the pointer.
                <PortraitReveal
                  reveal={
                    <MediaImage
                      src={image.url}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 40vw, 100vw"
                      loading="eager"
                      className="object-cover object-[50%_30%] md:object-center"
                    />
                  }
                >
                  <MediaImage
                    src={image.url}
                    alt={image.alt ?? `Portrait of ${name}`}
                    fill
                    sizes="(min-width: 1024px) 40vw, 100vw"
                    loading="eager"
                    className="object-cover object-[50%_30%] md:object-center"
                  />
                </PortraitReveal>
              ) : (
                <div aria-hidden="true" className="hero-wash h-full w-full" />
              )}
            </div>
            <figcaption className="text-text-muted mt-4 flex items-center justify-between font-mono text-[11px] tracking-[0.18em] uppercase">
              <span>{name}</span>
              <span aria-hidden="true" className="bg-accent-purple h-px w-10" />
            </figcaption>
          </figure>
        </div>
      </header>

      <div className="container-site">
        {SECTIONS.map((section, i) => (
          <section
            key={section.key}
            className="border-border reveal grid gap-6 border-t py-12 md:grid-cols-12 md:py-16"
          >
            <h2 className="index-label md:sticky md:top-28 md:col-span-4 md:self-start">
              <span>{String(i + 1).padStart(2, "0")}</span>
              <span>{section.title}</span>
            </h2>
            <Paragraphs
              text={content[section.key]}
              className="text-text space-y-5 font-serif text-lg leading-relaxed md:col-span-8 md:text-xl"
            />
          </section>
        ))}
      </div>
    </article>
  );
}
