"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { Container } from "./Container";
import { Button } from "@/components/ui/button";
import { useCalculatorStore, useHydrated } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/#how", label: "Як це працює" },
  { href: "/#includes", label: "Що враховує" },
  { href: "/#sample", label: "Приклад" },
  { href: "/#faq", label: "Питання" },
];

interface SiteHeaderProps {
  /** Hide the "Розрахувати" button, e.g. inside the calculator. */
  showCta?: boolean;
}

export function SiteHeader({ showCta = true }: SiteHeaderProps) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const savedCount = useCalculatorStore((s) => Object.keys(s.estimates).length);
  const [open, setOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  // On the home page the hero owns the primary action; the header CTA steps back.
  const ctaVariant = pathname === "/" ? "secondary" : "primary";
  const links = [...NAV, ...(hydrated && savedCount > 0 ? [{ href: "/estimates", label: `Мої розрахунки (${savedCount})` }] : [])];

  React.useEffect(() => setOpen(false), [pathname]);
  React.useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-background/92 backdrop-blur-md supports-[backdrop-filter]:bg-background/80">
      <Container className="flex h-[68px] items-center justify-between gap-6">
        <Logo />
        <nav aria-label="Основна навігація" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-8">
            {links.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={pathname === item.href ? "page" : undefined}
                  className="relative inline-flex min-h-12 items-center text-[0.9375rem] text-ink/75 transition-colors hover:text-ink after:absolute after:inset-x-0 after:bottom-3 after:h-px after:origin-left after:scale-x-0 after:bg-ink after:transition-transform after:duration-300 after:ease-[var(--ease-out-soft)] hover:after:scale-x-100 aria-[current=page]:text-ink aria-[current=page]:after:scale-x-100"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {showCta && (
            <Button asChild size="md" variant={ctaVariant} className="hidden h-11 px-5 sm:inline-flex">
              <Link href="/calculator">Розрахувати бюджет</Link>
            </Button>
          )}
          <Button
            ref={buttonRef}
            variant="ghost"
            size="icon"
            className="-mr-2 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Закрити меню" : "Відкрити меню"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X aria-hidden strokeWidth={1.5} /> : <Menu aria-hidden strokeWidth={1.5} />}
          </Button>
        </div>
      </Container>

      <div
        id="mobile-menu"
        ref={panelRef}
        hidden={!open}
        className={cn("h-[calc(100dvh-68px)] overflow-y-auto border-t border-ink/10 bg-background lg:hidden")}
      >
        <Container className="flex min-h-full flex-col justify-between gap-10 pb-8 pt-6">
          <nav aria-label="Мобільна навігація">
            <ul className="flex flex-col">
              {links.map((item) => (
                <li key={item.href} className="border-b border-ink/10">
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-16 items-center font-display text-[2rem] font-[340] leading-tight tracking-[-0.02em] text-ink"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {showCta && (
            <Button asChild size="lg" className="w-full">
              <Link href="/calculator" onClick={() => setOpen(false)}>
                Розрахувати бюджет
              </Link>
            </Button>
          )}
        </Container>
      </div>
    </header>
  );
}
