import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CheckCircle2 } from "lucide-react";
import type { SplitComparisonScene as SplitComparisonSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface SplitComparisonSceneProps {
  scene: SplitComparisonSceneType;
}

export const SplitComparisonScene: React.FC<SplitComparisonSceneProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerSpring = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 120, mass: 0.9 },
  });

  return (
    <AbsoluteFill
      style={{
        padding: "72px 120px 130px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Title */}
      <div
        style={{
          marginBottom: 32,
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
          REGIME COMPARISON
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 48,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Table Card */}
      <div
        style={{
          ...CARD_STYLE,
          flex: 1,
          padding: "36px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {/* Column Headers */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.3fr 1fr 1fr",
            gap: 20,
            paddingBottom: 18,
            borderBottom: `1px solid ${COLORS.cardBorder}`,
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 18,
              color: COLORS.textMuted,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            METRIC
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: 30,
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.left_header}
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: 30,
              color: COLORS.textPrimary,
              textAlign: "center",
            }}
          >
            {scene.right_header}
          </div>
        </div>

        {/* Staggered Rows */}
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
              config: { damping: 16, stiffness: 135, mass: 0.8 },
            });

            const opacity = interpolate(rowSpring, [0, 1], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const translateY = interpolate(rowSpring, [0, 1], [22, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });

            const leftWins = row.winner === "left";
            const rightWins = row.winner === "right";

            return (
              <div
                key={`row-${idx}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.3fr 1fr 1fr",
                  gap: 20,
                  alignItems: "center",
                  opacity,
                  transform: `translateY(${translateY}px)`,
                }}
              >
                {/* Metric Name */}
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 700,
                    fontSize: 26,
                    color: COLORS.textSecondary,
                    padding: "20px 12px",
                  }}
                >
                  {row.metric}
                </div>

                {/* Left Value Cell */}
                <div
                  style={{
                    backgroundColor: leftWins
                      ? hexToRgba(COLORS.cyan, 0.1)
                      : COLORS.cardSurfaceElevated,
                    border: `1px solid ${
                      leftWins ? hexToRgba(COLORS.cyan, 0.55) : COLORS.cardBorder
                    }`,
                    boxShadow: leftWins
                      ? `0 0 28px ${hexToRgba(COLORS.cyan, 0.18)}`
                      : "none",
                    borderRadius: 14,
                    padding: "20px 24px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 30,
                      color: leftWins ? COLORS.cyan : COLORS.textPrimary,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {row.left_val}
                  </span>
                  {leftWins && <CheckCircle2 size={22} color={COLORS.cyan} />}
                </div>

                {/* Right Value Cell */}
                <div
                  style={{
                    backgroundColor: rightWins
                      ? hexToRgba(COLORS.cyan, 0.1)
                      : COLORS.cardSurfaceElevated,
                    border: `1px solid ${
                      rightWins ? hexToRgba(COLORS.cyan, 0.55) : COLORS.cardBorder
                    }`,
                    boxShadow: rightWins
                      ? `0 0 28px ${hexToRgba(COLORS.cyan, 0.18)}`
                      : "none",
                    borderRadius: 14,
                    padding: "20px 24px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 30,
                      color: rightWins ? COLORS.cyan : COLORS.textPrimary,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {row.right_val}
                  </span>
                  {rightWins && <CheckCircle2 size={22} color={COLORS.cyan} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
