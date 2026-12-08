import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

type PrimaryButtonProps = Omit<ButtonProps, "variant" | "asChild"> & {
  /** Renders a link instead of a button. */
  href?: string;
  /** Shows a trailing arrow (off by default: the label says where it goes). */
  withArrow?: boolean;
};

/** The main call to action: large, high-contrast, 56 px tall. */
export function PrimaryButton({ href, withArrow = false, children, size = "lg", ...props }: PrimaryButtonProps) {
  const content = (
    <>
      {children}
      {withArrow && <ArrowRight aria-hidden />}
    </>
  );
  if (href) {
    return (
      <Button asChild variant="primary" size={size} {...props}>
        <Link href={href}>{content}</Link>
      </Button>
    );
  }
  return (
    <Button variant="primary" size={size} {...props}>
      {content}
    </Button>
  );
}
