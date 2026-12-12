import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { VisualTheme } from "../types/storyboard";
import { FONTS, getThemePalette, hexToRgba } from "../theme";

interface DarkCanvasBackgroundProps {
  accentColor?: string;
  visualTheme?: VisualTheme;
}

export const DarkCanvasBackground: React.FC<DarkCanvasBackgroundProps> = ({
  accentColor = "#2563EB",
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, accentColor);

  // Layer 1 (far): continuous dot-matrix & coordinate grid drift
  const dotDriftX = (frame * 0.45) % 48;
  const dotDriftY = (frame * 0.7) % 48;

  // Layer 2 (mid): 0.4x parallax geometric HUD vectors & reticles
  const midParallaxX = Math.sin(frame * 0.015) * 26 * 0.4;
  const midParallaxY = ((frame * 0.4) % height) - height * 0.5;
  const reticleRot = (frame * 0.35) % 360;

  // Fast GPU-friendly radial glow drift (zero CSS blur)
  const orb1X = width * 0.25 + Math.sin(frame * 0.02) * 70;
  const orb1Y = height * 0.26 + Math.cos(frame * 0.015) * 60;
  const orb2X = width * 0.76 + Math.cos(frame * 0.018) * 80;
  const orb2Y = height * 0.7 + Math.sin(frame * 0.02) * 65;

  // Live timecode ticker
  const totalSec = Math.floor(frame / Math.max(1, fps));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  const remFrames = String(frame % Math.max(1, fps)).padStart(2, "0");
  const timecode = `TC ${mins}:${secs}:${remFrames}`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Topic-matched ambient radial glow (no CSS blur) */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${orb1X}px ${orb1Y}px, ${hexToRgba(
            palette.accent,
            palette.isLight ? 0.08 : 0.16
          )} 0%, transparent 48%), radial-gradient(circle at ${orb2X}px ${orb2Y}px, ${hexToRgba(
            palette.accent,
            palette.isLight ? 0.05 : 0.1
          )} 0%, transparent 52%)`,
          transform: "translate3d(0,0,0)",
          willChange: "transform, opacity",
        }}
      />

      {/* Layer 1 (Far): Drifting SVG Dot-Matrix & Coordinate Grid */}
      <AbsoluteFill
        style={{
          opacity: visualTheme === "kinetic_brutalist" ? 0.18 : 0.42,
          transform: `translate3d(${dotDriftX}px, ${dotDriftY}px, 0)`,
          willChange: "transform",
        }}
      >
        <svg width={width + 96} height={height + 96} style={{ marginLeft: -48, marginTop: -48 }}>
          <defs>
            <pattern
              id="vox-dot-matrix"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1.4" fill={palette.accent} fillOpacity={palette.isLight ? "0.25" : "0.35"} />
              <path
                d="M 48 0 L 0 0 0 48"
                fill="none"
                stroke={palette.isLight ? "rgba(20,20,19,0.06)" : "rgba(255,255,255,0.035)"}
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#vox-dot-matrix)" />
        </svg>
      </AbsoluteFill>

      {/* Layer 2 (Mid): 0.4x Parallax Vector Lines & HUD Reticles */}
      <AbsoluteFill
        style={{
          transform: `translate3d(${midParallaxX}px, 0, 0)`,
          willChange: "transform",
        }}
      >
        <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
          {/* Vertical editorial guide rails */}
          <line
            x1={isPortrait ? 44 : 96}
            y1={0}
            x2={isPortrait ? 44 : 96}
            y2={height}
            stroke={hexToRgba(accentColor, 0.16)}
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          <line
            x1={width - (isPortrait ? 44 : 96)}
            y1={0}
            x2={width - (isPortrait ? 44 : 96)}
            y2={height}
            stroke={hexToRgba(accentColor, 0.16)}
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          {/* Horizontal parallax sweep line */}
          <line
            x1={0}
            y1={(height * 0.5 + midParallaxY * 0.35 + height) % height}
            x2={width}
            y2={(height * 0.5 + midParallaxY * 0.35 + height) % height}
            stroke={hexToRgba(accentColor, 0.12)}
            strokeWidth="1"
          />
          {/* Rotating geometric HUD reticle */}
          <g
            transform={`translate(${width * 0.85}, ${height * 0.22}) rotate(${reticleRot})`}
            opacity="0.22"
          >
            <circle cx="0" cy="0" r="64" fill="none" stroke={accentColor} strokeWidth="1.2" strokeDasharray="10 8" />
            <circle cx="0" cy="0" r="36" fill="none" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.4" />
            <line x1="-80" y1="0" x2="-46" y2="0" stroke={accentColor} strokeWidth="1.4" />
            <line x1="46" y1="0" x2="80" y2="0" stroke={accentColor} strokeWidth="1.4" />
            <line x1="0" y1="-80" x2="0" y2="-46" stroke={accentColor} strokeWidth="1.4" />
            <line x1="0" y1="46" x2="0" y2="80" stroke={accentColor} strokeWidth="1.4" />
          </g>
        </svg>
      </AbsoluteFill>

      {/* Corner Registration Crosshairs & Frame/Timecode Ticker */}
      <div
        style={{
          position: "absolute",
          top: isPortrait ? 38 : 24,
          left: isPortrait ? 38 : 36,
          right: isPortrait ? 38 : 36,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: FONTS.mono,
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: "0.1em",
          color: palette.isLight ? "rgba(17,17,17,0.36)" : "rgba(255,255,255,0.34)",
        }}
      >
        <span>+ REC // {timecode}</span>
        <span>F{String(frame).padStart(4, "0")} +</span>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: isPortrait ? 38 : 24,
          left: isPortrait ? 38 : 36,
          right: isPortrait ? 38 : 36,
          display: "flex",
          justifyContent: "space-between",
          fontFamily: FONTS.mono,
          fontSize: 13,
          fontWeight: 700,
          color: palette.isLight ? "rgba(17,17,17,0.30)" : "rgba(255,255,255,0.28)",
        }}
      >
        <span>+</span>
        <span>+</span>
      </div>
    </AbsoluteFill>
  );
};
