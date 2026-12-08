/**
 * Design tokens for TS usage (chart colours, inline SVG). Keep in sync with
 * the @theme block in src/app/globals.css, which is the source of truth for CSS.
 */
import type { BudgetGroup } from "./types";

export const colors = {
  background: "#F1EEE6",
  surface: "#F8F6F1",
  stone: "#E6E1D6",
  primary: "#22241F",
  accent: "#7C9583",
  accentStrong: "#4A6653",
  accentSoft: "#DDE3D6",
  border: "#D9D3C7",
  borderStrong: "#AAA396",
  muted: "#5E5F57",
  umber: "#7A5033",
  warning: "#845416",
  danger: "#A8321F",
} as const;

/** Budget group colours. Always paired with a text label, never the only cue. */
export const groupColors: Record<BudgetGroup, string> = {
  materials: "#22241F",
  labour: "#4A6653",
  electrical: "#7C9583",
  plumbing: "#A7B09C",
  demolition: "#B9B2A4",
  additional: "#C4BCAB",
};

export const radii = { control: 4, card: 3, panel: 4 } as const;

/** Minimum interactive target height, px. */
export const targetSize = { min: 48, comfortable: 56 } as const;
