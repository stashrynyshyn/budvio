import type { Metadata, Viewport } from "next";
import "@fontsource-variable/literata/opsz.css";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Budvio — бюджет ремонту до його початку",
    template: "%s — Budvio",
  },
  description:
    "Budvio рахує орієнтовну вартість ремонту квартири чи будинку: діапазон, розподіл на матеріали й роботи, резерв на непередбачене. Кілька хвилин, без реєстрації.",
};

export const viewport: Viewport = {
  themeColor: "#F1EEE6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-primary focus:px-5 focus:py-3 focus:text-on-primary"
        >
          Перейти до основного вмісту
        </a>
        {children}
      </body>
    </html>
  );
}
