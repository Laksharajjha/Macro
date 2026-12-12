import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { MedallionItem, WordTimestamp } from "../types/storyboard";
import { KineticPhraseOverlay } from "./KineticPhraseOverlay";
import { crispPop, FloatingBadge, PlusGrid } from "./InsiderShared";

interface MultiIconGridPopProps {
  phrases: string[];
  items: MedallionItem[];
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
}

/** 2-4 entity badges pop into a clean symmetric grid one-by-one (4-frame intervals). */
export const MultiIconGridPop: React.FC<MultiIconGridPopProps> = ({
  phrases,
  items,
  sceneStartFrame,
  durationFrames,
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const list = items.slice(0, 4);
  const cols = list.length === 4 ? 2 : Math.max(1, list.length);
  const size = isPortrait ? (cols >= 3 ? 230 : 280) : 220;

  return (
    <AbsoluteFill>
      <PlusGrid />

      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: isPortrait ? 230 : 80,
          height: isPortrait ? 360 : 220,
          display: "flex",
          alignItems: "flex-end",
        }}
      >
        <KineticPhraseOverlay
          phrases={phrases}
          sceneStartFrame={sceneStartFrame}
          durationFrames={durationFrames}
          wordTimestamps={wordTimestamps}
          fontSize={isPortrait ? 66 : 58}
          heroSize={isPortrait ? 120 : 100}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: isPortrait ? 700 : 360,
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, auto)`,
          justifyContent: "center",
          columnGap: isPortrait ? 64 : 80,
          rowGap: 56,
        }}
      >
        {list.map((item, i) => (
          <FloatingBadge
            key={`${item.label}-${i}`}
            item={item}
            size={size}
            pop={crispPop(fps, frame, 6 + i * 4)}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};
