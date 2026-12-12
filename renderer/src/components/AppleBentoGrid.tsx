import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { TrendingUp } from "lucide-react";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleEase, appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS } from "../theme";

export interface BentoTileData {
  eyebrow: string;
  headline: string;
  metric?: string;
  detail?: string;
  imagePath?: string;
  dark?: boolean;
}

interface AppleBentoGridProps {
  title: string;
  eyebrow?: string;
  tiles: BentoTileData[];
  accentColor?: string;
}

/**
 * 3-4 modular rounded Bento tiles (borderRadius: 32px, alternating #FFFFFF and #141416)
 * cascading with 4-frame critically damped delays and surface-aware text tokens.
 */
export const AppleBentoGrid: React.FC<AppleBentoGridProps> = ({
  title,
  eyebrow = "KEY BREAKDOWN",
  tiles,
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const headerP = appleSpring(fps, frame, 0);
  const sparkDraw = appleEase(frame, 8, 28);
  const sparkPath = "M 8 54 L 62 46 L 116 49 L 172 28 L 228 32 L 290 10";
  const sparkLen = 340;

  const items = tiles.slice(0, 4);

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
        gap: 24,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: accentColor,
            opacity: headerP,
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

      {/* Bento Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isPortrait ? "1fr 1fr" : "repeat(2, 1fr)",
          gap: 20,
          width: "100%",
        }}
      >
        {items.map((tile, idx) => {
          const isDark = tile.dark ?? idx % 2 === 1;
          const p = appleSpring(fps, frame, 4 + idx * 4);
          const y = interpolate(p, [0, 1], [28, 0]);
          const scale = interpolate(p, [0, 1], [0.95, 1]);
          const bg = isDark ? STUDIO_THEME.surfaceDark : STUDIO_THEME.surfaceLight;
          const primaryText = isDark
            ? STUDIO_THEME.textOnDarkPrimary
            : STUDIO_THEME.textOnLightPrimary;
          const secondaryText = isDark
            ? STUDIO_THEME.textOnDarkSecondary
            : STUDIO_THEME.textOnLightSecondary;
          const border = isDark
            ? STUDIO_THEME.surfaceDarkBorder
            : STUDIO_THEME.surfaceLightBorder;
          const shadow = isDark
            ? STUDIO_THEME.surfaceDarkShadow
            : STUDIO_THEME.surfaceLightShadow;
          const imgSrc = tile.imagePath
            ? staticFile(tile.imagePath.replace(/^\/+/, ""))
            : "";

          const isWide = items.length === 3 && idx === 2;

          return (
            <div
              key={`${tile.eyebrow}-${idx}`}
              style={{
                gridColumn: isWide ? "1 / -1" : undefined,
                borderRadius: 32,
                backgroundColor: bg,
                border,
                boxShadow: shadow,
                padding: isPortrait ? "30px 26px" : "30px 34px",
                minHeight: isPortrait ? (isWide ? 240 : 300) : 230,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
                overflow: "hidden",
                position: "relative",
                opacity: p,
                transform: `translate3d(0, ${y}px, 0) scale(${scale})`,
                willChange: "transform, opacity",
              }}
            >
              {imgSrc ? (
                <Img
                  src={imgSrc}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    opacity: 0.22,
                  }}
                />
              ) : null}

              <div
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: 15,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: isDark ? accentColor : STUDIO_THEME.textOnLightSecondary,
                  }}
                >
                  {tile.eyebrow}
                </span>
                {idx === 0 && <TrendingUp size={20} color={accentColor} />}
              </div>

              {tile.metric ? (
                <div
                  style={{
                    position: "relative",
                    fontFamily: APPLE_FONT_STACK,
                    fontWeight: 800,
                    fontSize: isPortrait ? 58 : 60,
                    lineHeight: 1.0,
                    letterSpacing: "-0.04em",
                    color: isDark ? STUDIO_THEME.textOnDarkPrimary : accentColor,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {tile.metric}
                </div>
              ) : null}

              <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 6 }}>
                <div
                  style={{
                    fontFamily: APPLE_FONT_STACK,
                    fontWeight: 700,
                    fontSize: isPortrait ? 28 : 26,
                    lineHeight: 1.2,
                    letterSpacing: "-0.02em",
                    color: primaryText,
                  }}
                >
                  {tile.headline}
                </div>
                {tile.detail ? (
                  <div
                    style={{
                      fontFamily: APPLE_FONT_STACK,
                      fontWeight: 500,
                      fontSize: isPortrait ? 21 : 19,
                      lineHeight: 1.35,
                      color: secondaryText,
                    }}
                  >
                    {tile.detail}
                  </div>
                ) : null}
              </div>

              {idx === 1 && !tile.imagePath ? (
                <svg width="100%" height="58" viewBox="0 0 300 62" style={{ position: "relative" }}>
                  <path
                    d={sparkPath}
                    fill="none"
                    stroke={isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)"}
                    strokeWidth="3"
                  />
                  <path
                    d={sparkPath}
                    fill="none"
                    stroke={accentColor}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={sparkLen}
                    strokeDashoffset={sparkLen * (1 - sparkDraw)}
                  />
                </svg>
              ) : null}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
