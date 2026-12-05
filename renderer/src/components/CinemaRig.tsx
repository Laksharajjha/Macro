import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Zap } from "lucide-react";
import type { WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface CinemaCameraProps {
  durationFrames: number;
  children: React.ReactNode;
}

export const CinemaCamera: React.FC<CinemaCameraProps> = ({
  durationFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Whip-pan / zoom entry over first 18 frames: 1.18 -> 1.0
  const whipEntry = spring({
    fps,
    frame,
    durationInFrames: 18,
    config: { damping: 16, stiffness: 150, mass: 0.7 },
  });
  const entryScale = interpolate(whipEntry, [0, 1], [1.18, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const entryTranslateX = interpolate(whipEntry, [0, 1], [48, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Continuous micro-drift: 1.0 -> 1.08
  const microDriftScale = interpolate(
    frame,
    [0, Math.max(1, durationFrames)],
    [1.0, 1.08],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  // Subtle 3D perspective tilt so nothing is ever static
  const rotateX = Math.sin((frame / fps) * 1.15) * 1.35;
  const rotateY = Math.cos((frame / fps) * 0.9) * 1.65;

  const combinedScale = entryScale * microDriftScale;

  return (
    <AbsoluteFill
      style={{
        transformOrigin: "center center",
        transform: `perspective(1400px) translateX(${entryTranslateX}px) scale(${combinedScale}) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(0)`,
        willChange: "transform, opacity",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

interface TopHookBannerProps {
  hookBadge: string;
  accentColor?: string;
}

export const TopHookBanner: React.FC<TopHookBannerProps> = ({
  hookBadge,
  accentColor = COLORS.cyan,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  if (!hookBadge || hookBadge.trim().length === 0) {
    return null;
  }

  const maxFrames = fps * 3;
  if (frame > maxFrames + 12) {
    return null;
  }

  const enter = spring({
    fps,
    frame,
    config: { damping: 15, stiffness: 160, mass: 0.7 },
  });
  const exitOpacity = interpolate(frame, [maxFrames - 12, maxFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const translateY = interpolate(enter, [0, 1], [-28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        top: isPortrait ? 64 : 34,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity: Math.min(enter, exitOpacity),
        transform: `translateY(${translateY}px) translateZ(0)`,
        willChange: "transform, opacity",
        zIndex: 20,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 22px",
          borderRadius: 999,
          backgroundColor: "rgba(17, 22, 34, 0.72)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          border: `1px solid ${hexToRgba(accentColor, 0.45)}`,
          boxShadow: `0 8px 32px rgba(0, 0, 0, 0.45), 0 0 24px ${hexToRgba(
            accentColor,
            0.22
          )}`,
        }}
      >
        <Zap size={18} color={accentColor} fill={accentColor} />
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: isPortrait ? 20 : 18,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: COLORS.textPrimary,
          }}
        >
          {hookBadge}
        </span>
      </div>
    </div>
  );
};

interface AudioSpectrumBarProps {
  wordTimestamps: WordTimestamp[];
  accentColor?: string;
}

export const AudioSpectrumBar: React.FC<AudioSpectrumBarProps> = ({
  wordTimestamps,
  accentColor = COLORS.cyan,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const currentMs = (frame / fps) * 1000;

  const activeWord = wordTimestamps.find(
    (w) => currentMs >= w.start_ms && currentMs <= w.end_ms + 60
  );
  const energy = activeWord ? 1.0 : 0.28;
  const barCount = isPortrait ? 20 : 28;

  return (
    <div
      style={{
        position: "absolute",
        bottom: isPortrait ? 205 : 98,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-end",
        gap: 5,
        height: 28,
        pointerEvents: "none",
        opacity: 0.75,
      }}
    >
      {Array.from({ length: barCount }, (_, idx) => {
        const wave =
          0.45 +
          0.55 *
            Math.abs(
              Math.sin(frame * 0.24 + idx * 0.65) *
                Math.cos(frame * 0.13 - idx * 0.35)
            );
        const h = Math.max(4, Math.round(6 + wave * 20 * energy));
        return (
          <div
            key={idx}
            style={{
              width: 4,
              height: h,
              borderRadius: 999,
              backgroundColor: accentColor,
              boxShadow: activeWord
                ? `0 0 8px ${hexToRgba(accentColor, 0.65)}`
                : "none",
            }}
          />
        );
      })}
    </div>
  );
};
