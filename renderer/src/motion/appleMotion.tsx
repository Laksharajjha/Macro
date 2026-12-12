import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";

export const APPLE_SPRING_CONFIG = {
  damping: 28,
  stiffness: 180,
  mass: 0.9,
} as const;

export function appleSpring(
  fps: number,
  frame: number,
  delayFrames: number = 0
): number {
  return spring({
    fps,
    frame: Math.max(0, frame - delayFrames),
    config: APPLE_SPRING_CONFIG,
  });
}

export function appleEase(
  frame: number,
  startFrame: number,
  durationFrames: number
): number {
  return interpolate(
    frame,
    [startFrame, startFrame + Math.max(1, durationFrames)],
    [0, 1],
    {
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );
}

interface MaskedLineRevealProps {
  lines: string[];
  delayFrames?: number;
  staggerFrames?: number;
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  align?: "left" | "center";
  fontWeight?: number;
}

/**
 * Apple Keynote-style masked line reveal: each line rises smoothly out of
 * an invisible overflow-hidden baseline with critically damped spring physics.
 */
export const MaskedLineReveal: React.FC<MaskedLineRevealProps> = ({
  lines,
  delayFrames = 0,
  staggerFrames = 4,
  fontSize = 54,
  lineHeight = 1.12,
  color = STUDIO_THEME.textOnLightPrimary,
  align = "left",
  fontWeight = 700,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: align === "center" ? "center" : "flex-start",
        gap: 4,
        width: "100%",
      }}
    >
      {lines.filter(Boolean).map((line, idx) => {
        const p = appleSpring(fps, frame, delayFrames + idx * staggerFrames);
        const yPct = interpolate(p, [0, 1], [105, 0]);
        const opacity = interpolate(p, [0, 0.25, 1], [0, 1, 1]);

        return (
          <div
            key={`${idx}-${line.slice(0, 12)}`}
            style={{
              overflow: "hidden",
              width: "100%",
              textAlign: align,
            }}
          >
            <div
              style={{
                fontFamily: APPLE_FONT_STACK,
                fontWeight,
                fontSize,
                lineHeight,
                letterSpacing: "-0.035em",
                color,
                opacity,
                transform: `translate3d(0, ${yPct}%, 0)`,
                willChange: "transform, opacity",
              }}
            >
              {line}
            </div>
          </div>
        );
      })}
    </div>
  );
};
