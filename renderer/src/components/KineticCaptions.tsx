import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface KineticCaptionsProps {
  wordTimestamps: WordTimestamp[];
  accentColor?: string;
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

  const popSpring = spring({
    fps,
    frame: localChunkFrame,
    config: { damping: 11, stiffness: 220, mass: 0.55 },
  });
  const chunkScale = 0.86 + 0.14 * popSpring;
  const chunkBounceY = interpolate(popSpring, [0, 1], [12, 0]);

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
          gap: isPortrait ? 10 : 12,
          maxWidth: isPortrait ? "94%" : "82%",
          padding: isPortrait ? "14px 24px" : "12px 28px",
          borderRadius: 24,
          backgroundColor: "rgba(11, 13, 20, 0.94)",
          border: `1.5px solid ${hexToRgba(accentColor, 0.35)}`,
          boxShadow: "0 18px 42px rgba(0, 0, 0, 0.85)",
          transform: `translate3d(0, ${chunkBounceY}px, 0) scale(${chunkScale})`,
          willChange: "transform, opacity",
        }}
      >
        {activeChunk.map((wt, idx) => {
          const isActive =
            currentMs >= wt.start_ms && currentMs <= wt.end_ms + 50;
          const isNeg = isNegativeToken(wt.word);
          const pillColor = isNeg ? COLORS.crimson : accentColor;

          const wordStartFrame = Math.round((wt.start_ms / 1000) * fps);
          const wordLocalFrame = Math.max(0, frame - wordStartFrame);
          const wordPop = isActive
            ? spring({
                fps,
                frame: wordLocalFrame,
                config: { damping: 10, stiffness: 260, mass: 0.5 },
              })
            : 0;
          const wordScale = isActive ? 1.0 + 0.12 * wordPop : 1.0;
          const wordLiftY = isActive ? -3 * wordPop : 0;

          return (
            <span
              key={`${wt.start_ms}-${idx}`}
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 900,
                fontSize: isPortrait ? 37 : 33,
                letterSpacing: "-0.015em",
                padding: isActive ? "4px 14px" : "4px 6px",
                borderRadius: 12,
                backgroundColor: isActive ? pillColor : "transparent",
                color: isActive ? "#0B0B0B" : COLORS.textPrimary,
                transform: `translate3d(0, ${wordLiftY}px, 0) scale(${wordScale})`,
                display: "inline-block",
                willChange: "transform",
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
