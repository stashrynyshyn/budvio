import { SiteHeader } from "@/components/layout/SiteHeader";

export default function CalculatorRouteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader showCta={false} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
    </>
  );
}
