import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, readableTextOn, STUDIO_THEME } from "../theme/studioTheme";
import { appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS } from "../theme";

export interface ComparisonRowItem {
  metric: string;
  leftVal: string;
  rightVal: string;
  winner: "left" | "right" | "neutral";
}

interface AppleComparisonSplitProps {
  title: string;
  eyebrow?: string;
  leftHeader: string;
  rightHeader: string;
  rows: ComparisonRowItem[];
  accentColor?: string;
}

/**
 * Clean side-by-side or stacked Bento comparison cards (#FFFFFF vs #141416)
 * with smooth horizontal fill bars and crisp tabular metrics.
 */
export const AppleComparisonSplit: React.FC<AppleComparisonSplitProps> = ({
  title,
  eyebrow = "HEAD TO HEAD",
  leftHeader,
  rightHeader,
  rows,
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const leftP = appleSpring(fps, frame, 4);
  const rightP = appleSpring(fps, frame, 8);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 170 : 64,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 44 : 110,
        paddingRight: isPortrait ? 44 : 110,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: accentColor,
          }}
        >
          {eyebrow}
        </span>
        <MaskedLineReveal
          lines={[title]}
          fontSize={isPortrait ? 46 : 50}
          color={STUDIO_THEME.textOnLightPrimary}
        />
      </div>

      {/* Stacked (portrait) or Side-by-Side (landscape) Bento Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isPortrait ? "1fr" : "1fr 1fr",
          gap: 22,
          width: "100%",
        }}
      >
        {/* Left: Crisp White Bento Card */}
        <div
          style={{
            borderRadius: 32,
            backgroundColor: STUDIO_THEME.surfaceLight,
            border: STUDIO_THEME.surfaceLightBorder,
            boxShadow: STUDIO_THEME.surfaceLightShadow,
            padding: isPortrait ? "34px 30px" : "36px 34px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
            opacity: leftP,
            transform: `translate3d(0, ${interpolate(leftP, [0, 1], [24, 0])}px, 0)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                backgroundColor: accentColor,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: 20,
                color: readableTextOn(accentColor),
                flexShrink: 0,
              }}
            >
              {leftHeader.slice(0, 2).toUpperCase()}
            </div>
            <div
              style={{
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: isPortrait ? 32 : 30,
                letterSpacing: "-0.025em",
                color: STUDIO_THEME.textOnLightPrimary,
              }}
            >
              {leftHeader}
            </div>
          </div>

          {rows.slice(0, 3).map((r, idx) => {
            const barP = appleSpring(fps, frame, 8 + idx * 4);
            const isWin = r.winner === "left";
            const fillPct = (isWin ? 86 : 42) * barP;
            return (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span
                    style={{
                      fontFamily: APPLE_FONT_STACK,
                      fontWeight: 600,
                      fontSize: 21,
                      color: STUDIO_THEME.textOnLightSecondary,
                    }}
                  >
                    {r.metric}
                  </span>
                  <span
                    style={{
                      fontFamily: APPLE_FONT_STACK,
                      fontWeight: 800,
                      fontSize: 28,
                      fontVariantNumeric: "tabular-nums",
                      color: isWin ? accentColor : STUDIO_THEME.textOnLightPrimary,
                    }}
                  >
                    {r.leftVal}
                  </span>
                </div>
                <div
                  style={{
                    width: "100%",
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: "rgba(0,0,0,0.06)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${fillPct}%`,
                      height: "100%",
                      borderRadius: 999,
                      backgroundColor: isWin ? accentColor : "#86868B",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Obsidian #141416 Bento Card */}
        <div
          style={{
            borderRadius: 32,
            backgroundColor: STUDIO_THEME.surfaceDark,
            border: STUDIO_THEME.surfaceDarkBorder,
            boxShadow: STUDIO_THEME.surfaceDarkShadow,
            padding: isPortrait ? "34px 30px" : "36px 34px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
            opacity: rightP,
            transform: `translate3d(0, ${interpolate(rightP, [0, 1], [24, 0])}px, 0)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                backgroundColor: "rgba(255,255,255,0.14)",
                border: "1px solid rgba(255,255,255,0.22)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: 20,
                color: STUDIO_THEME.textOnDarkPrimary,
                flexShrink: 0,
              }}
            >
              {rightHeader.slice(0, 2).toUpperCase()}
            </div>
            <div
              style={{
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: isPortrait ? 32 : 30,
                letterSpacing: "-0.025em",
                color: STUDIO_THEME.textOnDarkPrimary,
              }}
            >
              {rightHeader}
            </div>
          </div>

          {rows.slice(0, 3).map((r, idx) => {
            const barP = appleSpring(fps, frame, 10 + idx * 4);
            const isWin = r.winner === "right";
            const fillPct = (isWin ? 86 : 38) * barP;
            return (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span
                    style={{
                      fontFamily: APPLE_FONT_STACK,
                      fontWeight: 600,
                      fontSize: 21,
                      color: STUDIO_THEME.textOnDarkSecondary,
                    }}
                  >
                    {r.metric}
                  </span>
                  <span
                    style={{
                      fontFamily: APPLE_FONT_STACK,
                      fontWeight: 800,
                      fontSize: 28,
                      fontVariantNumeric: "tabular-nums",
                      color: isWin ? accentColor : STUDIO_THEME.textOnDarkPrimary,
                    }}
                  >
                    {r.rightVal}
                  </span>
                </div>
                <div
                  style={{
                    width: "100%",
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: "rgba(255,255,255,0.10)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${fillPct}%`,
                      height: "100%",
                      borderRadius: 999,
                      backgroundColor: isWin ? accentColor : "#6E6E73",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
