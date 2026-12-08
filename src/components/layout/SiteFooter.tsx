import Link from "next/link";
import { LogoMark } from "./Logo";
import { Container } from "./Container";
import { SAMPLE_ESTIMATE_ID } from "@/lib/sample";

const LINKS = [
  { href: "/calculator", label: "Калькулятор ремонту" },
  { href: `/estimate/${SAMPLE_ESTIMATE_ID}`, label: "Приклад кошторису" },
  { href: "/estimates", label: "Мої розрахунки" },
  { href: "/#how", label: "Як це працює" },
  { href: "/#includes", label: "Що враховує" },
  { href: "/#faq", label: "Запитання" },
];

/** The back cover: continues the dark closing section of the home page. */
export function SiteFooter() {
  return (
    <footer className="mt-auto overflow-hidden bg-primary text-on-primary">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-20 lg:grid-cols-12 lg:gap-x-8 lg:pt-28">
        <div className="flex flex-col gap-4 lg:col-span-4">
          <LogoMark className="size-8 text-on-primary" />
          <p className="max-w-[38ch] text-small text-on-primary/70">
            Попередня оцінка вартості ремонту квартир і будинків в Україні. Допомагає спланувати бюджет, але не
            замінює кошторис від підрядника.
          </p>
        </div>
        <nav aria-label="Посилання у футері" className="lg:col-span-6 lg:col-start-7">
          <ul className="grid grid-cols-1 border-t border-on-primary/15 min-[420px]:grid-cols-2">
            {LINKS.map((l) => (
              <li key={l.href} className="border-b border-on-primary/15">
                <Link
                  href={l.href}
                  className="flex min-h-14 items-center text-body text-on-primary/85 transition-colors hover:text-on-primary"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>

      <Container className="mt-16 lg:mt-24">
        <div className="flex flex-col gap-1 border-t border-on-primary/15 py-5 text-small text-on-primary/60 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Budvio</p>
          <p>Ціни робіт для Львова частково перевірені; решта цін — демонстраційні.</p>
        </div>
      </Container>

      {/* The wordmark at the width of the page, cut by its bottom edge. */}
      <Container className="h-[0.8em] text-[clamp(5.5rem,26.5vw,24rem)]">
        <p
          aria-hidden
          className="-ml-[0.04em] select-none font-display text-[1em] font-[300] leading-[0.9] tracking-[-0.055em] text-on-primary"
        >
          Budvio
        </p>
      </Container>
    </footer>
  );
}
