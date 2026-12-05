import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { hexToRgba } from "../theme";

interface DarkCanvasBackgroundProps {
  accentColor?: string;
}

export const DarkCanvasBackground: React.FC<DarkCanvasBackgroundProps> = ({
  accentColor = "#2563EB",
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;

  const gridDriftY = (frame * 1.1) % 64;

  // Fast GPU-friendly radial glow position drift (zero CSS blur filters)
  const orb1X = width * 0.25 + Math.sin(frame * 0.02) * 70;
  const orb1Y = height * 0.28 + Math.cos(frame * 0.015) * 60;
  const orb2X = width * 0.75 + Math.cos(frame * 0.018) * 80;
  const orb2Y = height * 0.68 + Math.sin(frame * 0.02) * 65;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0B0B",
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Subtle topic-matched radial ambient glow */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${orb1X}px ${orb1Y}px, ${hexToRgba(
            accentColor,
            0.16
          )} 0%, transparent 48%), radial-gradient(circle at ${orb2X}px ${orb2Y}px, ${hexToRgba(
            accentColor,
            0.1
          )} 0%, transparent 52%)`,
          willChange: "transform, opacity",
          transform: "translateZ(0)",
        }}
      />

      {/* 3D-perspective drifting cyber-grid floor */}
      <div
        style={{
          position: "absolute",
          left: -width * 0.25,
          right: -width * 0.25,
          bottom: isPortrait ? -100 : -80,
          height: isPortrait ? height * 0.48 : height * 0.54,
          transformOrigin: "center bottom",
          transform: "perspective(900px) rotateX(62deg) translateZ(0)",
          willChange: "transform, opacity",
          opacity: 0.18,
          maskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,1) 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,1) 100%)",
        }}
      >
        <svg width="100%" height="100%">
          <defs>
            <pattern
              id="cyber-grid-floor"
              width="64"
              height="64"
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(0, ${gridDriftY})`}
            >
              <path
                d="M 64 0 L 0 0 0 64"
                fill="none"
                stroke={accentColor}
                strokeWidth="1.2"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#cyber-grid-floor)" />
        </svg>
      </div>

      {/* Crisp subtle scanlines */}
      <AbsoluteFill
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 4px)",
          opacity: 0.35,
        }}
      />
    </AbsoluteFill>
  );
};
