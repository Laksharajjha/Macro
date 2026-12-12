import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import type { MedallionItem } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME, safeTextColor } from "../theme/studioTheme";
import { assetSrc, clamp01, Continuity, crispPop, FloatingBadge, PlusGrid } from "./InsiderShared";

interface CornerFramedBulletRevealProps {
  title?: string;
  bullets: string[];
  cornerItems: MedallionItem[];
  imagePath?: string;
  durationFrames: number;
  continuity: Continuity;
}

/**
 * Oversized cropped anchors peek from the top-left and bottom-right corners on a subtle
 * "+" grid while ✦ bullet lines snap in one-by-one on a ~0.75s cadence.
 */
export const CornerFramedBulletReveal: React.FC<CornerFramedBulletRevealProps> = ({
  title = "",
  bullets,
  cornerItems,
  imagePath = "",
  durationFrames,
  continuity,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const enterA = continuity.isContinuation ? 1 : crispPop(fps, frame, 0);
  const enterB = continuity.isContinuation ? 1 : crispPop(fps, frame, 3);
  const titleP = crispPop(fps, frame, 2);
  const src = assetSrc(imagePath);
  const list = bullets.slice(0, 4);
  const cadence = Math.max(8, Math.min(22, Math.floor((durationFrames - 12) / Math.max(1, list.length))));

  const topLeft = cornerItems[0];
  const bottomRight = cornerItems[1] ?? cornerItems[0];

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <PlusGrid />

      {/* Top-left corner anchor */}
      <div
        style={{
          position: "absolute",
          top: -110,
          left: -150,
          transform: `translate3d(${Math.round((1 - enterA) * -80)}px, ${Math.round((1 - enterA) * -80)}px, 0)`,
        }}
      >
        {src ? (
          <div
            style={{
              width: 560,
              height: 560,
              borderRadius: 48,
              overflow: "hidden",
              boxShadow: INSIDER_THEME.floatShadow,
            }}
          >
            <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        ) : topLeft ? (
          <FloatingBadge item={topLeft} size={isPortrait ? 500 : 420} showLabel={false} />
        ) : null}
      </div>

      {/* Bottom-right corner anchor */}
      {bottomRight ? (
        <div
          style={{
            position: "absolute",
            bottom: isPortrait ? 290 : 60,
            right: -150,
            transform: `translate3d(${Math.round((1 - enterB) * 80)}px, ${Math.round((1 - enterB) * 80)}px, 0)`,
          }}
        >
          <FloatingBadge item={bottomRight} size={isPortrait ? 420 : 340} showLabel={false} />
        </div>
      ) : null}

      {/* Title + snapping ✦ bullets */}
      <div
        style={{
          position: "absolute",
          left: isPortrait ? 72 : 520,
          right: isPortrait ? 72 : 420,
          top: isPortrait ? 500 : 220,
          display: "flex",
          flexDirection: "column",
          gap: 34,
        }}
      >
        {title ? (
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 64 : 56,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              color: safeTextColor("light", "primary"),
              opacity: clamp01(titleP * 1.4),
              transform: `translate3d(0, ${Math.round((1 - titleP) * 14)}px, 0)`,
            }}
          >
            {title}
          </div>
        ) : null}
        {list.map((b, i) => {
          const r = 8 + i * cadence;
          const prog = clamp01((frame - r) / 2);
          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 20,
                opacity: prog,
                transform: `translate3d(${Math.round((1 - prog) * 18)}px, 0, 0)`,
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 900,
                  fontSize: isPortrait ? 42 : 36,
                  color: INSIDER_THEME.accent,
                }}
              >
                ✦
              </span>
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 600,
                  fontSize: isPortrait ? 46 : 40,
                  lineHeight: 1.18,
                  letterSpacing: "-0.025em",
                  color: safeTextColor("light", "primary"),
                }}
              >
                {b}
              </span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
