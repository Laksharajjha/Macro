import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { ScrubbingTimelineScene, WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface ScrubbingTimelineProps {
  scene: ScrubbingTimelineScene;
  wordTimestamps: WordTimestamp[];
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export const ScrubbingTimeline: React.FC<ScrubbingTimelineProps> = ({
  scene,
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const eventFrames = useMemo(() => {
    const n = scene.events.length;
    return scene.events.map((ev, idx) => {
      if (ev.trigger_word) {
        const target = normalizeToken(ev.trigger_word);
        const match = wordTimestamps.find((w) => {
          const tok = normalizeToken(w.word);
          return tok === target || tok.includes(target);
        });
        if (match) {
          const local = Math.round((match.start_ms / 1000) * fps) - scene.start_frame;
          if (local >= 0 && local < scene.duration_frames - 8) return local;
        }
      }
      return Math.round((idx / Math.max(1, n)) * (scene.duration_frames * 0.72));
    });
  }, [scene.events, scene.start_frame, scene.duration_frames, wordTimestamps, fps]);

  let activeIdx = 0;
  for (let i = 0; i < eventFrames.length; i++) {
    if (frame >= eventFrames[i]) activeIdx = i;
  }

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
      }}
    >
      <div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          CHRONOLOGY
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 52,
            lineHeight: 1.12,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Vertically Centered Milestone Rail */}
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: isPortrait ? "column" : "row",
          gap: 24,
          willChange: "transform, opacity",
          transform: "translateZ(0)",
        }}
      >
        {scene.events.map((ev, idx) => {
          const revealFrame = eventFrames[idx];
          const isActive = idx === activeIdx;
          const isReached = frame >= revealFrame;
          const pop = spring({
            fps,
            frame: Math.max(0, frame - revealFrame),
            config: { damping: 14, stiffness: 160, mass: 0.7 },
          });

          const evColor = ev.is_negative ? COLORS.crimson : scene.accent_color;
          const cardOpacity = isActive ? 1 : isReached ? 0.85 : 0.55;
          const cardScale = isActive ? 1.03 : interpolate(pop, [0, 1], [0.96, 1]);

          return (
            <div
              key={`ms-${idx}`}
              style={{
                flex: isPortrait ? undefined : 1,
                minHeight: isPortrait ? 200 : 280,
                borderRadius: 22,
                backgroundColor: isActive ? "#171D2B" : "#121620",
                border: `2px solid ${
                  isActive ? evColor : hexToRgba(evColor, 0.35)
                }`,
                boxShadow: isActive
                  ? `0 18px 44px rgba(0,0,0,0.7), 0 0 24px ${hexToRgba(evColor, 0.25)}`
                  : "0 12px 32px rgba(0,0,0,0.5)",
                padding: isPortrait ? "26px 30px" : "28px 28px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
                opacity: cardOpacity,
                transform: `scale(${cardScale}) translateZ(0)`,
                willChange: "transform, opacity",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 22 : 20,
                    color: evColor,
                  }}
                >
                  {ev.date}
                </span>
                <span
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    backgroundColor: hexToRgba(evColor, 0.16),
                    border: `1px solid ${hexToRgba(evColor, 0.5)}`,
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: 16,
                    color: evColor,
                  }}
                >
                  {ev.impact_label}
                </span>
              </div>

              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 800,
                  fontSize: isPortrait ? 34 : 28,
                  lineHeight: 1.2,
                  color: COLORS.textPrimary,
                }}
              >
                {ev.headline}
              </div>

              {ev.description && (
                <p
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 500,
                    fontSize: isPortrait ? 24 : 21,
                    lineHeight: 1.38,
                    color: "#CBD5E1",
                    margin: 0,
                  }}
                >
                  {ev.description}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
