import React from "react";
import { AbsoluteFill, Img, spring, staticFile } from "remotion";
import type { MedallionItem } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME, readableTextOn, safeTextColor } from "../theme/studioTheme";

/** Continuity info for consecutive beats that reuse the same anchor/screen. */
export interface Continuity {
  /** Frames elapsed in the run before this beat started. */
  offset: number;
  /** Total frames of the whole run (all consecutive beats sharing the anchor). */
  total: number;
  /** True when this beat continues the previous beat's anchor (skip entrance animations). */
  isContinuation: boolean;
}

export const NO_CONTINUITY: Continuity = { offset: 0, total: 0, isContinuation: false };

/** Crisp spring lock-in (slightly under-damped, settles in ~8 frames). */
export function crispPop(fps: number, frame: number, delay = 0): number {
  return spring({
    fps,
    frame: Math.max(0, frame - delay),
    config: { damping: 20, stiffness: 240, mass: 0.6 },
  });
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function assetSrc(path?: string): string {
  return path ? staticFile(path.replace(/^\/+/, "")) : "";
}

export function initials(label: string): string {
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export const BADGE_PALETTE = ["#111111", "#0071E3", "#1D1D1F", "#C2410C"];

export function medallion(label: string, idx = 0, monogram = ""): MedallionItem {
  return {
    label,
    monogram: monogram || initials(label),
    bg_color: BADGE_PALETTE[idx % BADGE_PALETTE.length],
    icon_query: "",
    local_path: "",
  };
}

/** Subtle "+" crosshatch grid for technical/data beats. */
export const PlusGrid: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <svg width="100%" height="100%">
      <defs>
        <pattern id="insider-plus-grid" width="72" height="72" patternUnits="userSpaceOnUse">
          <path
            d="M 36 29 L 36 43 M 29 36 L 43 36"
            stroke={INSIDER_THEME.gridStroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#insider-plus-grid)" />
    </svg>
  </AbsoluteFill>
);

/** Circular floating entity badge with directional drop shadow (no border, no blur). */
export const FloatingBadge: React.FC<{
  item: MedallionItem;
  size: number;
  pop?: number;
  showLabel?: boolean;
}> = ({ item, size, pop = 1, showLabel = true }) => {
  const bg = item.bg_color || INSIDER_THEME.ink;
  const src = assetSrc(item.local_path);
  const isVectorLogo = Boolean(src && src.toLowerCase().includes(".svg"));
  const mono = item.monogram || initials(item.label);
  const monoSize =
    mono.length > 4 ? size * 0.2 : mono.length > 3 ? size * 0.24 : mono.length > 2 ? size * 0.28 : size * 0.36;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 24,
        opacity: pop >= 1 ? 1 : clamp01(0.55 + pop * 0.45),
        transform: `scale(${0.86 + 0.14 * pop})`,
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          backgroundColor: src ? "#FFFFFF" : bg,
          boxShadow: INSIDER_THEME.floatShadow,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: isVectorLogo ? Math.round(size * 0.22) : 0,
        }}
      >
        {src ? (
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: isVectorLogo ? "contain" : "cover",
            }}
          />
        ) : (
          <span
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 900,
              fontSize: Math.round(monoSize),
              letterSpacing: "-0.04em",
              color: readableTextOn(bg),
            }}
          >
            {mono}
          </span>
        )}
      </div>
      {showLabel && item.label ? (
        <span
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 700,
            fontSize: Math.max(26, Math.round(size * 0.12)),
            letterSpacing: "-0.02em",
            color: safeTextColor("light", "primary"),
          }}
        >
          {item.label}
        </span>
      ) : null}
    </div>
  );
};
