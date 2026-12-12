import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { FullBleedDocumentCut as FullBleedDocumentCutType } from "../types/storyboard";
import { FONTS, hexToRgba } from "../theme";
import { readableTextOn, safeTextColor } from "../theme/studioTheme";

interface Props {
  scene: FullBleedDocumentCutType;
}

export const FullBleedDocumentCut: React.FC<Props> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const enter = spring({
    fps,
    frame,
    config: { damping: 14, stiffness: 190, mass: 0.7 },
  });

  const sweepPct = interpolate(
    frame,
    [6, Math.max(20, Math.round(scene.duration_frames * 0.48))],
    [0, 100],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const renderHeadline = () => {
    const headline = scene.headline_text || scene.narration_segment;
    const phrase = scene.highlight_phrase.trim();
    if (!phrase) return <span>{headline}</span>;
    const idx = headline.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx === -1) return <span>{headline}</span>;

    const before = headline.slice(0, idx);
    const match = headline.slice(idx, idx + phrase.length);
    const after = headline.slice(idx + phrase.length);

    return (
      <>
        <span>{before}</span>
        <span
          style={{
            position: "relative",
            display: "inline-block",
            padding: "2px 12px",
            color:
              sweepPct > 45
                ? readableTextOn(scene.accent_color)
                : safeTextColor("light", "primary"),
          }}
        >
          <span
            style={{
              position: "absolute",
              inset: "2px 0",
              width: `${sweepPct}%`,
              backgroundColor: scene.accent_color,
              borderRadius: 6,
              transform: "skewX(-6deg)",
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
        backgroundColor: "#F4EFE6",
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 140,
        paddingRight: isPortrait ? 52 : 140,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: 20,
          borderBottom: "2px solid rgba(20,20,19,0.18)",
          opacity: enter,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 800,
            fontSize: 22,
            color: "#141413",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {scene.source_name}
        </span>
        <span
          style={{
            padding: "6px 16px",
            borderRadius: 999,
            backgroundColor: hexToRgba(scene.accent_color, 0.14),
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
          }}
        >
          {scene.date_label}
        </span>
      </div>

      <h2
        style={{
          fontFamily: "'Georgia', 'Times New Roman', serif",
          fontWeight: 700,
          fontSize: isPortrait ? 58 : 62,
          lineHeight: 1.2,
          color: "#141413",
          margin: 0,
          opacity: enter,
          transform: `translate3d(0, ${interpolate(enter, [0, 1], [24, 0])}px, 0)`,
        }}
      >
        {renderHeadline()}
      </h2>

      {scene.editorial_note && (
        <p
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 600,
            fontSize: isPortrait ? 28 : 26,
            lineHeight: 1.4,
            color: "#4A463F",
            margin: 0,
            opacity: enter,
          }}
        >
          {scene.editorial_note}
        </p>
      )}
    </AbsoluteFill>
  );
};
