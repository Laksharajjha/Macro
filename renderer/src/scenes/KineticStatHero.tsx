import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { TrendingUp } from "lucide-react";
import type { KineticStatHeroScene, WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface KineticStatHeroProps {
  scene: KineticStatHeroScene;
  wordTimestamps: WordTimestamp[];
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
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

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

  const cardSpring = spring({
    fps,
    frame,
    config: { damping: 14, stiffness: 160, mass: 0.75 },
  });

  const countProgress = spring({
    fps,
    frame: Math.max(0, frame - triggerFrame),
    config: { damping: 14, stiffness: 130, mass: 0.75 },
  });

  const currentVal = interpolate(countProgress, [0, 1], [0, scene.target_value], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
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
        alignItems: "center",
        gap: 32,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: isPortrait ? 984 : 1280,
          borderRadius: 28,
          backgroundColor: "#13161F",
          border: `2px solid ${hexToRgba(scene.accent_color, 0.55)}`,
          boxShadow: `0 28px 72px rgba(0, 0, 0, 0.78), 0 0 44px ${hexToRgba(
            scene.accent_color,
            0.18
          )}`,
          padding: isPortrait ? "72px 44px" : "72px 84px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 28,
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.9, 1])}) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Delta Badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: hexToRgba(scene.accent_color, 0.16),
            border: `1.5px solid ${hexToRgba(scene.accent_color, 0.55)}`,
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: isPortrait ? 22 : 18,
            color: scene.accent_color,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          <TrendingUp size={20} color={scene.accent_color} />
          <span>{scene.delta_badge || "KEY SIGNAL"}</span>
        </div>

        {/* Scene Title */}
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 54,
            lineHeight: 1.12,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.headline}
        </h2>

        {/* Giant Primary Stat (120px+) */}
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: isPortrait ? 136 : 150,
            lineHeight: 1.0,
            color: scene.accent_color,
            letterSpacing: "-0.04em",
            fontVariantNumeric: "tabular-nums",
            textShadow: `0 0 36px ${hexToRgba(scene.accent_color, 0.45)}`,
            transform: `scale(${0.92 + 0.08 * countProgress})`,
          }}
        >
          {scene.prefix}
          {formatStat(currentVal, scene.target_value)}
          {scene.suffix}
        </div>

        {/* 2-Line Context Card */}
        <div
          style={{
            width: "100%",
            padding: "24px 28px",
            borderRadius: 18,
            backgroundColor: "#0D1017",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 27 : 26,
              lineHeight: 1.4,
              color: "#CBD5E1",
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
