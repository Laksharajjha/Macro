import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { ScrubbingTimelineScene, VisualTheme, WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, getThemePalette, hexToRgba } from "../theme";

interface ScrubbingTimelineProps {
  scene: ScrubbingTimelineScene;
  wordTimestamps: WordTimestamp[];
  visualTheme?: VisualTheme;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export const ScrubbingTimeline: React.FC<ScrubbingTimelineProps> = ({
  scene,
  wordTimestamps,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);

  // 4-layer staggered entrance (0, 3, 6)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });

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

  // Spine draw progress
  const spineProgress = interpolate(
    frame,
    [0, Math.max(20, Math.round(scene.duration_frames * 0.78))],
    [0, 100],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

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
            opacity: layer0,
            transform: `translate3d(0, ${interpolate(layer0, [0, 1], [-14, 0])}px, 0)`,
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
            opacity: layer1,
            transform: `translate3d(0, ${interpolate(layer1, [0, 1], [18, 0])}px, 0)`,
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Vertically Centered Milestone Rail with Animated Spine + Radar Pulse */}
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: isPortrait ? "column" : "row",
          gap: 24,
          paddingLeft: isPortrait ? 42 : 0,
          paddingTop: isPortrait ? 0 : 36,
          willChange: "transform, opacity",
          transform: "translate3d(0, 0, 0)",
        }}
      >
        {/* Animated Spine Track & Progress Fill */}
        {isPortrait ? (
          <div
            style={{
              position: "absolute",
              left: 14,
              top: 24,
              bottom: 24,
              width: 4,
              backgroundColor: "rgba(255,255,255,0.08)",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: "100%",
                height: `${spineProgress}%`,
                backgroundColor: scene.accent_color,
              }}
            />
          </div>
        ) : (
          <div
            style={{
              position: "absolute",
              top: 14,
              left: 24,
              right: 24,
              height: 4,
              backgroundColor: "rgba(255,255,255,0.08)",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${spineProgress}%`,
                backgroundColor: scene.accent_color,
              }}
            />
          </div>
        )}

        {scene.events.map((ev, idx) => {
          const revealFrame = eventFrames[idx];
          const isActive = idx === activeIdx;
          const isReached = frame >= revealFrame;
          const localActiveFrame = Math.max(0, frame - revealFrame);
          const pop = spring({
            fps,
            frame: localActiveFrame,
            config: { damping: 12, stiffness: 195, mass: 0.7 },
          });

          const evColor = ev.is_negative ? COLORS.crimson : scene.accent_color;
          const cardOpacity = isActive ? 1 : isReached ? 0.78 : 0.55;
          const cardScale = isActive
            ? 1.0 + 0.03 * pop
            : interpolate(pop, [0, 1], [0.96, 1]);

          // Radar pulse ring on active year dot
          const radarCycle = (localActiveFrame % 24) / 24;
          const radarScale = 1 + radarCycle * 1.4;
          const radarOpacity = isActive ? (1 - radarCycle) * 0.75 : 0;

          return (
            <div
              key={`ms-${idx}`}
              style={{
                position: "relative",
                flex: isPortrait ? undefined : 1,
                minHeight: isPortrait ? 200 : 280,
                borderRadius: 22,
                backgroundColor: isActive ? palette.surface : palette.surfaceAlt,
                border: `2px solid ${
                  isActive ? evColor : hexToRgba(evColor, 0.35)
                }`,
                boxShadow: isActive
                  ? "0 20px 48px rgba(0,0,0,0.75)"
                  : "0 12px 32px rgba(0,0,0,0.5)",
                padding: isPortrait ? "26px 30px" : "28px 28px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
                opacity: cardOpacity,
                transform: `scale(${cardScale}) translate3d(0, 0, 0)`,
                willChange: "transform, opacity",
              }}
            >
              {/* Spine Year Dot + Radar Pulse Ring */}
              <div
                style={{
                  position: "absolute",
                  left: isPortrait ? -38 : "50%",
                  top: isPortrait ? 32 : -30,
                  marginLeft: isPortrait ? 0 : -10,
                  width: 20,
                  height: 20,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    width: 20,
                    height: 20,
                    borderRadius: "50%",
                    border: `2px solid ${evColor}`,
                    opacity: radarOpacity,
                    transform: `scale(${radarScale})`,
                  }}
                />
                <div
                  style={{
                    width: isActive ? 16 : 12,
                    height: isActive ? 16 : 12,
                    borderRadius: "50%",
                    backgroundColor: isReached ? evColor : "#1E293B",
                    border: "2px solid #0B0B0B",
                  }}
                />
              </div>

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
                  fontSize: isPortrait ? 34 : 30,
                  lineHeight: 1.2,
                  color: COLORS.textPrimary,
                }}
              >
                {ev.headline}
              </div>

              {ev.description && (
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 500,
                    fontSize: isPortrait ? 24 : 21,
                    lineHeight: 1.38,
                    color: "#CBD5E1",
                  }}
                >
                  {ev.description}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
