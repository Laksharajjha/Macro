import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Globe, Newspaper } from "lucide-react";
import type { NewspaperHighlightScene, VisualTheme } from "../types/storyboard";
import { COLORS, FONTS, getThemePalette, hexToRgba } from "../theme";

interface NewspaperHighlightProps {
  scene: NewspaperHighlightScene;
  visualTheme?: VisualTheme;
}

export const NewspaperHighlight: React.FC<NewspaperHighlightProps> = ({
  scene,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);

  // 4-layer staggered choreography (0, 3, 6, 9)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.75 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 190, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 14, stiffness: 180, mass: 0.7 } });
  const layer3 = spring({ fps, frame: Math.max(0, frame - 9), config: { damping: 15, stiffness: 175, mass: 0.7 } });

  // 3D perspective card tilt settling smoothly
  const rotX = interpolate(layer0, [0, 1], [10, 1.5]);
  const rotY = interpolate(layer0, [0, 1], [-8, -1.5]);

  // Multi-pass highlighter sweep
  const sweepStart = Math.min(10, Math.round(scene.duration_frames * 0.14));
  const sweepEnd = Math.min(
    scene.duration_frames - 8,
    sweepStart + Math.max(16, Math.round(scene.duration_frames * 0.36))
  );
  const sweepProgress = interpolate(frame, [sweepStart, sweepEnd], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const renderHeadline = () => {
    const phrase = scene.highlight_phrase.trim();
    const words = scene.headline_text.split(" ");
    const idx = phrase
      ? scene.headline_text.toLowerCase().indexOf(phrase.toLowerCase())
      : -1;

    if (idx === -1) {
      return words.map((w, i) => {
        const wSpring = spring({
          fps,
          frame: Math.max(0, frame - (4 + Math.floor(i / 2) * 2)),
          config: { damping: 16, stiffness: 200, mass: 0.6 },
        });
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              marginRight: 10,
              opacity: wSpring,
              transform: `translate3d(0, ${interpolate(wSpring, [0, 1], [12, 0])}px, 0)`,
            }}
          >
            {w}
          </span>
        );
      });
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
            padding: "2px 12px",
            margin: "0 2px",
            borderRadius: 6,
            color: sweepProgress > 42 ? "#0B0B0B" : COLORS.textPrimary,
          }}
        >
          {/* Pass 1: skewed highlighter marker */}
          <span
            style={{
              position: "absolute",
              inset: "2px 0",
              width: `${sweepProgress}%`,
              backgroundColor: scene.accent_color,
              borderRadius: 6,
              transform: "skewX(-8deg)",
              zIndex: 0,
            }}
          />
          {/* Pass 2: subtle underline accent */}
          <span
            style={{
              position: "absolute",
              left: 0,
              bottom: 0,
              height: 4,
              width: `${Math.min(100, sweepProgress * 1.15)}%`,
              backgroundColor: "#FFFFFF",
              opacity: 0.55,
              transform: "skewX(-8deg)",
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
          opacity: interpolate(layer0, [0, 1], [0, 1]),
          transform: `perspective(1200px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${interpolate(
            layer0,
            [0, 1],
            [0.92, 1]
          )}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Stacked backdrop card */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 24,
            backgroundColor: palette.surfaceAlt,
            border: `1px solid ${palette.border}`,
            transform: "translate(16px, 18px) rotate(2deg)",
          }}
        />

        {/* Foreground Document Card with Crisp Paper-Grain SVG Pattern */}
        <div
          style={{
            position: "relative",
            borderRadius: 24,
            backgroundColor: palette.surface,
            border: `2px solid ${hexToRgba(palette.accent, 0.5)}`,
            boxShadow: palette.isLight ? "0 20px 48px rgba(0, 0, 0, 0.14)" : "0 28px 72px rgba(0, 0, 0, 0.78)",
            padding: isPortrait ? "52px 42px" : "56px 64px",
            display: "flex",
            flexDirection: "column",
            gap: 32,
            overflow: "hidden",
          }}
        >
          {/* SVG Paper-Grain Dot Hatch (zero CSS blur) */}
          <svg
            width="100%"
            height="100%"
            style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.22 }}
          >
            <defs>
              <pattern id="paper-grain" width="16" height="16" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="3" r="0.8" fill="rgba(255,255,255,0.28)" />
                <circle cx="11" cy="12" r="0.7" fill="rgba(255,255,255,0.18)" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#paper-grain)" />
          </svg>

          {/* Layer 1: Masthead & Date Pill */}
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 16,
              paddingBottom: 24,
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              opacity: layer1,
              transform: `translate3d(0, ${interpolate(layer1, [0, 1], [-14, 0])}px, 0)`,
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
                padding: "8px 18px",
                borderRadius: 999,
                backgroundColor: hexToRgba(scene.accent_color, 0.16),
                border: `1.5px solid ${hexToRgba(scene.accent_color, 0.55)}`,
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 18,
                color: scene.accent_color,
              }}
            >
              {scene.date_label}
            </div>
          </div>

          {/* Layer 2: Staggered Headline + Skewed Highlighter */}
          <h2
            style={{
              position: "relative",
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 44 : 50,
              lineHeight: 1.24,
              color: COLORS.textPrimary,
              margin: 0,
              letterSpacing: "-0.02em",
              opacity: layer2,
              transform: `translate3d(0, ${interpolate(layer2, [0, 1], [18, 0])}px, 0)`,
            }}
          >
            {renderHeadline()}
          </h2>

          {/* Layer 3: Editorial Stamp Footer */}
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: 14,
              borderTop: "1px dashed rgba(255,255,255,0.1)",
              fontFamily: FONTS.mono,
              fontSize: 16,
              color: COLORS.textSecondary,
              opacity: layer3,
            }}
          >
            <span>VERIFIED DISPATCH</span>
            <span style={{ color: scene.accent_color }}>KEY EXCERPT</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
