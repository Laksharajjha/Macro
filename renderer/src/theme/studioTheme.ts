import { FONTS } from "../theme";

export const STUDIO_THEME = {
  canvasBg: "#F5F5F7",
  canvasGradient: "radial-gradient(circle at 50% 28%, #FFFFFF 0%, #F5F5F7 65%, #EBEBEF 100%)",
  surfaceLight: "#FFFFFF",
  surfaceLightBorder: "1px solid rgba(0, 0, 0, 0.06)",
  surfaceLightShadow:
    "0 28px 56px rgba(0, 0, 0, 0.12), 0 8px 20px rgba(0, 0, 0, 0.06)",
  surfaceDark: "#141416",
  surfaceDarkBorder: "1px solid rgba(255, 255, 255, 0.08)",
  surfaceDarkShadow: "0 28px 56px rgba(0, 0, 0, 0.22)",
  textOnLightPrimary: "#1D1D1F",
  textOnLightSecondary: "#6E6E73",
  textOnDarkPrimary: "#F5F5F7",
  textOnDarkSecondary: "#A1A1A6",
  watermarkGray: "#86868B",
  accentBlue: "#0071E3",
  accentCrimson: "#D70015",
  accentEmerald: "#059669",
  accentAmber: "#D97706",
} as const;

export const APPLE_FONT_STACK = FONTS.sans;

/** InsiderForce-style pure white studio tokens (no card boxes, directional floating shadows). */
export const INSIDER_THEME = {
  canvas: "#FFFFFF",
  ink: "#111111",
  inkHeavy: "#000000",
  body: "#222222",
  slate: "#6E6E73",
  watermark: "#B0B0B5",
  accent: "#0071E3",
  marker: "#FFF1A8",
  gridStroke: "rgba(0, 0, 0, 0.09)",
  floatShadow: "18px 28px 54px rgba(0, 0, 0, 0.18)",
  floatShadowSoft: "10px 16px 32px rgba(0, 0, 0, 0.12)",
} as const;

/** Pick near-black or white text for a given solid background so text never vanishes. */
export function readableTextOn(hex: string): string {
  const clean = (hex || "").replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.6 ? "#111111" : "#FFFFFF";
}
