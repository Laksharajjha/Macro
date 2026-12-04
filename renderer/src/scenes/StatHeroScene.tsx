import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  StatHeroScene as StatHeroSceneType,
  WordTimestamp,
} from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface StatHeroSceneProps {
  scene: StatHeroSceneType;
  wordTimestamps: WordTimestamp[];
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatAnimatedNumber(current: number, target: number): string {
  const isWhole = Number.isInteger(target);
  if (isWhole) {
    return Math.round(current).toLocaleString("en-US");
  }
  const decimalPart = target.toString().split(".")[1] ?? "";
  const decimals = Math.min(2, Math.max(1, decimalPart.length));
  return current.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const StatHeroScene: React.FC<StatHeroSceneProps> = ({
  scene,
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const triggerFrame = useMemo(() => {
    const targetToken = normalizeToken(scene.trigger_word);
    if (!targetToken) {
      return 8;
    }
    const match = wordTimestamps.find((wt) => {
      const token = normalizeToken(wt.word);
      return token === targetToken || token.includes(targetToken);
    });
    if (!match) {
      return 8;
    }
    const globalFrame = Math.round((match.start_ms / 1000) * fps);
    const localFrame = globalFrame - scene.start_frame;
    if (localFrame < 0 || localFrame >= scene.duration_frames - 10) {
      return 8;
    }
    return localFrame;
  }, [scene.trigger_word, scene.start_frame, scene.duration_frames, wordTimestamps, fps]);

  const cardEntrance = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 110, mass: 0.9 },
  });

  const countProgress = spring({
    fps,
    frame: Math.max(0, frame - triggerFrame),
    config: { damping: 14, stiffness: 120, mass: 0.8 },
  });

  const currentVal = interpolate(countProgress, [0, 1], [0, scene.target_value], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Subtle continuous pulse behind the hero metric
  const pulse = 0.82 + 0.18 * Math.sin((frame / fps) * Math.PI * 2.2);
  const glowOpacity = interpolate(countProgress, [0, 1], [0.22, 0.45], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cardOpacity = interpolate(cardEntrance, [0, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cardScale = interpolate(cardEntrance, [0, 1], [0.94, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "80px 120px 140px",
      }}
    >
      {/* Pulsing radial glow behind metric */}
      <div
        style={{
          position: "absolute",
          width: 820,
          height: 820,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${hexToRgba(
            scene.accent_color,
            glowOpacity * pulse
          )} 0%, ${hexToRgba(scene.accent_color, 0.08)} 42%, transparent 72%)`,
          filter: "blur(32px)",
          transform: `scale(${0.92 + 0.08 * pulse})`,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          ...CARD_STYLE,
          position: "relative",
          width: "100%",
          maxWidth: 1220,
          padding: "76px 88px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          opacity: cardOpacity,
          transform: `scale(${cardScale})`,
          borderColor: hexToRgba(scene.accent_color, 0.28),
        }}
      >
        {/* Top accent pill */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 18px",
            borderRadius: 999,
            backgroundColor: hexToRgba(scene.accent_color, 0.12),
            border: `1px solid ${hexToRgba(scene.accent_color, 0.35)}`,
            color: scene.accent_color,
            fontFamily: FONTS.mono,
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: 28,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              backgroundColor: scene.accent_color,
              boxShadow: `0 0 12px ${scene.accent_color}`,
            }}
          />
          KEY METRIC
        </div>

        {/* Headline */}
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 52,
            lineHeight: 1.15,
            color: COLORS.textPrimary,
            margin: "0 0 24px",
            letterSpacing: "-0.02em",
          }}
        >
          {scene.headline}
        </h2>

        {/* Hero Counter */}
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 164,
            lineHeight: 1.02,
            color: scene.accent_color,
            letterSpacing: "-0.04em",
            textShadow: `0 0 42px ${hexToRgba(scene.accent_color, 0.42)}`,
            margin: "8px 0 28px",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {scene.prefix}
          {formatAnimatedNumber(currentVal, scene.target_value)}
          {scene.suffix}
        </div>

        {/* Sublabel */}
        <p
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 500,
            fontSize: 30,
            color: COLORS.textSecondary,
            margin: 0,
            maxWidth: 880,
            lineHeight: 1.4,
          }}
        >
          {scene.sublabel}
        </p>
      </div>
    </AbsoluteFill>
  );
};
