import type React from "react";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";

const inter = loadInter("normal", {
  weights: ["500", "700", "800"],
  subsets: ["latin"],
});

const jetbrainsMono = loadJetBrainsMono("normal", {
  weights: ["500", "700"],
  subsets: ["latin"],
});

export const FONTS = {
  sans: inter.fontFamily,
  mono: jetbrainsMono.fontFamily,
} as const;

export const COLORS = {
  bgObsidian: "#090B10",
  cardSurface: "#111622",
  cardSurfaceElevated: "#161D2D",
  cardBorder: "rgba(255, 255, 255, 0.08)",
  cardInnerHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
  cyan: "#00F5D4",
  crimson: "#FF4D6D",
  gold: "#FFB703",
  textPrimary: "#F8FAFC",
  textSecondary: "#94A3B8",
  textMuted: "#64748B",
} as const;

export const CARD_STYLE: React.CSSProperties = {
  backgroundColor: COLORS.cardSurface,
  border: `1px solid ${COLORS.cardBorder}`,
  boxShadow: `${COLORS.cardInnerHighlight}, 0 24px 64px rgba(0, 0, 0, 0.55)`,
  borderRadius: 20,
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
