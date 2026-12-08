import type { Metadata } from "next";
import { EstimateView } from "@/components/estimate/EstimateView";
import { EstimatePageClient } from "@/components/estimate/EstimatePageClient";
import { SAMPLE_ESTIMATE_ID, sampleEstimate } from "@/lib/sample";

export const metadata: Metadata = {
  title: "Результат розрахунку",
  robots: { index: false },
};

export default async function EstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === SAMPLE_ESTIMATE_ID) return <EstimateView estimate={sampleEstimate()} isSample />;
  return <EstimatePageClient id={id} />;
}
