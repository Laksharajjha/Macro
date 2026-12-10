import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import type { BezelHeroScene as BezelHeroSceneType } from "../types/storyboard";
import {
  BezelShowcaseCard,
  EditorialKineticText,
} from "../components/TactileStudio";

interface Props {
  scene: BezelHeroSceneType;
}

export const BezelHeroScene: React.FC<Props> = ({ scene }) => {
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 150 : 60,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        gap: 44,
      }}
    >
      <BezelShowcaseCard
        title={scene.bezel_title}
        lines={scene.bezel_lines}
        localPath={scene.local_path}
        accentColor={scene.accent_color}
        height={isPortrait ? 780 : 520}
      />

      <div style={{ width: "100%" }}>
        <EditorialKineticText
          text={scene.editorial_text || scene.narration_segment}
          durationFrames={scene.duration_frames}
          highlightWords={scene.highlight_words}
          accentColor={scene.accent_color}
          fontSize={isPortrait ? 62 : 52}
          align="left"
        />
      </div>
    </AbsoluteFill>
  );
};
