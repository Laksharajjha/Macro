import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { TrendingUp } from "lucide-react";
import type { KineticStatHeroScene, VisualTheme, WordTimestamp } from "../types/storyboard";
import { FONTS, getThemePalette, hexToRgba } from "../theme";

interface KineticStatHeroProps {
  scene: KineticStatHeroScene;
  wordTimestamps: WordTimestamp[];
  visualTheme?: VisualTheme;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatStat(current: number, target: number): string {
  if (Number.isInteger(target)) {
    return Math.round(current).toLocaleString("en-US");
  }
  const dec = (target.toString().split(".")[1] ?? "").length;
  return current.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, Math.max(1, dec)),
    maximumFractionDigits: Math.min(2, Math.max(1, dec)),
  });
}

export const KineticStatHero: React.FC<KineticStatHeroProps> = ({
  scene,
  wordTimestamps,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);
  const isWordSlam =
    scene.layout_mode === "word_slam" ||
    scene.layout_mode === "full_bleed" ||
    (scene.layout_mode === "auto" && visualTheme === "kinetic_brutalist");

  const triggerFrame = useMemo(() => {
    const targetToken = normalizeToken(scene.trigger_word);
    if (!targetToken) return 6;
    const match = wordTimestamps.find((wt) => {
      const tok = normalizeToken(wt.word);
      return tok === targetToken || tok.includes(targetToken);
    });
    if (!match) return 6;
    const local = Math.round((match.start_ms / 1000) * fps) - scene.start_frame;
    return local >= 0 && local < scene.duration_frames - 8 ? local : 6;
  }, [scene.trigger_word, scene.start_frame, scene.duration_frames, wordTimestamps, fps]);

  // 4-layer staggered entrance choreography (0, 3, 6, 9 frame offsets)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 12, stiffness: 205, mass: 0.75 } });
  const layer3 = spring({ fps, frame: Math.max(0, frame - 9), config: { damping: 14, stiffness: 185, mass: 0.7 } });

  // Odometer roll-up
  const rollDuration = Math.max(14, Math.min(28, Math.round(scene.duration_frames * 0.45)));
  const rollEnd = triggerFrame + rollDuration;
  const rollProgress = interpolate(frame, [triggerFrame, rollEnd], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Ease out cubic for snappy slot-machine deceleration
  const easedRoll = 1 - Math.pow(1 - rollProgress, 3);
  const currentVal = interpolate(easedRoll, [0, 1], [0, scene.target_value]);

  // Impact shockwave ring when the final number locks in
  const lockFrame = Math.max(0, frame - rollEnd);
  const shockScale = interpolate(lockFrame, [0, 18], [0.65, 1.85], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shockOpacity = interpolate(lockFrame, [0, 4, 18], [0, 0.75, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Radial SVG ring + mini sparkline dash animation
  const ringRadius = isPortrait ? 136 : 148;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - easedRoll * 0.82);

  const sparkPath = "M 10 56 L 65 48 L 118 52 L 175 34 L 230 39 L 290 14 L 350 8";
  const sparkLen = 390;
  const sparkOffset = sparkLen * (1 - easedRoll);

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
        alignItems: "center",
        gap: 32,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: isWordSlam ? "100%" : isPortrait ? 984 : 1280,
          borderRadius: isWordSlam ? 0 : 28,
          backgroundColor: isWordSlam ? "transparent" : palette.surface,
          border: isWordSlam ? "none" : `2px solid ${hexToRgba(palette.accent, 0.55)}`,
          boxShadow: isWordSlam ? "none" : "0 28px 72px rgba(0, 0, 0, 0.78)",
          padding: isWordSlam
            ? isPortrait
              ? "24px 12px"
              : "24px 36px"
            : isPortrait
            ? "64px 42px"
            : "68px 84px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 26,
          overflow: "hidden",
          opacity: interpolate(layer0, [0, 1], [0, 1]),
          transform: `scale(${interpolate(layer0, [0, 1], [0.92, 1])}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Layer 1: Category / Delta Pill */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: hexToRgba(palette.accent, 0.16),
            border: `1.5px solid ${hexToRgba(palette.accent, 0.55)}`,
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: isPortrait ? 22 : 18,
            color: palette.accent,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            opacity: layer0,
            transform: `translate3d(0, ${interpolate(layer0, [0, 1], [-18, 0])}px, 0)`,
          }}
        >
          <TrendingUp size={20} color={palette.accent} />
          <span>{scene.delta_badge || "KEY SIGNAL"}</span>
        </div>

        {/* Layer 2: Scene Title */}
        <h2
          style={{
            fontFamily: palette.fontHeading,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 54,
            lineHeight: 1.12,
            color: palette.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
            opacity: layer1,
            transform: `translate3d(0, ${interpolate(layer1, [0, 1], [22, 0])}px, 0)`,
          }}
        >
          {scene.headline}
        </h2>

        {/* Layer 3: Radial Ring + Shockwave + Odometer Hero Number */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: isPortrait ? 290 : 310,
            width: "100%",
            opacity: layer2,
            transform: `scale(${interpolate(layer2, [0, 1], [0.85, 1])}) translate3d(0, 0, 0)`,
          }}
        >
          {/* SVG Radial Progress Ring */}
          <svg
            width={ringRadius * 2 + 40}
            height={ringRadius * 2 + 40}
            style={{ position: "absolute", pointerEvents: "none" }}
          >
            <circle
              cx={ringRadius + 20}
              cy={ringRadius + 20}
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="8"
            />
            <circle
              cx={ringRadius + 20}
              cy={ringRadius + 20}
              r={ringRadius}
              fill="none"
              stroke={scene.accent_color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform={`rotate(-90 ${ringRadius + 20} ${ringRadius + 20})`}
            />
          </svg>

          {/* Impact Shockwave Ring on Lock-in */}
          <div
            style={{
              position: "absolute",
              width: ringRadius * 2,
              height: ringRadius * 2,
              borderRadius: "50%",
              border: `4px solid ${scene.accent_color}`,
              opacity: shockOpacity,
              transform: `scale(${shockScale}) translate3d(0, 0, 0)`,
              pointerEvents: "none",
            }}
          />

          <div
            style={{
              position: "relative",
              fontFamily: FONTS.mono,
              fontWeight: 800,
              fontSize: isPortrait ? 132 : 148,
              lineHeight: 1.0,
              color: scene.accent_color,
              letterSpacing: "-0.04em",
              fontVariantNumeric: "tabular-nums",
              transform: `scale(${lockFrame > 0 && lockFrame < 6 ? 1.06 : 1})`,
            }}
          >
            {scene.prefix}
            {formatStat(currentVal, scene.target_value)}
            {scene.suffix}
          </div>

          {/* Mini Sparkline Drawing Itself */}
          <svg width="360" height="68" viewBox="0 0 360 68" style={{ marginTop: 10 }}>
            <path
              d={sparkPath}
              fill="none"
              stroke={hexToRgba(scene.accent_color, 0.35)}
              strokeWidth="3"
            />
            <path
              d={sparkPath}
              fill="none"
              stroke={scene.accent_color}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={sparkLen}
              strokeDashoffset={sparkOffset}
            />
          </svg>
        </div>

        {/* Layer 4: Supporting 2-Line Context Card */}
        <div
          style={{
            width: "100%",
            padding: isWordSlam ? "12px 8px" : "24px 28px",
            borderRadius: isWordSlam ? 0 : 18,
            backgroundColor: isWordSlam ? "transparent" : palette.surfaceAlt,
            border: isWordSlam ? "none" : `1px solid ${palette.border}`,
            opacity: layer3,
            transform: `translate3d(0, ${interpolate(layer3, [0, 1], [24, 0])}px, 0)`,
          }}
        >
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 600,
              fontSize: isPortrait ? 28 : 26,
              lineHeight: 1.4,
              color: palette.textSecondary,
              margin: 0,
            }}
          >
            {scene.sublabel}
          </p>
        </div>
      </div>
    </AbsoluteFill>
  );
};
