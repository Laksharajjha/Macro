import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleEase, appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS, hexToRgba } from "../theme";

interface AppleMetricLockupProps {
  eyebrow: string;
  headline: string;
  targetValue: number;
  prefix?: string;
  suffix?: string;
  sublabel?: string;
  accentColor?: string;
}

function formatMetric(val: number, target: number): string {
  if (Number.isInteger(target)) {
    return Math.round(val).toLocaleString("en-US");
  }
  const dec = (target.toString().split(".")[1] ?? "").length;
  return val.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, Math.max(1, dec)),
    maximumFractionDigits: Math.min(2, Math.max(1, dec)),
  });
}

/**
 * Giant tabular hero statistic (128px-148px in #1D1D1F with #0071E3 unit/delta accent),
 * eyebrow label (#6E6E73), and minimalist self-drawing SVG area/line chart beneath it.
 */
export const AppleMetricLockup: React.FC<AppleMetricLockupProps> = ({
  eyebrow,
  headline,
  targetValue,
  prefix = "",
  suffix = "",
  sublabel = "",
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const p = appleSpring(fps, frame, 0);
  const roll = appleEase(frame, 2, 26);
  const currentVal = interpolate(roll, [0, 1], [0, targetValue]);

  const chartPath = "M 0 130 C 120 124, 210 98, 320 90 C 440 82, 540 42, 680 28 C 760 20, 820 10, 880 6";
  const areaPath = `${chartPath} L 880 150 L 0 150 Z`;
  const pathLen = 960;
  const chartDraw = appleEase(frame, 6, 32);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
      }}
    >
      <div
        style={{
          borderRadius: 32,
          backgroundColor: STUDIO_THEME.surfaceLight,
          border: STUDIO_THEME.surfaceLightBorder,
          boxShadow: STUDIO_THEME.surfaceLightShadow,
          padding: isPortrait ? "54px 44px" : "56px 72px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          opacity: p,
          transform: `translate3d(0, ${interpolate(p, [0, 1], [28, 0])}px, 0)`,
          willChange: "transform, opacity",
        }}
      >
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 20,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: STUDIO_THEME.textOnLightSecondary,
          }}
        >
          {eyebrow || "KEY METRIC"}
        </div>

        <MaskedLineReveal
          lines={[headline]}
          delayFrames={3}
          fontSize={isPortrait ? 44 : 48}
          color={STUDIO_THEME.textOnLightPrimary}
        />

        {/* Giant Tabular Stat */}
        <div
          style={{
            fontFamily: APPLE_FONT_STACK,
            fontWeight: 800,
            fontSize: isPortrait ? 132 : 148,
            lineHeight: 0.98,
            letterSpacing: "-0.045em",
            fontVariantNumeric: "tabular-nums",
            color: STUDIO_THEME.textOnLightPrimary,
            display: "flex",
            alignItems: "baseline",
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: accentColor }}>{prefix}</span>
          <span>{formatMetric(currentVal, targetValue)}</span>
          <span style={{ color: accentColor }}>{suffix}</span>
        </div>

        {/* Minimalist Self-Drawing SVG Area/Line Chart */}
        <svg
          width="100%"
          height="150"
          viewBox="0 0 880 150"
          preserveAspectRatio="none"
          style={{ overflow: "visible" }}
        >
          <defs>
            <linearGradient id="appleAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={hexToRgba(accentColor, 0.22)} />
              <stop offset="100%" stopColor={hexToRgba(accentColor, 0)} />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#appleAreaGrad)" opacity={chartDraw} />
          <path
            d={chartPath}
            fill="none"
            stroke={accentColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={pathLen}
            strokeDashoffset={pathLen * (1 - chartDraw)}
          />
        </svg>

        {sublabel ? (
          <p
            style={{
              fontFamily: APPLE_FONT_STACK,
              fontWeight: 500,
              fontSize: isPortrait ? 26 : 24,
              lineHeight: 1.4,
              color: STUDIO_THEME.textOnLightSecondary,
              margin: 0,
            }}
          >
            {sublabel}
          </p>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
