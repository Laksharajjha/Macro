import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Crown, Zap } from "lucide-react";
import type { SplitComparisonScene as SplitComparisonSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface SplitComparisonSceneProps {
  scene: SplitComparisonSceneType;
}

export const SplitComparisonScene: React.FC<SplitComparisonSceneProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const headerSpring = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 130, mass: 0.85 },
  });

  const vsSpring = spring({
    fps,
    frame: Math.max(0, frame - 6),
    config: { damping: 12, stiffness: 180, mass: 0.7 },
  });

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 140 : 72,
        paddingBottom: isPortrait ? 240 : 130,
        paddingLeft: isPortrait ? 44 : 120,
        paddingRight: isPortrait ? 44 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: isPortrait ? "center" : "flex-start",
      }}
    >
      <div
        style={{
          marginBottom: isPortrait ? 26 : 30,
          opacity: interpolate(headerSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(headerSpring, [0, 1], [18, 0])}px)`,
        }}
      >
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: COLORS.gold,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          REGIME CLASH
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 42 : 48,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      <div
        style={{
          ...CARD_STYLE,
          backgroundColor: "rgba(17, 22, 34, 0.90)",
          backdropFilter: "blur(14px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          flex: isPortrait ? "0 1 auto" : 1,
          padding: isPortrait ? "28px 24px" : "36px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
          position: "relative",
        }}
      >
        {/* Headers with central VS Lightning Badge */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            gap: isPortrait ? 12 : 24,
            paddingBottom: 18,
            borderBottom: `1px solid ${COLORS.cardBorder}`,
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 24 : 30,
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.left_header}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              padding: "8px 16px",
              borderRadius: 999,
              background: `linear-gradient(135deg, ${hexToRgba(
                COLORS.gold,
                0.22
              )}, ${hexToRgba(COLORS.crimson, 0.22)})`,
              border: `1px solid ${hexToRgba(COLORS.gold, 0.6)}`,
              boxShadow: `0 0 24px ${hexToRgba(COLORS.gold, 0.32)}`,
              transform: `scale(${interpolate(vsSpring, [0, 1], [0.5, 1])})`,
            }}
          >
            <Zap size={18} color={COLORS.gold} fill={COLORS.gold} />
            <span
              style={{
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 18,
                color: COLORS.gold,
              }}
            >
              VS
            </span>
          </div>

          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 24 : 30,
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.right_header}
          </div>
        </div>

        {/* Staggered VS Rows with Bar Fills & Winner Crown */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            justifyContent: "center",
            flex: 1,
          }}
        >
          {scene.rows.map((row, idx) => {
            const rowSpring = spring({
              fps,
              frame: Math.max(0, frame - (10 + idx * 10)),
              config: { damping: 15, stiffness: 140, mass: 0.8 },
            });

            const opacity = interpolate(rowSpring, [0, 1], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const translateY = interpolate(rowSpring, [0, 1], [22, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const fillWidth = interpolate(rowSpring, [0, 1], [0, 100], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });

            const leftWins = row.winner === "left";
            const rightWins = row.winner === "right";

            return (
              <div
                key={`row-${idx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  opacity,
                  transform: `translateY(${translateY}px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 16 : 18,
                    color: COLORS.textMuted,
                    textAlign: "center",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  {row.metric}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: isPortrait ? 12 : 20,
                  }}
                >
                  {/* Left Cell */}
                  <div
                    style={{
                      position: "relative",
                      overflow: "hidden",
                      backgroundColor: COLORS.cardSurfaceElevated,
                      border: `1px solid ${
                        leftWins
                          ? hexToRgba(COLORS.cyan, 0.65)
                          : COLORS.cardBorder
                      }`,
                      boxShadow: leftWins
                        ? `0 0 28px ${hexToRgba(COLORS.cyan, 0.2)}`
                        : "none",
                      borderRadius: 14,
                      padding: isPortrait ? "16px 14px" : "20px 24px",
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
                        width: `${leftWins ? fillWidth : fillWidth * 0.45}%`,
                        backgroundColor: leftWins
                          ? hexToRgba(COLORS.cyan, 0.14)
                          : "rgba(255, 255, 255, 0.03)",
                      }}
                    />
                    {leftWins && (
                      <Crown
                        size={isPortrait ? 20 : 24}
                        color={COLORS.gold}
                        fill={COLORS.gold}
                        style={{ position: "relative", zIndex: 1 }}
                      />
                    )}
                    <span
                      style={{
                        position: "relative",
                        zIndex: 1,
                        fontFamily: FONTS.mono,
                        fontWeight: 700,
                        fontSize: isPortrait ? 24 : 30,
                        color: leftWins ? COLORS.cyan : COLORS.textPrimary,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {row.left_val}
                    </span>
                  </div>

                  {/* Right Cell */}
                  <div
                    style={{
                      position: "relative",
                      overflow: "hidden",
                      backgroundColor: COLORS.cardSurfaceElevated,
                      border: `1px solid ${
                        rightWins
                          ? hexToRgba(COLORS.cyan, 0.65)
                          : COLORS.cardBorder
                      }`,
                      boxShadow: rightWins
                        ? `0 0 28px ${hexToRgba(COLORS.cyan, 0.2)}`
                        : "none",
                      borderRadius: 14,
                      padding: isPortrait ? "16px 14px" : "20px 24px",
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
                        width: `${rightWins ? fillWidth : fillWidth * 0.45}%`,
                        backgroundColor: rightWins
                          ? hexToRgba(COLORS.cyan, 0.14)
                          : "rgba(255, 255, 255, 0.03)",
                      }}
                    />
                    {rightWins && (
                      <Crown
                        size={isPortrait ? 20 : 24}
                        color={COLORS.gold}
                        fill={COLORS.gold}
                        style={{ position: "relative", zIndex: 1 }}
                      />
                    )}
                    <span
                      style={{
                        position: "relative",
                        zIndex: 1,
                        fontFamily: FONTS.mono,
                        fontWeight: 700,
                        fontSize: isPortrait ? 24 : 30,
                        color: rightWins ? COLORS.cyan : COLORS.textPrimary,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {row.right_val}
                    </span>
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
