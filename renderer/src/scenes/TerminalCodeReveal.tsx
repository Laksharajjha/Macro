import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Terminal } from "lucide-react";
import type { TerminalCodeRevealScene, VisualTheme } from "../types/storyboard";
import { COLORS, FONTS, getThemePalette, hexToRgba } from "../theme";

interface TerminalCodeRevealProps {
  scene: TerminalCodeRevealScene;
  visualTheme?: VisualTheme;
}

export const TerminalCodeReveal: React.FC<TerminalCodeRevealProps> = ({
  scene,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);

  // 4-layer staggered entrance (0, 3, 6)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 14, stiffness: 180, mass: 0.75 } });

  const cursorOn = Math.floor(frame / 8) % 2 === 0;
  const totalExecPct = interpolate(
    frame,
    [6, Math.max(20, scene.duration_frames - 8)],
    [0, 100],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 130,
        paddingRight: isPortrait ? 48 : 130,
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
          BLUEPRINT BREAKDOWN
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
        {scene.subtitle && (
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 25 : 23,
              color: COLORS.textSecondary,
              margin: "10px 0 0",
              opacity: layer1,
            }}
          >
            {scene.subtitle}
          </p>
        )}
      </div>

      <div
        style={{
          borderRadius: 24,
          backgroundColor: "#0D1017",
          border: `2px solid ${hexToRgba(scene.accent_color, 0.5)}`,
          boxShadow: "0 28px 72px rgba(0, 0, 0, 0.8)",
          overflow: "hidden",
          opacity: interpolate(layer2, [0, 1], [0, 1]),
          transform: `scale(${interpolate(layer2, [0, 1], [0.94, 1])}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
        }}
      >
        {/* Terminal Title Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 26px",
            backgroundColor: "#151A26",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#FF4D6D" }} />
            <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#F59E0B" }} />
            <span style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#10B981" }} />
          </div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontFamily: FONTS.mono,
              fontSize: 16,
              color: COLORS.textSecondary,
            }}
          >
            <Terminal size={16} color={scene.accent_color} />
            <span>epxlain-engine.sh</span>
          </div>
        </div>

        {/* Progressive Typing Lines + Blinking Block Cursor */}
        <div
          style={{
            padding: isPortrait ? "38px 34px" : "40px 44px",
            display: "flex",
            flexDirection: "column",
            gap: 22,
          }}
        >
          {scene.lines.map((ln, idx) => {
            const lineStart = 6 + idx * 10;
            const lineSpring = spring({
              fps,
              frame: Math.max(0, frame - lineStart),
              config: { damping: 14, stiffness: 190, mass: 0.65 },
            });
            const typedChars = Math.floor(
              interpolate(
                frame,
                [lineStart, lineStart + 10],
                [0, ln.code.length],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
              )
            );
            const isTyping = frame >= lineStart && typedChars < ln.code.length;
            const isLast = idx === scene.lines.length - 1;
            const flashAlpha = interpolate(
              frame,
              [lineStart, lineStart + 4, lineStart + 12],
              [0, 0.28, ln.highlight ? 0.14 : 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
            );

            return (
              <div
                key={`ln-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 16,
                  padding: "20px 22px",
                  borderRadius: 14,
                  backgroundColor:
                    flashAlpha > 0.01
                      ? hexToRgba(scene.accent_color, flashAlpha)
                      : "#131722",
                  border: `1px solid ${
                    ln.highlight
                      ? hexToRgba(scene.accent_color, 0.55)
                      : "rgba(255,255,255,0.06)"
                  }`,
                  opacity: interpolate(lineSpring, [0, 1], [0, 1]),
                  transform: `translate3d(${interpolate(lineSpring, [0, 1], [-24, 0])}px, 0, 0)`,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 28 : 26,
                    color: scene.accent_color,
                  }}
                >
                  {ln.prefix}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 28 : 26,
                    lineHeight: 1.35,
                    color: ln.highlight ? COLORS.textPrimary : "#CBD5E1",
                    wordBreak: "break-word",
                  }}
                >
                  {ln.code.slice(0, typedChars)}
                  {(isTyping || (isLast && cursorOn)) && (
                    <span
                      style={{
                        display: "inline-block",
                        marginLeft: 4,
                        color: scene.accent_color,
                      }}
                    >
                      █
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Animated Execution Progress Bar */}
        <div
          style={{
            padding: "14px 34px 22px",
            borderTop: "1px solid rgba(255,255,255,0.06)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontFamily: FONTS.mono,
              fontSize: 15,
              color: COLORS.textSecondary,
            }}
          >
            <span>EXECUTION PROGRESS</span>
            <span style={{ color: scene.accent_color }}>{Math.round(totalExecPct)}%</span>
          </div>
          <div
            style={{
              width: "100%",
              height: 8,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.08)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${totalExecPct}%`,
                height: "100%",
                backgroundColor: scene.accent_color,
                borderRadius: 999,
              }}
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
