import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { hexToRgba } from "../theme";

interface DarkCanvasBackgroundProps {
  accentColor?: string;
}

export const DarkCanvasBackground: React.FC<DarkCanvasBackgroundProps> = ({
  accentColor = "#00F5D4",
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;

  const gridDriftY = (frame * 1.1) % 64;
  const grainSeed = Math.floor(frame / 2) % 64;

  // Orbital bokeh light orbs
  const orb1X = width * 0.22 + Math.sin(frame * 0.015) * 90;
  const orb1Y = height * 0.25 + Math.cos(frame * 0.012) * 70;
  const orb2X = width * 0.78 + Math.cos(frame * 0.013) * 100;
  const orb2Y = height * 0.72 + Math.sin(frame * 0.016) * 80;
  const orb3X = width * 0.5 + Math.sin(frame * 0.01) * 120;
  const orb3Y = height * 0.48 + Math.cos(frame * 0.014) * 60;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#07090E",
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Deep obsidian radial vignette */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 42%, ${hexToRgba(
            accentColor,
            0.09
          )} 0%, rgba(12, 18, 32, 0.55) 45%, rgba(7, 9, 14, 0.98) 85%)`,
        }}
      />

      {/* Floating ambient bokeh light orbs */}
      <div
        style={{
          position: "absolute",
          left: orb1X - 240,
          top: orb1Y - 240,
          width: 480,
          height: 480,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${hexToRgba(
            accentColor,
            0.16
          )} 0%, transparent 70%)`,
          filter: "blur(48px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: orb2X - 280,
          top: orb2Y - 280,
          width: 560,
          height: 560,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${hexToRgba(
            accentColor,
            0.12
          )} 0%, rgba(255, 183, 3, 0.05) 45%, transparent 72%)`,
          filter: "blur(56px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: orb3X - 200,
          top: orb3Y - 200,
          width: 400,
          height: 400,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(56, 189, 248, 0.08) 0%, transparent 70%)",
          filter: "blur(40px)",
        }}
      />

      {/* 3D-perspective drifting cyber-grid floor */}
      <div
        style={{
          position: "absolute",
          left: -width * 0.25,
          right: -width * 0.25,
          bottom: isPortrait ? -120 : -80,
          height: isPortrait ? height * 0.52 : height * 0.58,
          transformOrigin: "center bottom",
          transform: "perspective(900px) rotateX(62deg) translateZ(0)",
          willChange: "transform, opacity",
          opacity: 0.22,
          maskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 40%, rgba(0,0,0,1) 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 40%, rgba(0,0,0,1) 100%)",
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

      {/* Subtle scanlines */}
      <AbsoluteFill
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 4px)",
          opacity: 0.45,
        }}
      />

      {/* Subtle film-grain overlay */}
      <svg
        width={width}
        height={height}
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.045,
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
        <rect width={width} height={height} filter="url(#film-grain)" />
      </svg>
    </AbsoluteFill>
  );
};
