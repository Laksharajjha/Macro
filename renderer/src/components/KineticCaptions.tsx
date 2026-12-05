import React, { useMemo } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface KineticCaptionsProps {
  wordTimestamps: WordTimestamp[];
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
    return chunks.find((chunk) => {
      if (chunk.length === 0) return false;
      const start = chunk[0].start_ms;
      const end = chunk[chunk.length - 1].end_ms + 180;
      return currentMs >= start && currentMs <= end;
    });
  }, [chunks, currentMs]);

  if (!activeChunk || activeChunk.length === 0) {
    return null;
  }

  const chunkStartFrame = Math.round((activeChunk[0].start_ms / 1000) * fps);
  const localChunkFrame = Math.max(0, frame - chunkStartFrame);

  // Spring scale bounce: 0.85 -> 1.05 -> 1.0
  const popSpring = spring({
    fps,
    frame: localChunkFrame,
    config: { damping: 10, stiffness: 220, mass: 0.55 },
  });
  const chunkScale = 0.85 + 0.15 * popSpring;

  return (
    <div
      style={{
        position: "absolute",
        bottom: isPortrait ? 136 : 48,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        paddingLeft: 32,
        paddingRight: 32,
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
          gap: isPortrait ? 12 : 14,
          maxWidth: isPortrait ? "92%" : "82%",
          padding: isPortrait ? "14px 28px" : "12px 30px",
          borderRadius: 999,
          backgroundColor: "rgba(10, 14, 23, 0.92)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          boxShadow:
            "0 20px 48px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
          transform: `scale(${chunkScale}) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        {activeChunk.map((wt, idx) => {
          const isActive =
            currentMs >= wt.start_ms && currentMs <= wt.end_ms + 50;
          const isNeg = isNegativeToken(wt.word);
          const highlightColor = isNeg ? COLORS.crimson : COLORS.cyan;

          return (
            <span
              key={`${wt.start_ms}-${idx}`}
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: isPortrait ? 36 : 32,
                letterSpacing: "-0.015em",
                color: isActive ? highlightColor : COLORS.textPrimary,
                textShadow: isActive
                  ? `0 0 22px ${hexToRgba(highlightColor, 0.65)}`
                  : "0 2px 6px rgba(0,0,0,0.65)",
                transform: isActive ? "scale(1.06)" : "scale(1)",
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
