import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import type { TactileExplainerScene as TactileExplainerSceneType } from "../types/storyboard";
import {
  BezelShowcaseCard,
  EditorialKineticText,
  MedallionDuo,
} from "../components/TactileStudio";

interface Props {
  scene: TactileExplainerSceneType;
}

export const TactileExplainerScene: React.FC<Props> = ({ scene }) => {
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 130 : 54,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        gap: isPortrait ? 32 : 24,
      }}
    >
      {/* Zone 1: Top 3D White-Bezeled UI / Photo Card */}
      <BezelShowcaseCard
        title={scene.bezel_title}
        subtitle={scene.bezel_subtitle}
        lines={scene.bezel_lines}
        localPath={scene.local_path}
        accentColor={scene.accent_color}
        height={isPortrait ? 540 : 420}
      />

      {/* Zone 2: Middle Circular 3D Medallions */}
      <MedallionDuo
        items={scene.medallions}
        accentColor={scene.accent_color}
        size={isPortrait ? 180 : 140}
      />

      {/* Zone 3: Bottom Editorial Kinetic Typography */}
      <div style={{ width: "100%" }}>
        <EditorialKineticText
          text={scene.editorial_text || scene.narration_segment}
          durationFrames={scene.duration_frames}
          highlightWords={scene.highlight_words}
          accentColor={scene.accent_color}
          fontSize={isPortrait ? 60 : 52}
          align="left"
        />
      </div>
    </AbsoluteFill>
  );
};
