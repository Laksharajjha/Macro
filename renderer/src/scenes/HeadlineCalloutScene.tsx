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
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  // 3D tilt-in entrance
  const entrance = spring({
    fps,
    frame,
    config: { damping: 15, stiffness: 120, mass: 0.85 },
  });

  const tiltX = interpolate(entrance, [0, 1], [14, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltY = interpolate(entrance, [0, 1], [-10, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const gentleZoom = interpolate(
    frame,
    [0, scene.duration_frames],
    [0.98, 1.05],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  // Glowing highlighter sweep + animated crimson marker underline
  const sweepStart = Math.min(18, Math.round(scene.duration_frames * 0.16));
  const sweepEnd = Math.min(
    scene.duration_frames - 10,
    sweepStart + Math.max(22, Math.round(scene.duration_frames * 0.34))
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
          {/* Highlighter sweep */}
          <span
            style={{
              position: "absolute",
              inset: "4px 0",
              width: `${sweepProgress}%`,
              background: `linear-gradient(90deg, ${COLORS.gold}, ${COLORS.cyan})`,
              borderRadius: 8,
              boxShadow: `0 0 28px ${hexToRgba(COLORS.gold, 0.55)}`,
              zIndex: 0,
            }}
          />
          {/* Animated red marker underline */}
          <span
            style={{
              position: "absolute",
              left: 4,
              bottom: -4,
              height: 4,
              width: `${sweepProgress}%`,
              backgroundColor: COLORS.crimson,
              borderRadius: 999,
              boxShadow: `0 0 12px ${hexToRgba(COLORS.crimson, 0.8)}`,
              zIndex: 2,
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
        paddingTop: isPortrait ? 140 : 80,
        paddingBottom: isPortrait ? 240 : 140,
        paddingLeft: isPortrait ? 52 : 140,
        paddingRight: isPortrait ? 52 : 140,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: isPortrait ? 960 : 1320,
          transform: `perspective(1200px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${gentleZoom})`,
          opacity: interpolate(entrance, [0, 1], [0, 1]),
        }}
      >
        {/* Stacked blurred background article #2 */}
        <div
          style={{
            ...CARD_STYLE,
            position: "absolute",
            inset: 0,
            transform: "translate(-22px, 26px) rotate(-3.2deg) scale(0.95)",
            backgroundColor: "rgba(22, 29, 45, 0.55)",
            filter: "blur(3px)",
            opacity: 0.65,
          }}
        />
        {/* Stacked blurred background article #1 */}
        <div
          style={{
            ...CARD_STYLE,
            position: "absolute",
            inset: 0,
            transform: "translate(20px, 16px) rotate(2.4deg) scale(0.97)",
            backgroundColor: "rgba(22, 29, 45, 0.72)",
            filter: "blur(1.5px)",
            opacity: 0.8,
          }}
        />

        {/* Sharp Foreground Terminal / News Card */}
        <div
          style={{
            ...CARD_STYLE,
            position: "relative",
            backgroundColor: "rgba(15, 20, 32, 0.94)",
            backdropFilter: "blur(16px)",
            willChange: "transform, opacity",
            transform: "translateZ(0)",
            padding: isPortrait ? "48px 40px" : "56px 68px",
            borderColor: hexToRgba(COLORS.gold, 0.35),
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 16,
              paddingBottom: 24,
              marginBottom: 32,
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
                  border: `1px solid ${hexToRgba(COLORS.gold, 0.4)}`,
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
                    fontSize: isPortrait ? 26 : 28,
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
                    fontSize: 17,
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
                padding: "10px 18px",
                borderRadius: 10,
                backgroundColor: COLORS.cardSurfaceElevated,
                border: `1px solid ${hexToRgba(COLORS.crimson, 0.4)}`,
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 18,
                color: COLORS.textPrimary,
              }}
            >
              {scene.date_label}
            </div>
          </div>

          <h2
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 46 : 60,
              lineHeight: 1.24,
              color: COLORS.textPrimary,
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {renderHighlightedHeadline()}
          </h2>
        </div>
      </div>
    </AbsoluteFill>
  );
};
