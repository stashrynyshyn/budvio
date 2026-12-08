import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { WhatsIncluded } from "@/components/home/WhatsIncluded";
import { PhotoBand } from "@/components/home/PhotoBand";
import { DemoResult } from "@/components/home/DemoResult";
import { Faq } from "@/components/home/Faq";
import { FinalCta } from "@/components/home/FinalCta";

export default function HomePage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <PhotoBand />
      <WhatsIncluded />
      <DemoResult />
      <Faq />
      <FinalCta />
    </>
  );
}
