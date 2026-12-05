import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Globe, Newspaper } from "lucide-react";
import type { NewspaperHighlightScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface NewspaperHighlightProps {
  scene: NewspaperHighlightScene;
}

export const NewspaperHighlight: React.FC<NewspaperHighlightProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const entrance = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 150, mass: 0.75 },
  });

  const sweepStart = Math.min(12, Math.round(scene.duration_frames * 0.15));
  const sweepEnd = Math.min(
    scene.duration_frames - 8,
    sweepStart + Math.max(16, Math.round(scene.duration_frames * 0.35))
  );
  const sweepProgress = interpolate(frame, [sweepStart, sweepEnd], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const renderHeadline = () => {
    const phrase = scene.highlight_phrase.trim();
    if (!phrase) return <span>{scene.headline_text}</span>;
    const idx = scene.headline_text.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx === -1) return <span>{scene.headline_text}</span>;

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
            padding: "2px 10px",
            margin: "0 2px",
            borderRadius: 8,
            color: sweepProgress > 45 ? "#0B0B0B" : COLORS.textPrimary,
          }}
        >
          <span
            style={{
              position: "absolute",
              inset: "2px 0",
              width: `${sweepProgress}%`,
              backgroundColor: scene.accent_color,
              borderRadius: 8,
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
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 140,
        paddingRight: isPortrait ? 48 : 140,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: isPortrait ? 984 : 1320,
          alignSelf: "center",
          opacity: interpolate(entrance, [0, 1], [0, 1]),
          transform: `scale(${interpolate(entrance, [0, 1], [0.92, 1])}) translateZ(0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Crisp matte stacked backdrop card (no slow CSS blur) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 24,
            backgroundColor: "#10131C",
            border: "1px solid rgba(255,255,255,0.06)",
            transform: "translate(16px, 18px) rotate(2deg)",
          }}
        />

        {/* Foreground Document Card */}
        <div
          style={{
            position: "relative",
            borderRadius: 24,
            backgroundColor: "#13161F",
            border: `2px solid ${hexToRgba(scene.accent_color, 0.5)}`,
            boxShadow: "0 28px 72px rgba(0, 0, 0, 0.78)",
            padding: isPortrait ? "52px 42px" : "56px 64px",
            display: "flex",
            flexDirection: "column",
            gap: 32,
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
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  backgroundColor: hexToRgba(scene.accent_color, 0.16),
                  border: `1.5px solid ${hexToRgba(scene.accent_color, 0.5)}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Newspaper size={28} color={scene.accent_color} />
              </div>
              <div>
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 800,
                    fontSize: isPortrait ? 30 : 28,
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
                    color: COLORS.textSecondary,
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
                backgroundColor: "#0D1017",
                border: `1px solid ${hexToRgba(scene.accent_color, 0.4)}`,
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 18,
                color: scene.accent_color,
              }}
            >
              {scene.date_label}
            </div>
          </div>

          <h2
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 46 : 56,
              lineHeight: 1.22,
              color: COLORS.textPrimary,
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {renderHeadline()}
          </h2>
        </div>
      </div>
    </AbsoluteFill>
  );
};
