import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Crown, Zap } from "lucide-react";
import type { SplitVersusClashScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface SplitVersusClashProps {
  scene: SplitVersusClashScene;
}

export const SplitVersusClash: React.FC<SplitVersusClashProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const headerSpring = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 150, mass: 0.75 },
  });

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
      {/* Title */}
      <div
        style={{
          opacity: interpolate(headerSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(headerSpring, [0, 1], [20, 0])}px) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          HEAD-TO-HEAD CLASH
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 52,
            lineHeight: 1.12,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Clash Card */}
      <div
        style={{
          borderRadius: 24,
          backgroundColor: "#13161F",
          border: `1.5px solid ${hexToRgba(scene.accent_color, 0.35)}`,
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.72)",
          padding: isPortrait ? "34px 28px" : "36px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          willChange: "transform, opacity",
          transform: "translateZ(0)",
        }}
      >
        {/* Headers + VS Badge */}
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
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.left_header}
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              borderRadius: 999,
              backgroundColor: hexToRgba(scene.accent_color, 0.18),
              border: `1.5px solid ${scene.accent_color}`,
            }}
          >
            <Zap size={18} color={scene.accent_color} fill={scene.accent_color} />
            <span
              style={{
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 18,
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
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.right_header}
          </div>
        </div>

        {/* Rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {scene.rows.map((row, idx) => {
            const rowSpring = spring({
              fps,
              frame: Math.max(0, frame - (6 + idx * 7)),
              config: { damping: 15, stiffness: 160, mass: 0.7 },
            });
            const fillW = interpolate(rowSpring, [0, 1], [0, 100]);
            const leftWins = row.winner === "left";
            const rightWins = row.winner === "right";

            return (
              <div
                key={`row-${idx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  opacity: interpolate(rowSpring, [0, 1], [0, 1]),
                  transform: `translateY(${interpolate(rowSpring, [0, 1], [18, 0])}px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 20 : 18,
                    color: COLORS.textSecondary,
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
                  }}
                >
                  {[
                    { val: row.left_val, wins: leftWins },
                    { val: row.right_val, wins: rightWins },
                  ].map((cell, cIdx) => (
                    <div
                      key={cIdx}
                      style={{
                        position: "relative",
                        overflow: "hidden",
                        borderRadius: 16,
                        backgroundColor: "#0D1017",
                        border: `1.5px solid ${
                          cell.wins
                            ? hexToRgba(scene.accent_color, 0.75)
                            : "rgba(255,255,255,0.08)"
                        }`,
                        padding: isPortrait ? "24px 16px" : "22px 24px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: `${cell.wins ? fillW : fillW * 0.42}%`,
                          backgroundColor: cell.wins
                            ? hexToRgba(scene.accent_color, 0.2)
                            : "rgba(255,255,255,0.03)",
                        }}
                      />
                      {cell.wins && (
                        <Crown
                          size={22}
                          color={scene.accent_color}
                          fill={scene.accent_color}
                          style={{ position: "relative", zIndex: 1 }}
                        />
                      )}
                      <span
                        style={{
                          position: "relative",
                          zIndex: 1,
                          fontFamily: FONTS.mono,
                          fontWeight: 700,
                          fontSize: isPortrait ? 28 : 30,
                          color: cell.wins ? scene.accent_color : COLORS.textPrimary,
                        }}
                      >
                        {cell.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
