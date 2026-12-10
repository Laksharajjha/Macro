import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Crown, Zap } from "lucide-react";
import type { SplitVersusClashScene, VisualTheme } from "../types/storyboard";
import { FONTS, getThemePalette, hexToRgba } from "../theme";

interface SplitVersusClashProps {
  scene: SplitVersusClashScene;
  visualTheme?: VisualTheme;
}

export const SplitVersusClash: React.FC<SplitVersusClashProps> = ({
  scene,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);
  const isSplitEdge =
    scene.layout_mode === "split_screen" ||
    scene.layout_mode === "full_bleed" ||
    visualTheme === "kinetic_brutalist";

  // 4-layer staggered entrance choreography (0, 3, 6, 9)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 190, mass: 0.7 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const slamSpring = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 10, stiffness: 220, mass: 0.75 } });
  const layer3 = spring({ fps, frame: Math.max(0, frame - 9), config: { damping: 14, stiffness: 180, mass: 0.75 } });

  const leftSlamX = interpolate(slamSpring, [0, 1], [-140, 0]);
  const rightSlamX = interpolate(slamSpring, [0, 1], [140, 0]);
  const vsPulse = 1 + Math.sin(frame * 0.25) * 0.08 + (slamSpring < 0.95 ? 0.16 : 0);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 120,
        paddingRight: isPortrait ? 48 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
      }}
    >
      {/* Layer 0 & 1: Category Pill + Title */}
      <div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
            opacity: layer0,
            transform: `translate3d(0, ${interpolate(layer0, [0, 1], [-16, 0])}px, 0)`,
          }}
        >
          HEAD-TO-HEAD CLASH
        </div>
        <h2
          style={{
            fontFamily: palette.fontHeading,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 52,
            lineHeight: 1.12,
            color: palette.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
            opacity: layer1,
            transform: `translate3d(0, ${interpolate(layer1, [0, 1], [22, 0])}px, 0)`,
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Layer 2 & 3: Clash Card (or Edge-to-Edge Split Screen) */}
      <div
        style={{
          borderRadius: isSplitEdge ? 0 : 24,
          backgroundColor: isSplitEdge ? "transparent" : palette.surface,
          border: isSplitEdge ? "none" : `1.5px solid ${hexToRgba(palette.accent, 0.35)}`,
          boxShadow: isSplitEdge ? "none" : "0 24px 64px rgba(0, 0, 0, 0.72)",
          padding: isSplitEdge ? "12px 0" : isPortrait ? "34px 28px" : "36px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          overflow: "hidden",
          opacity: interpolate(slamSpring, [0, 0.3, 1], [0, 1, 1]),
          transform: "translate3d(0, 0, 0)",
          willChange: "transform, opacity",
        }}
      >
        {/* Diagonal Striped SVG Pattern Definition */}
        <svg width="0" height="0" style={{ position: "absolute" }}>
          <defs>
            <pattern
              id="clash-stripe"
              width="12"
              height="12"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="6" height="12" fill={scene.accent_color} fillOpacity="0.88" />
              <rect x="6" width="6" height="12" fill={hexToRgba(scene.accent_color, 0.48)} />
            </pattern>
            <pattern
              id="clash-stripe-muted"
              width="12"
              height="12"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="6" height="12" fill="rgba(148,163,184,0.45)" />
              <rect x="6" width="6" height="12" fill="rgba(148,163,184,0.22)" />
            </pattern>
          </defs>
        </svg>

        {/* Opposite-Edge Slam Headers + Pulsing VS Emblem */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            gap: 14,
            alignItems: "center",
            paddingBottom: 18,
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 30 : 32,
              color: palette.textPrimary,
              textAlign: "center",
              padding: "12px 10px",
              borderRadius: 14,
              backgroundColor: "rgba(255,255,255,0.03)",
              transform: `translate3d(${leftSlamX}px, 0, 0)`,
            }}
          >
            {scene.left_header}
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "10px 18px",
              borderRadius: 999,
              backgroundColor: hexToRgba(scene.accent_color, 0.22),
              border: `2px solid ${scene.accent_color}`,
              transform: `scale(${vsPulse}) translate3d(0, 0, 0)`,
            }}
          >
            <Zap size={18} color={scene.accent_color} fill={scene.accent_color} />
            <span
              style={{
                fontFamily: FONTS.mono,
                fontWeight: 800,
                fontSize: 19,
                color: scene.accent_color,
              }}
            >
              VS
            </span>
          </div>

          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 30 : 32,
              color: palette.textPrimary,
              textAlign: "center",
              padding: "12px 10px",
              borderRadius: 14,
              backgroundColor: "rgba(255,255,255,0.03)",
              transform: `translate3d(${rightSlamX}px, 0, 0)`,
            }}
          >
            {scene.right_header}
          </div>
        </div>

        {/* Rows with Animated Striped Dominance Bars */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            opacity: layer3,
          }}
        >
          {scene.rows.map((row, idx) => {
            const rowSpring = spring({
              fps,
              frame: Math.max(0, frame - (9 + idx * 6)),
              config: { damping: 14, stiffness: 175, mass: 0.7 },
            });
            const fillPct = interpolate(rowSpring, [0, 1], [0, 100]);
            const leftWins = row.winner === "left";
            const rightWins = row.winner === "right";
            const leftBarPct = leftWins ? 78 : rightWins ? 32 : 50;
            const rightBarPct = rightWins ? 78 : leftWins ? 32 : 50;

            return (
              <div
                key={`row-${idx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  opacity: interpolate(rowSpring, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(rowSpring, [0, 1], [18, 0])}px, 0)`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 20 : 18,
                    color: palette.textSecondary,
                    textAlign: "center",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  {row.metric}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                    alignItems: "center",
                  }}
                >
                  {/* Left Side */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      padding: "14px 18px",
                      borderRadius: 14,
                      backgroundColor: leftWins
                        ? hexToRgba(scene.accent_color, 0.14)
                        : "#0D1017",
                      border: `1.5px solid ${
                        leftWins
                          ? hexToRgba(scene.accent_color, 0.65)
                          : "rgba(255,255,255,0.06)"
                      }`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontWeight: 700,
                          fontSize: isPortrait ? 32 : 28,
                          color: leftWins ? scene.accent_color : "#CBD5E1",
                        }}
                      >
                        {row.left_val}
                      </span>
                      {leftWins && <Crown size={22} color={scene.accent_color} />}
                    </div>
                    <svg width="100%" height="10" style={{ borderRadius: 999, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.06)" }}>
                      <rect
                        x="0"
                        y="0"
                        width={`${(leftBarPct * fillPct) / 100}%`}
                        height="10"
                        fill={leftWins ? "url(#clash-stripe)" : "url(#clash-stripe-muted)"}
                      />
                    </svg>
                  </div>

                  {/* Right Side */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      padding: "14px 18px",
                      borderRadius: 14,
                      backgroundColor: rightWins
                        ? hexToRgba(scene.accent_color, 0.14)
                        : "#0D1017",
                      border: `1.5px solid ${
                        rightWins
                          ? hexToRgba(scene.accent_color, 0.65)
                          : "rgba(255,255,255,0.06)"
                      }`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontWeight: 700,
                          fontSize: isPortrait ? 32 : 28,
                          color: rightWins ? scene.accent_color : "#CBD5E1",
                        }}
                      >
                        {row.right_val}
                      </span>
                      {rightWins && <Crown size={22} color={scene.accent_color} />}
                    </div>
                    <svg width="100%" height="10" style={{ borderRadius: 999, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.06)" }}>
                      <rect
                        x="0"
                        y="0"
                        width={`${(rightBarPct * fillPct) / 100}%`}
                        height="10"
                        fill={rightWins ? "url(#clash-stripe)" : "url(#clash-stripe-muted)"}
                      />
                    </svg>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
