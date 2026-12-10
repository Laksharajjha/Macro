import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { EditorialStatSlam as EditorialStatSlamType } from "../types/storyboard";
import { EditorialKineticText } from "../components/TactileStudio";
import { FONTS, hexToRgba } from "../theme";

interface Props {
  scene: EditorialStatSlamType;
}

function formatStat(current: number, target: number): string {
  if (Number.isInteger(target)) {
    return Math.round(current).toLocaleString("en-US");
  }
  const dec = (target.toString().split(".")[1] ?? "").length;
  return current.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, Math.max(1, dec)),
    maximumFractionDigits: Math.min(2, Math.max(1, dec)),
  });
}

export const EditorialStatSlam: React.FC<Props> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const statSpring = spring({
    fps,
    frame,
    config: { damping: 12, stiffness: 200, mass: 0.75 },
  });
  const roll = interpolate(
    frame,
    [0, Math.max(14, Math.round(scene.duration_frames * 0.45))],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const eased = 1 - Math.pow(1 - roll, 3);
  const currentVal = interpolate(eased, [0, 1], [0, scene.stat_value]);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: 36,
      }}
    >
      {scene.eyebrow && (
        <div
          style={{
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: "#FFFFFF",
            border: `1.5px solid ${hexToRgba(scene.accent_color, 0.35)}`,
            boxShadow: "0 10px 24px rgba(0,0,0,0.06)",
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 20,
            color: scene.accent_color,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            opacity: statSpring,
          }}
        >
          {scene.eyebrow}
        </div>
      )}

      <div
        style={{
          fontFamily: FONTS.sans,
          fontWeight: 900,
          fontSize: isPortrait ? 176 : 192,
          lineHeight: 0.95,
          letterSpacing: "-0.05em",
          color: scene.accent_color,
          fontVariantNumeric: "tabular-nums",
          transform: `scale(${interpolate(statSpring, [0, 1], [0.84, 1])})`,
          opacity: statSpring,
        }}
      >
        {scene.prefix}
        {formatStat(currentVal, scene.stat_value)}
        {scene.suffix}
      </div>

      <EditorialKineticText
        text={scene.editorial_text || scene.narration_segment}
        durationFrames={scene.duration_frames}
        highlightWords={scene.highlight_words}
        accentColor={scene.accent_color}
        fontSize={isPortrait ? 60 : 52}
        align="left"
      />
    </AbsoluteFill>
  );
};
