import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import type { MedallionItem, WordTimestamp } from "../types/storyboard";
import { INSIDER_THEME } from "../theme/studioTheme";
import { KineticPhraseOverlay } from "./KineticPhraseOverlay";
import { assetSrc, clamp01, Continuity, crispPop, FloatingBadge } from "./InsiderShared";

interface FloatingHeroAnchorProps {
  phrases: string[];
  imagePath?: string;
  anchor?: MedallionItem | null;
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
  continuity: Continuity;
}

/**
 * One large floating anchor (editorial image or badge) held steady in the upper-middle
 * stage while short kinetic phrases cut rapidly underneath. Fixed absolute layout so the
 * anchor never shifts when consecutive beats change the text.
 */
export const FloatingHeroAnchor: React.FC<FloatingHeroAnchorProps> = ({
  phrases,
  imagePath = "",
  anchor = null,
  sceneStartFrame,
  durationFrames,
  wordTimestamps,
  continuity,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const enter = continuity.isContinuation ? 1 : crispPop(fps, frame, 0);
  const runFrame = frame + continuity.offset;
  const runTotal = Math.max(1, continuity.total || durationFrames);
  const kb = 1 + 0.05 * clamp01(runFrame / runTotal);
  const src = assetSrc(imagePath);
  const hasBadge = !src && anchor && (anchor.label || anchor.monogram || anchor.local_path);

  const anchorBox: React.CSSProperties = isPortrait
    ? { left: 70, right: 70, top: 210, height: 780 }
    : { left: 110, width: 820, top: 120, bottom: 160 };
  const phraseBox: React.CSSProperties = isPortrait
    ? { left: 64, right: 64, top: 1060, height: 560 }
    : { left: 1000, right: 110, top: 200, bottom: 200 };

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          ...anchorBox,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {src ? (
            <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: 28,
              overflow: "hidden",
              boxShadow: INSIDER_THEME.floatShadow,
              opacity: 1,
              transform: `translate3d(0, ${Math.round((1 - enter) * 28)}px, 0)`,
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "center 20%",
                transform: `scale(${kb})`,
              }}
            />
          </div>
        ) : hasBadge && anchor ? (
          <FloatingBadge item={anchor} size={isPortrait ? 420 : 380} pop={enter} />
        ) : null}
      </div>

      <div
        style={{
          position: "absolute",
          ...phraseBox,
          display: "flex",
          alignItems: isPortrait ? "flex-start" : "center",
        }}
      >
        <KineticPhraseOverlay
          phrases={phrases}
          sceneStartFrame={sceneStartFrame}
          durationFrames={durationFrames}
          wordTimestamps={wordTimestamps}
          fontSize={isPortrait ? 68 : 62}
          heroSize={isPortrait ? 128 : 118}
          align={isPortrait ? "center" : "left"}
        />
      </div>
    </AbsoluteFill>
  );
};
