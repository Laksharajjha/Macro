import React from "react";
import { AbsoluteFill } from "remotion";
import { loadFont } from "@remotion/google-fonts/Inter";
import { TrendingUp } from "lucide-react";
import type { VideoStoryboard } from "./types/storyboard";

const { fontFamily } = loadFont();

export const MacroPulseComposition: React.FC<VideoStoryboard> = ({
  title,
  scenes,
}) => {
  const firstScene = scenes[0];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0F17",
        color: "#F8FAFC",
        fontFamily,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 80,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          color: "#00F5D4",
          fontSize: 28,
          fontWeight: 600,
          marginBottom: 24,
        }}
      >
        <TrendingUp size={36} />
        <span>MACRO PULSE FACTORY</span>
      </div>
      <h1 style={{ fontSize: 64, fontWeight: 700, margin: 0, textAlign: "center" }}>
        {title}
      </h1>
      {firstScene && (
        <p style={{ fontSize: 28, color: "#94A3B8", marginTop: 24 }}>
          {firstScene.narration_segment}
        </p>
      )}
    </AbsoluteFill>
  );
};
