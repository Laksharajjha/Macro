import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { RacingBarsScene as RacingBarsSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface RacingBarsSceneProps {
  scene: RacingBarsSceneType;
}

export const RacingBarsScene: React.FC<RacingBarsSceneProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const headerSpring = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 130, mass: 0.85 },
  });

  // Race progresses smoothly from frame 12 to 82% of scene duration
  const raceEnd = Math.max(36, Math.round(scene.duration_frames * 0.82));
  const raceProgress = interpolate(frame, [10, raceEnd], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  const maxOverall = useMemo(() => {
    const allVals = scene.items.flatMap((it) => [
      Math.abs(it.start_value),
      Math.abs(it.end_value),
    ]);
    return Math.max(1, ...allVals);
  }, [scene.items]);

  const computedItems = scene.items.map((item, origIdx) => {
    const currentValue = interpolate(
      raceProgress,
      [0, 1],
      [item.start_value, item.end_value]
    );
    return {
      ...item,
      origIdx,
      currentValue,
      barColor: item.color ?? scene.accent_color,
    };
  });

  // Rank descending so bars overtake each other mid-scene
  const ranked = [...computedItems].sort(
    (a, b) => b.currentValue - a.currentValue
  );
  const rankMap = new Map<string, number>();
  ranked.forEach((it, rankIdx) => {
    rankMap.set(`${it.ticker}-${it.origIdx}`, rankIdx);
  });

  const rowHeight = isPortrait ? 112 : 84;
  const rowGap = isPortrait ? 18 : 16;
  const rowPitch = rowHeight + rowGap;

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 140 : 72,
        paddingBottom: isPortrait ? 240 : 130,
        paddingLeft: isPortrait ? 48 : 120,
        paddingRight: isPortrait ? 48 : 120,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          marginBottom: 28,
          opacity: interpolate(headerSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(headerSpring, [0, 1], [18, 0])}px)`,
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
          LIVE LEADERBOARD RACE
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
        {scene.subtitle && (
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 21 : 23,
              color: COLORS.textSecondary,
              margin: "8px 0 0",
            }}
          >
            {scene.subtitle}
          </p>
        )}
      </div>

      <div
        style={{
          ...CARD_STYLE,
          backgroundColor: "rgba(17, 22, 34, 0.88)",
          backdropFilter: "blur(14px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          flex: 1,
          padding: isPortrait ? "32px 26px" : "36px 44px",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: computedItems.length * rowPitch,
          }}
        >
          {computedItems.map((item) => {
            const rank = rankMap.get(`${item.ticker}-${item.origIdx}`) ?? 0;
            const pct = Math.max(
              8,
              Math.min(100, (Math.abs(item.currentValue) / maxOverall) * 100)
            );
            const isLeader = rank === 0;

            return (
              <div
                key={`${item.ticker}-${item.origIdx}`}
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: rank * rowPitch,
                  height: rowHeight,
                  display: "flex",
                  alignItems: "center",
                  gap: isPortrait ? 14 : 20,
                  padding: "0 18px",
                  borderRadius: 16,
                  backgroundColor: isLeader
                    ? hexToRgba(item.barColor, 0.1)
                    : COLORS.cardSurfaceElevated,
                  border: `1px solid ${
                    isLeader
                      ? hexToRgba(item.barColor, 0.55)
                      : COLORS.cardBorder
                  }`,
                  boxShadow: isLeader
                    ? `0 0 28px ${hexToRgba(item.barColor, 0.2)}`
                    : "none",
                }}
              >
                {/* Rank + Ticker Badge */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    minWidth: isPortrait ? 130 : 170,
                  }}
                >
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 18,
                      color: isLeader ? item.barColor : COLORS.textMuted,
                      width: 24,
                    }}
                  >
                    #{rank + 1}
                  </span>
                  <div
                    style={{
                      padding: "6px 12px",
                      borderRadius: 8,
                      backgroundColor: hexToRgba(item.barColor, 0.16),
                      border: `1px solid ${hexToRgba(item.barColor, 0.4)}`,
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: isPortrait ? 17 : 18,
                      color: item.barColor,
                    }}
                  >
                    {item.ticker}
                  </div>
                </div>

                {/* Progress Bar Track */}
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontWeight: 700,
                      fontSize: isPortrait ? 19 : 20,
                      color: COLORS.textPrimary,
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: isPortrait ? 14 : 16,
                      borderRadius: 999,
                      backgroundColor: "rgba(255, 255, 255, 0.06)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: `linear-gradient(90deg, ${hexToRgba(
                          item.barColor,
                          0.55
                        )}, ${item.barColor})`,
                        boxShadow: `0 0 18px ${hexToRgba(item.barColor, 0.65)}`,
                      }}
                    />
                  </div>
                </div>

                {/* Live Value Counter */}
                <div
                  style={{
                    minWidth: isPortrait ? 110 : 140,
                    textAlign: "right",
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 24 : 28,
                    color: isLeader ? item.barColor : COLORS.textPrimary,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {Number.isInteger(item.end_value) &&
                  Number.isInteger(item.start_value)
                    ? Math.round(item.currentValue).toLocaleString("en-US")
                    : item.currentValue.toFixed(1)}
                  {scene.unit}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
