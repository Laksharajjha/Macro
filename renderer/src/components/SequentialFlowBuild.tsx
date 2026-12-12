import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { MedallionItem, WordTimestamp } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME, safeTextColor } from "../theme/studioTheme";
import { KineticPhraseOverlay } from "./KineticPhraseOverlay";
import { crispPop, FloatingBadge, PlusGrid } from "./InsiderShared";

interface SequentialFlowBuildProps {
  phrases: string[];
  left: MedallionItem;
  right: MedallionItem;
  resultStat?: string;
  resultLabel?: string;
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
}

/**
 * Asset A pops in on the left, a crisp vector arrow draws rightward, Asset B pops in on the
 * right, then the resulting stat reveals underneath — sequenced across the beat.
 */
export const SequentialFlowBuild: React.FC<SequentialFlowBuildProps> = ({
  phrases,
  left,
  right,
  resultStat = "",
  resultLabel = "",
  sceneStartFrame,
  durationFrames,
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const d = Math.max(30, durationFrames);

  const aPop = crispPop(fps, frame, 2);
  const arrow = interpolate(frame, [Math.round(d * 0.18), Math.round(d * 0.42)], [0, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bPop = crispPop(fps, frame, Math.round(d * 0.42));
  const statPop = crispPop(fps, frame, Math.round(d * 0.58));

  const shaftLen = 198;
  const badgeSize = isPortrait ? 250 : 220;

  return (
    <AbsoluteFill>
      <PlusGrid />

      {phrases.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 64,
            right: 64,
            top: isPortrait ? 230 : 90,
            height: isPortrait ? 300 : 200,
            display: "flex",
            alignItems: "flex-end",
          }}
        >
          <KineticPhraseOverlay
            phrases={phrases}
            sceneStartFrame={sceneStartFrame}
            durationFrames={durationFrames}
            wordTimestamps={wordTimestamps}
            fontSize={isPortrait ? 64 : 56}
            heroSize={isPortrait ? 110 : 96}
            revealWindow={[0.02, 0.5]}
          />
        </div>
      )}

      {/* A -> arrow -> B row */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: isPortrait ? 640 : 380,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          gap: isPortrait ? 20 : 60,
        }}
      >
        <FloatingBadge item={left} size={badgeSize} pop={aPop} />
        <svg width="240" height={badgeSize} viewBox={`0 0 240 ${badgeSize}`}>
          <g transform={`translate(0, ${Math.round(badgeSize / 2 - 60)})`}>
            <path
              d="M 16 60 L 214 60"
              fill="none"
              stroke={INSIDER_THEME.ink}
              strokeWidth={9}
              strokeLinecap="round"
              strokeDasharray={shaftLen}
              strokeDashoffset={shaftLen * (1 - arrow)}
            />
            <path
              d="M 188 32 L 220 60 L 188 88"
              fill="none"
              stroke={INSIDER_THEME.ink}
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={arrow > 0.92 ? 1 : 0}
            />
          </g>
        </svg>
        <FloatingBadge item={right} size={badgeSize} pop={bPop} />
      </div>

      {/* Resulting stat */}
      {resultStat ? (
        <div
          style={{
            position: "absolute",
            left: 64,
            right: 64,
            top: isPortrait ? 1110 : 760,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
            opacity: Math.min(1, statPop * 1.4),
            transform: `translate3d(0, ${Math.round((1 - statPop) * 26)}px, 0)`,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 900,
              fontSize: isPortrait ? 132 : 112,
              lineHeight: 1,
              letterSpacing: "-0.05em",
              color: safeTextColor("light", "primary"),
            }}
          >
            {resultStat}
          </div>
          {resultLabel ? (
            <div
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 600,
                fontSize: isPortrait ? 36 : 32,
                letterSpacing: "-0.02em",
                color: safeTextColor("light", "secondary"),
              }}
            >
              {resultLabel}
            </div>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
