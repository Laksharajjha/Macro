import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Terminal } from "lucide-react";
import type { TerminalCodeRevealScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface TerminalCodeRevealProps {
  scene: TerminalCodeRevealScene;
}

export const TerminalCodeReveal: React.FC<TerminalCodeRevealProps> = ({
  scene,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const cardSpring = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 150, mass: 0.75 },
  });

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
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.94, 1])}) translateZ(0)`,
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

        {/* Progressive Lines */}
        <div
          style={{
            padding: isPortrait ? "38px 34px" : "40px 44px",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {scene.lines.map((ln, idx) => {
            const lineSpring = spring({
              fps,
              frame: Math.max(0, frame - (6 + idx * 10)),
              config: { damping: 16, stiffness: 170, mass: 0.65 },
            });
            return (
              <div
                key={`ln-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 16,
                  padding: "20px 22px",
                  borderRadius: 14,
                  backgroundColor: ln.highlight
                    ? hexToRgba(scene.accent_color, 0.14)
                    : "#131722",
                  border: `1px solid ${
                    ln.highlight
                      ? hexToRgba(scene.accent_color, 0.55)
                      : "rgba(255,255,255,0.06)"
                  }`,
                  opacity: interpolate(lineSpring, [0, 1], [0, 1]),
                  transform: `translateX(${interpolate(lineSpring, [0, 1], [-24, 0])}px)`,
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
                  }}
                >
                  {ln.code}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
