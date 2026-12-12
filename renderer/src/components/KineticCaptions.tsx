import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";
import { readableTextOn, safeTextColor, STUDIO_THEME } from "../theme/studioTheme";

interface KineticCaptionsProps {
  wordTimestamps: WordTimestamp[];
  accentColor?: string;
  isLightCanvas?: boolean;
}

const NEGATIVE_KEYWORDS = new Set([
  "crash",
  "crashed",
  "drop",
  "dropped",
  "loss",
  "losses",
  "cut",
  "down",
  "collapse",
  "collapsed",
  "vanished",
  "shock",
  "inversion",
  "inverted",
  "default",
  "debt",
  "risk",
  "fail",
  "failed",
  "failure",
  "crisis",
  "slash",
  "slashed",
  "froze",
  "trough",
  "bear",
  "bearish",
]);

function isNegativeToken(word: string): boolean {
  const clean = word.toLowerCase().replace(/[^a-z0-9.-]/g, "");
  if (clean.startsWith("-") && clean.length > 1) {
    return true;
  }
  return NEGATIVE_KEYWORDS.has(clean);
}

export const KineticCaptions: React.FC<KineticCaptionsProps> = ({
  wordTimestamps,
  accentColor = COLORS.cyan,
  isLightCanvas = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const currentMs = (frame / fps) * 1000;

  const chunks = useMemo(() => {
    const out: WordTimestamp[][] = [];
    for (let i = 0; i < wordTimestamps.length; i += 3) {
      out.push(wordTimestamps.slice(i, i + 3));
    }
    return out;
  }, [wordTimestamps]);

  const activeChunk = useMemo(() => {
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (chunk.length === 0) continue;
      const start = chunk[0].start_ms;
      const nextChunk = chunks[i + 1];
      const rawEnd = chunk[chunk.length - 1].end_ms + 180;
      const end =
        nextChunk && nextChunk.length > 0
          ? Math.min(rawEnd, nextChunk[0].start_ms - 1)
          : rawEnd;
      if (currentMs >= start && currentMs <= end) {
        return chunk;
      }
    }
    return undefined;
  }, [chunks, currentMs]);

  if (!activeChunk || activeChunk.length === 0) {
    return null;
  }

  const effectiveAccent = isLightCanvas ? STUDIO_THEME.accentBlue : accentColor;

  return (
    <div
      style={{
        position: "absolute",
        bottom: isPortrait ? 140 : 48,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        paddingLeft: 28,
        paddingRight: 28,
        pointerEvents: "none",
        zIndex: 30,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: isPortrait ? 8 : 10,
          maxWidth: isPortrait ? "94%" : "82%",
          padding: isPortrait ? "14px 24px" : "12px 28px",
          borderRadius: 24,
          backgroundColor: isLightCanvas
            ? STUDIO_THEME.surfaceLight
            : "rgba(11, 13, 20, 0.94)",
          border: isLightCanvas
            ? STUDIO_THEME.surfaceLightBorder
            : `1.5px solid ${hexToRgba(effectiveAccent, 0.35)}`,
          boxShadow: isLightCanvas
            ? "0 16px 36px rgba(0, 0, 0, 0.10)"
            : "0 18px 42px rgba(0, 0, 0, 0.85)",
        }}
      >
        {activeChunk.map((wt, idx) => {
          const isActive =
            currentMs >= wt.start_ms && currentMs <= wt.end_ms + 40;
          const isNeg = isNegativeToken(wt.word);
          const pillColor = isNeg
            ? isLightCanvas
              ? STUDIO_THEME.accentCrimson
              : COLORS.crimson
            : effectiveAccent;

          const inactiveColor = safeTextColor(
            isLightCanvas ? "light" : "dark",
            "primary"
          );
          const activeTextColor = readableTextOn(pillColor);

          return (
            <span
              key={`${wt.start_ms}-${idx}`}
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: isPortrait ? 36 : 32,
                letterSpacing: "-0.02em",
                padding: "4px 12px",
                borderRadius: 12,
                backgroundColor: isActive ? pillColor : "transparent",
                color: isActive ? activeTextColor : inactiveColor,
                display: "inline-block",
              }}
            >
              {wt.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
