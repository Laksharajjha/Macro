import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Zap } from "lucide-react";
import type { TransitionType, WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";
import { STUDIO_THEME } from "../theme/studioTheme";

interface CinemaCameraProps {
  durationFrames: number;
  transitionType?: TransitionType;
  children: React.ReactNode;
}

export const CinemaCamera: React.FC<CinemaCameraProps> = ({
  durationFrames,
  transitionType = "whip-pan",
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterSpring = spring({
    fps,
    frame,
    durationInFrames: 12,
    config: { damping: 16, stiffness: 170, mass: 0.65 },
  });

  let entryScale = 1.0;
  let entryTranslateX = 0;
  let entryTranslateY = 0;
  let entryOpacity = 1.0;

  if (transitionType === "zoom-in") {
    entryScale = interpolate(enterSpring, [0, 1], [1.16, 1.0]);
  } else if (transitionType === "slide-up") {
    entryTranslateY = interpolate(enterSpring, [0, 1], [72, 0]);
    entryOpacity = interpolate(enterSpring, [0, 1], [0.2, 1.0]);
  } else if (transitionType === "cross-fade") {
    entryOpacity = interpolate(enterSpring, [0, 1], [0.0, 1.0]);
    entryScale = interpolate(enterSpring, [0, 1], [1.04, 1.0]);
  } else {
    // whip-pan
    entryScale = interpolate(enterSpring, [0, 1], [1.12, 1.0]);
    entryTranslateX = interpolate(enterSpring, [0, 1], [56, 0]);
  }

  // Continuous micro-drift: 1.0 -> 1.05
  const microDriftScale = interpolate(
    frame,
    [0, Math.max(1, durationFrames)],
    [1.0, 1.05],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  const rotateX = Math.sin((frame / fps) * 1.1) * 1.1;
  const rotateY = Math.cos((frame / fps) * 0.85) * 1.3;
  const combinedScale = entryScale * microDriftScale;

  return (
    <AbsoluteFill
      style={{
        opacity: entryOpacity,
        transformOrigin: "center center",
        transform: `perspective(1400px) translate3d(${entryTranslateX}px, ${entryTranslateY}px, 0) scale(${combinedScale}) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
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
  isLightCanvas?: boolean;
}

export const TopHookBanner: React.FC<TopHookBannerProps> = ({
  hookBadge,
  accentColor = COLORS.cyan,
  isLightCanvas = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  if (!hookBadge || hookBadge.trim().length === 0) {
    return null;
  }

  const maxFrames = fps * 3;
  if (frame > maxFrames + 10) {
    return null;
  }

  const enter = spring({
    fps,
    frame,
    config: { damping: 15, stiffness: 170, mass: 0.65 },
  });
  const exitOpacity = interpolate(frame, [maxFrames - 10, maxFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const translateY = interpolate(enter, [0, 1], [-24, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        top: isPortrait ? 86 : 34,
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
          padding: "12px 26px",
          borderRadius: 999,
          backgroundColor: isLightCanvas ? STUDIO_THEME.surfaceLight : "#141824",
          border: isLightCanvas
            ? STUDIO_THEME.surfaceLightBorder
            : `1.5px solid ${hexToRgba(accentColor, 0.6)}`,
          boxShadow: isLightCanvas
            ? "0 12px 32px rgba(0, 0, 0, 0.08)"
            : "0 10px 28px rgba(0, 0, 0, 0.55)",
        }}
      >
        <Zap
          size={20}
          color={isLightCanvas ? STUDIO_THEME.accentBlue : accentColor}
          fill={isLightCanvas ? STUDIO_THEME.accentBlue : accentColor}
        />
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: isPortrait ? 22 : 18,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: isLightCanvas ? STUDIO_THEME.textOnLightPrimary : COLORS.textPrimary,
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
  const barCount = isPortrait ? 22 : 28;

  return (
    <div
      style={{
        position: "absolute",
        bottom: isPortrait ? 236 : 98,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-end",
        gap: 5,
        height: 28,
        pointerEvents: "none",
        opacity: 0.8,
      }}
    >
      {Array.from({ length: barCount }, (_, idx) => {
        const wave =
          0.45 +
          0.55 *
            Math.abs(
              Math.sin(frame * 0.26 + idx * 0.65) *
                Math.cos(frame * 0.15 - idx * 0.35)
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
            }}
          />
        );
      })}
    </div>
  );
};
