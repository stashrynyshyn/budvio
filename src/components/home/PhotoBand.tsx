import Image from "next/image";
import { Container } from "@/components/layout/Container";
import { PHOTOS } from "@/content/photos";

/**
 * An editorial photo spread: one wide image, then a pair, offset on the grid.
 * Renders nothing until photos are added in src/content/photos.ts.
 */
export function PhotoBand() {
  if (!PHOTOS.length) return null;
  const [wide, ...rest] = PHOTOS;
  const pair = rest.slice(0, 2);
  return (
    <section aria-label="Інтер'єри" className="border-t border-ink/15 py-20 lg:py-28">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-y-10 lg:grid-cols-12 lg:gap-x-8">
        <figure className="lg:col-span-10 lg:col-start-2">
          <div className="relative aspect-[16/10] overflow-hidden bg-surface-2 sm:aspect-[21/10]">
            <Image src={wide.src} alt={wide.alt} fill sizes="(min-width:1024px) 1100px, 100vw" className="object-cover" style={{ objectPosition: wide.focus }} />
          </div>
          {wide.caption && <figcaption className="mt-3 text-small text-muted">{wide.caption}</figcaption>}
        </figure>
        {pair.map((p, i) => (
          <figure key={p.src} className={i === 0 ? "lg:col-span-5 lg:col-start-1" : "lg:col-span-4 lg:col-start-8 lg:mt-24"}>
            <div className="relative aspect-[4/5] overflow-hidden bg-surface-2">
              <Image src={p.src} alt={p.alt} fill sizes="(min-width:1024px) 520px, 100vw" className="object-cover" style={{ objectPosition: p.focus }} />
            </div>
            {p.caption && <figcaption className="mt-3 text-small text-muted">{p.caption}</figcaption>}
          </figure>
        ))}
      </Container>
    </section>
  );
}
