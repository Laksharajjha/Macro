import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { TransitionType } from "../types/storyboard";
import { APPLE_SPRING_CONFIG } from "../motion/appleMotion";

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

/**
 * Pixel-locked Apple Keynote camera rig:
 * Smooth critically damped entrance with zero continuous sub-pixel scaling or rotation shimmer.
 */
export const CameraRig: React.FC<CameraRigProps> = ({
  transitionType = "slide-up",
  sceneIndex = 0,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterSpring = spring({
    fps,
    frame,
    durationInFrames: 12,
    config: APPLE_SPRING_CONFIG,
  });

  let entryTranslateX = 0;
  let entryTranslateY = 0;
  const entryOpacity = interpolate(enterSpring, [0, 0.35, 1], [0, 1, 1]);

  switch (transitionType) {
    case "whip-pan": {
      const dir = sceneIndex % 2 === 0 ? 1 : -1;
      entryTranslateX = Math.round(interpolate(enterSpring, [0, 1], [32 * dir, 0]));
      break;
    }
    case "cross-fade":
    case "zoom-in":
    case "crash-zoom":
      break;
    case "slide-push":
    case "slide-up":
    case "3d-card-flip":
    default:
      entryTranslateY = Math.round(interpolate(enterSpring, [0, 1], [24, 0]));
      break;
  }

  return (
    <AbsoluteFill
      style={{
        opacity: entryOpacity,
        transform: `translate3d(${entryTranslateX}px, ${entryTranslateY}px, 0)`,
        willChange: "transform, opacity",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
