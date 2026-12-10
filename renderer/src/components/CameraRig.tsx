import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { TransitionType } from "../types/storyboard";

export type CameraMove =
  | TransitionType
  | "crash-zoom"
  | "3d-card-flip"
  | "slide-push";

interface CameraRigProps {
  durationFrames: number;
  transitionType?: CameraMove;
  sceneIndex?: number;
  children: React.ReactNode;
}

const MOVE_ROTATION: CameraMove[] = [
  "whip-pan",
  "crash-zoom",
  "3d-card-flip",
  "slide-push",
];

export const CameraRig: React.FC<CameraRigProps> = ({
  durationFrames,
  transitionType,
  sceneIndex = 0,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const effectiveMove: CameraMove =
    transitionType || MOVE_ROTATION[sceneIndex % MOVE_ROTATION.length];

  // Snappy spring physics: damping 12, stiffness 210, mass 0.75
  const enterSpring = spring({
    fps,
    frame,
    durationInFrames: 14,
    config: { damping: 12, stiffness: 210, mass: 0.75 },
  });

  let entryScale = 1.0;
  let entryTranslateX = 0;
  let entryTranslateY = 0;
  let entryRotateX = 0;
  let entryRotateY = 0;
  let entryOpacity = 1.0;

  switch (effectiveMove) {
    case "crash-zoom":
    case "zoom-in":
      entryScale = interpolate(enterSpring, [0, 1], [1.24, 1.0]);
      entryOpacity = interpolate(enterSpring, [0, 0.35, 1], [0.25, 1, 1]);
      break;
    case "3d-card-flip":
      entryRotateY = interpolate(enterSpring, [0, 1], [18, 0]);
      entryRotateX = interpolate(enterSpring, [0, 1], [-8, 0]);
      entryScale = interpolate(enterSpring, [0, 1], [0.9, 1.0]);
      entryOpacity = interpolate(enterSpring, [0, 0.4, 1], [0.15, 1, 1]);
      break;
    case "slide-push":
    case "slide-up":
      entryTranslateY = interpolate(enterSpring, [0, 1], [96, 0]);
      entryScale = interpolate(enterSpring, [0, 1], [0.96, 1.0]);
      entryOpacity = interpolate(enterSpring, [0, 0.4, 1], [0.2, 1, 1]);
      break;
    case "cross-fade":
      entryOpacity = interpolate(enterSpring, [0, 1], [0.0, 1.0]);
      entryScale = interpolate(enterSpring, [0, 1], [1.05, 1.0]);
      break;
    case "whip-pan":
    default: {
      const dir = sceneIndex % 2 === 0 ? 1 : -1;
      entryTranslateX = interpolate(enterSpring, [0, 1], [88 * dir, 0]);
      entryScale = interpolate(enterSpring, [0, 1], [1.12, 1.0]);
      entryRotateY = interpolate(enterSpring, [0, 1], [-6 * dir, 0]);
      break;
    }
  }

  // Continuous handheld float (sin/cos translate + 0.4deg rotation) + subtle push-in
  const t = frame / Math.max(1, fps);
  const floatX = Math.sin(t * 1.4 + sceneIndex) * 4.5;
  const floatY = Math.cos(t * 1.1 + sceneIndex * 0.7) * 4.0;
  const floatRotZ = Math.sin(t * 0.9 + sceneIndex) * 0.4;
  const driftScale = interpolate(
    frame,
    [0, Math.max(1, durationFrames)],
    [1.0, 1.035],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const combinedScale = entryScale * driftScale;

  return (
    <AbsoluteFill
      style={{
        opacity: entryOpacity,
        transformOrigin: "center center",
        transform: `perspective(1400px) translate3d(${entryTranslateX + floatX}px, ${
          entryTranslateY + floatY
        }px, 0) scale(${combinedScale}) rotateX(${entryRotateX}deg) rotateY(${entryRotateY}deg) rotateZ(${floatRotZ}deg)`,
        willChange: "transform, opacity",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
