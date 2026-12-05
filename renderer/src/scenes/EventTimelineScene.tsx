import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  EventTimelineScene as EventTimelineSceneType,
  WordTimestamp,
} from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface EventTimelineSceneProps {
  scene: EventTimelineSceneType;
  wordTimestamps: WordTimestamp[];
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export const EventTimelineScene: React.FC<EventTimelineSceneProps> = ({
  scene,
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  // Determine reveal frame for each event (synced to trigger_word or evenly spaced)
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
          const localFrame =
            Math.round((match.start_ms / 1000) * fps) - scene.start_frame;
          if (localFrame >= 0 && localFrame < scene.duration_frames - 10) {
            return localFrame;
          }
        }
      }
      return Math.round((idx / Math.max(1, n)) * (scene.duration_frames * 0.72));
    });
  }, [scene.events, scene.start_frame, scene.duration_frames, wordTimestamps, fps]);

  // Determine which event is currently active for camera panning
  let activeIdx = 0;
  for (let i = 0; i < eventFrames.length; i++) {
    if (frame >= eventFrames[i]) {
      activeIdx = i;
    }
  }

  const stepSize = isPortrait ? 300 : 460;
  const targetPan = -activeIdx * stepSize;
  const smoothPan = interpolate(
    frame,
    [0, scene.duration_frames],
    [0, -(scene.events.length - 1) * stepSize * 0.72],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );
  const panOffset = targetPan * 0.45 + smoothPan * 0.55;

  const headerOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 140 : 72,
        paddingBottom: isPortrait ? 240 : 130,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ opacity: headerOpacity, marginBottom: 28 }}>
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
          SHOCK TIMELINE
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 42 : 48,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Scrolling Timeline Viewport */}
      <div
        style={{
          ...CARD_STYLE,
          backgroundColor: "rgba(17, 22, 34, 0.88)",
          backdropFilter: "blur(14px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          flex: 1,
          position: "relative",
          overflow: "hidden",
          padding: isPortrait ? "36px 28px" : "44px 48px",
        }}
      >
        {isPortrait ? (
          /* Vertical Scrolling Timeline for 9:16 */
          <div
            style={{
              position: "relative",
              transform: `translateY(${Math.max(
                -(scene.events.length - 2) * 260,
                panOffset * 0.55
              )}px)`,
            }}
          >
            {/* Vertical Spine */}
            <div
              style={{
                position: "absolute",
                left: 26,
                top: 20,
                bottom: 20,
                width: 4,
                borderRadius: 999,
                background: `linear-gradient(180deg, ${scene.accent_color}, ${COLORS.crimson})`,
                opacity: 0.45,
              }}
            />

            <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
              {scene.events.map((ev, idx) => {
                const revealFrame = eventFrames[idx];
                const pop = spring({
                  fps,
                  frame: Math.max(0, frame - revealFrame),
                  config: { damping: 14, stiffness: 150, mass: 0.75 },
                });
                const evColor = ev.is_negative ? COLORS.crimson : COLORS.cyan;
                const isActive = idx === activeIdx;

                return (
                  <div
                    key={`ev-${idx}`}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 24,
                      opacity: interpolate(pop, [0, 1], [0.25, 1]),
                      transform: `scale(${interpolate(pop, [0, 1], [0.92, 1])})`,
                    }}
                  >
                    {/* Milestone Dot */}
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        marginTop: 22,
                        marginLeft: 17,
                        borderRadius: "50%",
                        backgroundColor: isActive ? evColor : COLORS.bgObsidian,
                        border: `4px solid ${evColor}`,
                        boxShadow: isActive
                          ? `0 0 22px ${hexToRgba(evColor, 0.85)}`
                          : "none",
                        flexShrink: 0,
                      }}
                    />

                    {/* Milestone Card */}
                    <div
                      style={{
                        ...CARD_STYLE,
                        flex: 1,
                        backgroundColor: isActive
                          ? "rgba(22, 29, 45, 0.96)"
                          : COLORS.cardSurfaceElevated,
                        borderColor: hexToRgba(evColor, isActive ? 0.65 : 0.25),
                        boxShadow: isActive
                          ? `0 0 32px ${hexToRgba(evColor, 0.22)}`
                          : "none",
                        padding: "22px 24px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: 10,
                          gap: 10,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: FONTS.mono,
                            fontWeight: 700,
                            fontSize: 18,
                            color: evColor,
                          }}
                        >
                          {ev.date}
                        </span>
                        <span
                          style={{
                            padding: "4px 12px",
                            borderRadius: 999,
                            backgroundColor: hexToRgba(evColor, 0.16),
                            border: `1px solid ${hexToRgba(evColor, 0.45)}`,
                            fontFamily: FONTS.mono,
                            fontWeight: 700,
                            fontSize: 14,
                            color: evColor,
                          }}
                        >
                          {ev.impact_label}
                        </span>
                      </div>
                      <div
                        style={{
                          fontFamily: FONTS.sans,
                          fontWeight: 700,
                          fontSize: 25,
                          color: COLORS.textPrimary,
                          lineHeight: 1.3,
                        }}
                      >
                        {ev.headline}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Horizontal Scrolling Timeline for 16:9 */
          <div
            style={{
              position: "relative",
              height: "100%",
              display: "flex",
              alignItems: "center",
              transform: `translateX(${panOffset * 0.55}px)`,
            }}
          >
            {/* Horizontal Spine */}
            <div
              style={{
                position: "absolute",
                left: 40,
                width: scene.events.length * 460,
                top: "50%",
                height: 4,
                borderRadius: 999,
                background: `linear-gradient(90deg, ${scene.accent_color}, ${COLORS.crimson})`,
                opacity: 0.45,
              }}
            />

            <div style={{ display: "flex", gap: 48, alignItems: "center" }}>
              {scene.events.map((ev, idx) => {
                const revealFrame = eventFrames[idx];
                const pop = spring({
                  fps,
                  frame: Math.max(0, frame - revealFrame),
                  config: { damping: 14, stiffness: 150, mass: 0.75 },
                });
                const evColor = ev.is_negative ? COLORS.crimson : COLORS.cyan;
                const isActive = idx === activeIdx;

                return (
                  <div
                    key={`ev-${idx}`}
                    style={{
                      width: 410,
                      flexShrink: 0,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 22,
                      opacity: interpolate(pop, [0, 1], [0.25, 1]),
                      transform: `scale(${interpolate(pop, [0, 1], [0.9, 1])})`,
                    }}
                  >
                    <div
                      style={{
                        ...CARD_STYLE,
                        width: "100%",
                        backgroundColor: isActive
                          ? "rgba(22, 29, 45, 0.96)"
                          : COLORS.cardSurfaceElevated,
                        borderColor: hexToRgba(evColor, isActive ? 0.65 : 0.25),
                        boxShadow: isActive
                          ? `0 0 32px ${hexToRgba(evColor, 0.24)}`
                          : "none",
                        padding: "26px 28px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: 12,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: FONTS.mono,
                            fontWeight: 700,
                            fontSize: 18,
                            color: evColor,
                          }}
                        >
                          {ev.date}
                        </span>
                        <span
                          style={{
                            padding: "4px 12px",
                            borderRadius: 999,
                            backgroundColor: hexToRgba(evColor, 0.16),
                            border: `1px solid ${hexToRgba(evColor, 0.45)}`,
                            fontFamily: FONTS.mono,
                            fontWeight: 700,
                            fontSize: 14,
                            color: evColor,
                          }}
                        >
                          {ev.impact_label}
                        </span>
                      </div>
                      <div
                        style={{
                          fontFamily: FONTS.sans,
                          fontWeight: 700,
                          fontSize: 25,
                          color: COLORS.textPrimary,
                          lineHeight: 1.3,
                        }}
                      >
                        {ev.headline}
                      </div>
                    </div>

                    <div
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        backgroundColor: isActive ? evColor : COLORS.bgObsidian,
                        border: `4px solid ${evColor}`,
                        boxShadow: isActive
                          ? `0 0 22px ${hexToRgba(evColor, 0.85)}`
                          : "none",
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
