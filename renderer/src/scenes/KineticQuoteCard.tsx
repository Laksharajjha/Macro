import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Quote } from "lucide-react";
import type { KineticQuoteCardScene, VisualTheme } from "../types/storyboard";
import { FONTS, getThemePalette, hexToRgba } from "../theme";
import { readableTextOn } from "../theme/studioTheme";

interface KineticQuoteCardProps {
  scene: KineticQuoteCardScene;
  visualTheme?: VisualTheme;
}

export const KineticQuoteCard: React.FC<KineticQuoteCardProps> = ({
  scene,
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

  // 4-layer staggered choreography (0, 3, 6, 9)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.75 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer3 = spring({ fps, frame: Math.max(0, frame - 9), config: { damping: 15, stiffness: 175, mass: 0.7 } });

  const words = scene.quote_text.split(" ").filter(Boolean);
  const spanFrames = Math.max(12, scene.duration_frames - 10);
  const activeWordFloat = interpolate(frame, [4, spanFrames], [0, words.length], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const activeIdx = Math.floor(activeWordFloat);
  const framesPerWord = Math.max(2, spanFrames / Math.max(1, words.length));

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 140,
        paddingRight: isPortrait ? 48 : 140,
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
          maxWidth: isWordSlam ? "100%" : isPortrait ? 984 : 1320,
          borderRadius: isWordSlam ? 0 : 28,
          backgroundColor: isWordSlam ? "transparent" : palette.surface,
          border: isWordSlam ? "none" : `2px solid ${hexToRgba(palette.accent, 0.5)}`,
          boxShadow: isWordSlam ? "none" : "0 28px 72px rgba(0, 0, 0, 0.8)",
          padding: isWordSlam
            ? isPortrait
              ? "24px 8px"
              : "24px 40px"
            : isPortrait
            ? "64px 44px"
            : "68px 84px",
          display: "flex",
          flexDirection: "column",
          gap: 32,
          opacity: interpolate(layer0, [0, 1], [0, 1]),
          transform: `scale(${interpolate(layer0, [0, 1], [0.92, 1])}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Layer 1: Quote Icon */}
        {!isWordSlam && (
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              backgroundColor: hexToRgba(palette.accent, 0.16),
              border: `1.5px solid ${hexToRgba(palette.accent, 0.5)}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: layer1,
              transform: `scale(${interpolate(layer1, [0, 1], [0.75, 1])}) translate3d(0, 0, 0)`,
            }}
          >
            <Quote size={32} color={palette.accent} />
          </div>
        )}

        {/* Layer 2: Kinetic Typography with Punch Scale & Inverted Accent Pill */}
        <h2
          style={{
            fontFamily: palette.fontHeading,
            fontWeight: 900,
            fontSize: isWordSlam
              ? isPortrait
                ? 76
                : 88
              : isPortrait
              ? 50
              : 56,
            lineHeight: isWordSlam ? 1.12 : 1.24,
            margin: 0,
            letterSpacing: "-0.025em",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "12px 14px",
            opacity: layer2,
          }}
        >
          {words.map((w, idx) => {
            const isHighlighted = idx <= activeIdx;
            const isCurrent = idx === activeIdx;
            const wordHitFrame = 4 + idx * framesPerWord;
            const localPunch = Math.max(0, frame - wordHitFrame);
            const punchSpring = isCurrent
              ? spring({
                  fps,
                  frame: localPunch,
                  config: { damping: 9, stiffness: 260, mass: 0.5 },
                })
              : 0;
            const wordScale = isCurrent
              ? 1.0 + 0.15 * Math.sin(Math.min(1, punchSpring) * Math.PI * 0.65)
              : 1.0;

            return (
              <span
                key={idx}
                style={{
                  display: "inline-block",
                  padding: isCurrent ? "4px 16px" : "4px 4px",
                  borderRadius: 10,
                  backgroundColor: isCurrent ? palette.accent : "transparent",
                  color: isCurrent
                    ? readableTextOn(palette.accent)
                    : isHighlighted
                    ? palette.textPrimary
                    : palette.isLight
                    ? "#6B7280"
                    : "#64748B",
                  transform: `scale(${wordScale}) translate3d(0, 0, 0)`,
                }}
              >
                {w}
              </span>
            );
          })}
        </h2>

        {/* Layer 3: Attribution Footer */}
        {(scene.attribution || scene.sublabel) && (
          <div
            style={{
              paddingTop: 22,
              borderTop: `1px solid ${palette.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              opacity: layer3,
              transform: `translate3d(0, ${interpolate(layer3, [0, 1], [16, 0])}px, 0)`,
            }}
          >
            {scene.attribution && (
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 22,
                  color: palette.accent,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                }}
              >
                {scene.attribution}
              </div>
            )}
            {scene.sublabel && (
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 500,
                  fontSize: isPortrait ? 25 : 24,
                  color: palette.textSecondary,
                }}
              >
                {scene.sublabel}
              </div>
            )}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
