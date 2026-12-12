import type React from "react";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import type { VisualTheme } from "./types/storyboard";

const inter = loadInter("normal", {
  weights: ["500", "600", "700", "800", "900"],
  subsets: ["latin"],
});

loadInter("italic", {
  weights: ["500", "600", "800"],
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

export interface ThemePalette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  isLight: boolean;
  fontHeading: string;
  accent: string;
}

export function getThemePalette(
  visualTheme: VisualTheme | undefined,
  accentColor: string
): ThemePalette {
  switch (visualTheme) {
    case "tactile_studio":
      return {
        bg: "#F4F4F6",
        surface: "#FFFFFF",
        surfaceAlt: "#EFEFF2",
        textPrimary: "#1D1D1F",
        textSecondary: "#52525B",
        border: "rgba(0, 0, 0, 0.08)",
        isLight: true,
        fontHeading: FONTS.sans,
        accent: accentColor,
      };
    case "archival_editorial":
      return {
        bg: "#F4EFE6",
        surface: "#EAE2D3",
        surfaceAlt: "#E2D8C5",
        textPrimary: "#141413",
        textSecondary: "#4A463F",
        border: "rgba(20, 20, 19, 0.22)",
        isLight: true,
        fontHeading: "'Georgia', 'Times New Roman', serif",
        accent: accentColor === "#2563EB" ? "#B91C1C" : accentColor,
      };
    case "kinetic_brutalist":
      return {
        bg: "#000000",
        surface: "#080808",
        surfaceAlt: "#111111",
        textPrimary: "#FFFFFF",
        textSecondary: "#CBD5E1",
        border: "rgba(255, 255, 255, 0.25)",
        isLight: false,
        fontHeading: FONTS.sans,
        accent: accentColor,
      };
    case "terminal_hud":
      return {
        bg: "#090D16",
        surface: "#0F1624",
        surfaceAlt: "#141D2F",
        textPrimary: "#F8FAFC",
        textSecondary: "#94A3B8",
        border: "rgba(0, 245, 212, 0.35)",
        isLight: false,
        fontHeading: FONTS.mono,
        accent: accentColor,
      };
    case "broadcast_doc":
    default:
      return {
        bg: "#0B0B0B",
        surface: "#13161F",
        surfaceAlt: "#0D1017",
        textPrimary: "#F8FAFC",
        textSecondary: "#CBD5E1",
        border: "rgba(255, 255, 255, 0.14)",
        isLight: false,
        fontHeading: FONTS.sans,
        accent: accentColor,
      };
  }
}
