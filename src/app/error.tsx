"use client";

import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-20 min-[400px]:px-5 sm:px-8 lg:px-12 lg:py-32">
      <ErrorState
        description="Сторінка не завантажилася. Спробуйте ще раз — ваші відповіді збережено."
        action={
          <Button size="lg" onClick={reset}>
            Спробувати ще раз
          </Button>
        }
      />
    </main>
  );
}
