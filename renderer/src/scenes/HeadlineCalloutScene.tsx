import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Globe, Newspaper } from "lucide-react";
import type { HeadlineCalloutScene as HeadlineCalloutSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface HeadlineCalloutSceneProps {
  scene: HeadlineCalloutSceneType;
}

export const HeadlineCalloutScene: React.FC<HeadlineCalloutSceneProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 105, mass: 0.9 },
  });

  // Gentle zoom 1.0 -> 1.06 over the scene duration
  const gentleZoom = interpolate(
    frame,
    [0, scene.duration_frames],
    [1.0, 1.06],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  // Glowing highlighter sweep across highlight_phrase
  const sweepStart = Math.min(22, Math.round(scene.duration_frames * 0.2));
  const sweepEnd = Math.min(
    scene.duration_frames - 10,
    sweepStart + Math.max(24, Math.round(scene.duration_frames * 0.35))
  );
  const sweepProgress = interpolate(frame, [sweepStart, sweepEnd], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const renderHighlightedHeadline = () => {
    const phrase = scene.highlight_phrase.trim();
    if (!phrase) {
      return <span>{scene.headline_text}</span>;
    }
    const lowerText = scene.headline_text.toLowerCase();
    const idx = lowerText.indexOf(phrase.toLowerCase());
    if (idx === -1) {
      return <span>{scene.headline_text}</span>;
    }

    const before = scene.headline_text.slice(0, idx);
    const match = scene.headline_text.slice(idx, idx + phrase.length);
    const after = scene.headline_text.slice(idx + phrase.length);

    return (
      <>
        <span>{before}</span>
        <span
          style={{
            position: "relative",
            display: "inline-block",
            padding: "0 10px",
            margin: "0 2px",
            borderRadius: 8,
            color: sweepProgress > 45 ? COLORS.bgObsidian : COLORS.textPrimary,
          }}
        >
          <span
            style={{
              position: "absolute",
              inset: "4px 0",
              width: `${sweepProgress}%`,
              backgroundColor: COLORS.gold,
              borderRadius: 8,
              boxShadow: `0 0 28px ${hexToRgba(COLORS.gold, 0.55)}`,
              zIndex: 0,
            }}
          />
          <span style={{ position: "relative", zIndex: 1 }}>{match}</span>
        </span>
        <span>{after}</span>
      </>
    );
  };

  return (
    <AbsoluteFill
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "80px 140px 140px",
      }}
    >
      <div
        style={{
          ...CARD_STYLE,
          width: "100%",
          maxWidth: 1320,
          padding: "56px 68px",
          opacity: interpolate(entrance, [0, 1], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          transform: `scale(${gentleZoom})`,
          borderColor: hexToRgba(COLORS.gold, 0.25),
        }}
      >
        {/* Terminal / News Header Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 28,
            marginBottom: 36,
            borderBottom: `1px solid ${COLORS.cardBorder}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: hexToRgba(COLORS.gold, 0.14),
                border: `1px solid ${hexToRgba(COLORS.gold, 0.35)}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: COLORS.gold,
              }}
            >
              <Newspaper size={26} />
            </div>
            <div>
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 700,
                  fontSize: 28,
                  color: COLORS.textPrimary,
                }}
              >
                {scene.source_name}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: FONTS.mono,
                  fontSize: 18,
                  color: COLORS.textMuted,
                  marginTop: 4,
                }}
              >
                <Globe size={16} />
                <span>{scene.url_domain}</span>
              </div>
            </div>
          </div>

          <div
            style={{
              padding: "10px 20px",
              borderRadius: 10,
              backgroundColor: COLORS.cardSurfaceElevated,
              border: `1px solid ${COLORS.cardBorder}`,
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 20,
              color: COLORS.textSecondary,
            }}
          >
            {scene.date_label}
          </div>
        </div>

        {/* Headline */}
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 60,
            lineHeight: 1.24,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {renderHighlightedHeadline()}
        </h2>
      </div>
    </AbsoluteFill>
  );
};
