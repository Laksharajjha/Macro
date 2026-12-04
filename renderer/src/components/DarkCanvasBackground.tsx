import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COLORS } from "../theme";

export const DarkCanvasBackground: React.FC = () => {
  const frame = useCurrentFrame();
  const driftX = (frame * 0.25) % 40;
  const driftY = (frame * 0.15) % 40;
  const grainSeed = Math.floor(frame / 2) % 64;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.bgObsidian,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Subtle ambient vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(22, 32, 54, 0.45) 0%, rgba(9, 11, 16, 0.95) 75%)",
        }}
      />

      {/* Animated SVG dot-grid */}
      <svg
        width="1920"
        height="1080"
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.14,
        }}
      >
        <defs>
          <pattern
            id="macro-dot-grid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${driftX}, ${driftY})`}
          >
            <circle cx="2" cy="2" r="1.35" fill="#94A3B8" />
          </pattern>
        </defs>
        <rect width="1920" height="1080" fill="url(#macro-dot-grid)" />
      </svg>

      {/* Subtle film-grain overlay */}
      <svg
        width="1920"
        height="1080"
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.04,
          mixBlendMode: "overlay",
        }}
      >
        <filter id="film-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            seed={grainSeed}
            stitchTiles="stitch"
          />
        </filter>
        <rect width="1920" height="1080" filter="url(#film-grain)" />
      </svg>
    </AbsoluteFill>
  );
};
