import { MapPinOff } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EmptyState } from "@/components/common/EmptyState";
import { PrimaryButton } from "@/components/common/PrimaryButton";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-20 min-[400px]:px-5 sm:px-8 lg:px-12 lg:py-32">
        <EmptyState
          icon={MapPinOff}
          title="Сторінку не знайдено"
          description="Можливо, посилання застаріло або в ньому помилка."
          action={<PrimaryButton href="/">На головну</PrimaryButton>}
        />
      </main>
      <SiteFooter />
    </>
  );
}
