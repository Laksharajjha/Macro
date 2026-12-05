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
import { COLORS, FONTS, hexToRgba } from "../theme";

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
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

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

  // Multi-stage spring slam-in
  const cardSlam = spring({
    fps,
    frame,
    config: { damping: 14, stiffness: 150, mass: 0.85 },
  });

  const headlineSlam = spring({
    fps,
    frame: Math.max(0, frame - 4),
    config: { damping: 15, stiffness: 140, mass: 0.8 },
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

  // Radial shockwave ring on trigger_word frame
  const shockElapsed = Math.max(0, frame - triggerFrame);
  const shockScale = interpolate(shockElapsed, [0, 32], [0.4, 2.3], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shockOpacity = interpolate(shockElapsed, [0, 6, 32], [0, 0.7, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Animated neon border beam angle
  const beamAngle = (frame * 4.2) % 360;
  const pulse = 0.84 + 0.16 * Math.sin((frame / fps) * Math.PI * 2.4);

  const formattedTarget = `${scene.prefix}${formatAnimatedNumber(
    scene.target_value,
    scene.target_value
  )}${scene.suffix}`;

  return (
    <AbsoluteFill
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        paddingTop: isPortrait ? 140 : 80,
        paddingBottom: isPortrait ? 240 : 140,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
      }}
    >
      {/* Background giant watermark number */}
      <div
        style={{
          position: "absolute",
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: isPortrait ? 280 : 420,
          color: scene.accent_color,
          opacity: 0.045,
          letterSpacing: "-0.06em",
          userSelect: "none",
          pointerEvents: "none",
          transform: `scale(${1 + 0.04 * Math.sin(frame * 0.03)})`,
        }}
      >
        {formattedTarget}
      </div>

      {/* Radial shockwave ring on trigger_word */}
      {shockOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            width: isPortrait ? 440 : 540,
            height: isPortrait ? 440 : 540,
            borderRadius: "50%",
            border: `3px solid ${scene.accent_color}`,
            boxShadow: `0 0 36px ${hexToRgba(scene.accent_color, 0.65)}`,
            opacity: shockOpacity,
            transform: `scale(${shockScale})`,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Pulsing radial glow */}
      <div
        style={{
          position: "absolute",
          width: isPortrait ? 680 : 840,
          height: isPortrait ? 680 : 840,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${hexToRgba(
            scene.accent_color,
            0.34 * pulse
          )} 0%, ${hexToRgba(scene.accent_color, 0.08)} 42%, transparent 72%)`,
          filter: "blur(36px)",
          transform: `scale(${0.92 + 0.08 * pulse})`,
          pointerEvents: "none",
        }}
      />

      {/* Neon border beam wrapper */}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: isPortrait ? 960 : 1220,
          borderRadius: 24,
          padding: 2,
          background: `conic-gradient(from ${beamAngle}deg at 50% 50%, ${hexToRgba(
            scene.accent_color,
            0.9
          )} 0deg, rgba(255,255,255,0.08) 70deg, rgba(255,255,255,0.04) 220deg, ${hexToRgba(
            scene.accent_color,
            0.55
          )} 310deg, ${hexToRgba(scene.accent_color, 0.9)} 360deg)`,
          boxShadow: `0 30px 80px rgba(0, 0, 0, 0.72), 0 0 42px ${hexToRgba(
            scene.accent_color,
            0.16
          )}`,
          opacity: interpolate(cardSlam, [0, 1], [0, 1]),
          transform: `scale(${interpolate(cardSlam, [0, 1], [0.88, 1])}) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* 3D Glassmorphic Hero Card */}
        <div
          style={{
            borderRadius: 22,
            backgroundColor: "rgba(15, 20, 32, 0.86)",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            willChange: "transform, opacity",
            transform: "translateZ(0)",
            boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.12)",
            padding: isPortrait ? "60px 42px" : "74px 86px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 18px",
              borderRadius: 999,
              backgroundColor: hexToRgba(scene.accent_color, 0.14),
              border: `1px solid ${hexToRgba(scene.accent_color, 0.45)}`,
              color: scene.accent_color,
              fontFamily: FONTS.mono,
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginBottom: 24,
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

          <h2
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 44 : 52,
              lineHeight: 1.15,
              color: COLORS.textPrimary,
              margin: "0 0 20px",
              letterSpacing: "-0.02em",
              opacity: interpolate(headlineSlam, [0, 1], [0, 1]),
              transform: `translateY(${interpolate(headlineSlam, [0, 1], [24, 0])}px)`,
            }}
          >
            {scene.headline}
          </h2>

          <div
            style={{
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: isPortrait ? 136 : 168,
              lineHeight: 1.02,
              color: scene.accent_color,
              letterSpacing: "-0.04em",
              textShadow: `0 0 48px ${hexToRgba(scene.accent_color, 0.5)}`,
              margin: "8px 0 24px",
              fontVariantNumeric: "tabular-nums",
              transform: `scale(${0.92 + 0.08 * countProgress})`,
            }}
          >
            {scene.prefix}
            {formatAnimatedNumber(currentVal, scene.target_value)}
            {scene.suffix}
          </div>

          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 26 : 30,
              color: COLORS.textSecondary,
              margin: 0,
              maxWidth: 880,
              lineHeight: 1.4,
            }}
          >
            {scene.sublabel}
          </p>
        </div>
      </div>
    </AbsoluteFill>
  );
};
