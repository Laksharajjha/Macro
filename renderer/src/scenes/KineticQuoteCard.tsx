import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Quote } from "lucide-react";
import type { KineticQuoteCardScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface KineticQuoteCardProps {
  scene: KineticQuoteCardScene;
}

export const KineticQuoteCard: React.FC<KineticQuoteCardProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const cardSpring = spring({
    fps,
    frame,
    config: { damping: 15, stiffness: 150, mass: 0.75 },
  });

  const words = scene.quote_text.split(" ");
  const activeWordFloat = interpolate(
    frame,
    [4, Math.max(12, scene.duration_frames - 10)],
    [0, words.length],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );
  const activeIdx = Math.floor(activeWordFloat);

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
          maxWidth: isPortrait ? 984 : 1320,
          borderRadius: 28,
          backgroundColor: "#13161F",
          border: `2px solid ${hexToRgba(scene.accent_color, 0.5)}`,
          boxShadow: "0 28px 72px rgba(0, 0, 0, 0.8)",
          padding: isPortrait ? "64px 44px" : "68px 84px",
          display: "flex",
          flexDirection: "column",
          gap: 32,
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.92, 1])}) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 16,
            backgroundColor: hexToRgba(scene.accent_color, 0.16),
            border: `1.5px solid ${hexToRgba(scene.accent_color, 0.5)}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Quote size={32} color={scene.accent_color} />
        </div>

        {/* Bold Editorial Statement (48px-60px) with Word-by-Word Emphasis */}
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 52 : 58,
            lineHeight: 1.2,
            margin: 0,
            letterSpacing: "-0.02em",
            display: "flex",
            flexWrap: "wrap",
            gap: "10px 14px",
          }}
        >
          {words.map((w, idx) => {
            const isHighlighted = idx <= activeIdx;
            const isCurrent = idx === activeIdx;
            return (
              <span
                key={idx}
                style={{
                  color: isCurrent
                    ? scene.accent_color
                    : isHighlighted
                    ? COLORS.textPrimary
                    : "#64748B",
                }}
              >
                {w}
              </span>
            );
          })}
        </h2>

        {(scene.attribution || scene.sublabel) && (
          <div
            style={{
              paddingTop: 22,
              borderTop: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {scene.attribution && (
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 22,
                  color: scene.accent_color,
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
                  color: COLORS.textSecondary,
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
