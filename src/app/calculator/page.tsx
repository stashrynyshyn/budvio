import type { Metadata } from "next";
import { CalculatorWizard } from "@/components/calculator/CalculatorWizard";

export const metadata: Metadata = {
  title: "Калькулятор ремонту",
  description: "Чотири кроки, щоб дізнатися попередню вартість ремонту.",
};

export default function CalculatorPage() {
  return <CalculatorWizard />;
}
