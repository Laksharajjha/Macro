import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { MedallionVersusScene as MedallionVersusSceneType } from "../types/storyboard";
import { EditorialKineticText, MedallionHero } from "../components/TactileStudio";
import { FONTS, hexToRgba } from "../theme";

interface Props {
  scene: MedallionVersusSceneType;
}

export const MedallionVersusScene: React.FC<Props> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const badgeSpring = spring({
    fps,
    frame: Math.max(0, frame - 6),
    config: { damping: 10, stiffness: 220, mass: 0.65 },
  });

  const left = scene.medallions[0] || {
    label: "ENTITY A",
    monogram: "A",
    bg_color: "#141416",
    icon_query: "",
    local_path: "",
  };
  const right = scene.medallions[1] || {
    label: "ENTITY B",
    monogram: "B",
    bg_color: scene.accent_color,
    icon_query: "",
    local_path: "",
  };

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
        alignItems: "center",
        gap: 64,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: isPortrait ? 36 : 64,
        }}
      >
        <MedallionHero
          item={left}
          size={isPortrait ? 200 : 180}
          delayFrames={2}
          accentColor={scene.accent_color}
        />

        <div
          style={{
            padding: "14px 26px",
            borderRadius: 999,
            backgroundColor: "#FFFFFF",
            border: `2px solid ${hexToRgba(scene.accent_color, 0.35)}`,
            boxShadow: "0 16px 32px rgba(0,0,0,0.1)",
            fontFamily: FONTS.mono,
            fontWeight: 800,
            fontSize: 28,
            color: scene.accent_color,
            transform: `scale(${interpolate(badgeSpring, [0, 1], [0.5, 1])})`,
            opacity: badgeSpring,
          }}
        >
          {scene.badge_label || "VS"}
        </div>

        <MedallionHero
          item={right}
          size={isPortrait ? 200 : 180}
          delayFrames={8}
          accentColor={scene.accent_color}
        />
      </div>

      <div style={{ width: "100%" }}>
        <EditorialKineticText
          text={scene.editorial_text || scene.narration_segment}
          durationFrames={scene.duration_frames}
          highlightWords={scene.highlight_words}
          accentColor={scene.accent_color}
          fontSize={isPortrait ? 62 : 54}
          align="center"
        />
      </div>
    </AbsoluteFill>
  );
};
