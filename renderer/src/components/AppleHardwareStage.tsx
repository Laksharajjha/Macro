import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Terminal } from "lucide-react";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS } from "../theme";

interface AppleHardwareStageProps {
  title: string;
  eyebrow?: string;
  lines?: string[];
  localPath?: string;
  headlineBelow: string;
  accentColor?: string;
}

/**
 * 3D perspective device/browser showcase smoothly rotating from
 * perspective(1400px) rotateY(-12deg) rotateX(6deg) -> 0deg,
 * paired with MaskedLineReveal typography below.
 */
export const AppleHardwareStage: React.FC<AppleHardwareStageProps> = ({
  title,
  eyebrow = "SYSTEM ARCHITECTURE",
  lines = [],
  localPath = "",
  headlineBelow,
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const p = appleSpring(fps, frame, 0);
  const rotateY = interpolate(p, [0, 1], [-8, 0]);
  const rotateX = interpolate(p, [0, 1], [4, 0]);
  const scale = interpolate(p, [0, 1], [0.94, 1]);
  const imgSrc = localPath ? staticFile(localPath.replace(/^\/+/, "")) : "";

  const displayLines =
    lines.length > 0
      ? lines
      : [title, headlineBelow].filter(Boolean);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 160 : 60,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 48 : 120,
        paddingRight: isPortrait ? 48 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 36,
      }}
    >
      {/* 3D Anodized White/Aluminum Bezel Hardware Frame */}
      <div
        style={{
          width: "100%",
          height: isPortrait ? 660 : 470,
          borderRadius: 36,
          border: "14px solid #FFFFFF",
          backgroundColor: STUDIO_THEME.surfaceDark,
          boxShadow:
            "0 35px 70px rgba(0, 0, 0, 0.16), 0 10px 24px rgba(0, 0, 0, 0.08)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          opacity: p,
          transform: `perspective(1400px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale}) translate3d(0,0,0)`,
          willChange: "transform, opacity",
        }}
      >
        {imgSrc ? (
          <div style={{ position: "relative", width: "100%", height: "100%" }}>
            <Img
              src={imgSrc}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "center 20%",
                transform: `scale(${interpolate(frame, [0, 120], [1.0, 1.07], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                })})`,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 24,
                bottom: 24,
                padding: "10px 18px",
                borderRadius: 14,
                backgroundColor: STUDIO_THEME.surfaceLight,
                boxShadow: "0 8px 24px rgba(0,0,0,0.16)",
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 16,
                color: STUDIO_THEME.textOnLightPrimary,
              }}
            >
              {title}
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 24px",
                backgroundColor: "#1C1C20",
                borderBottom: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#FF5F56" }} />
                <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#FFBD2E" }} />
                <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#27C93F" }} />
              </div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: FONTS.mono,
                  fontSize: 15,
                  fontWeight: 700,
                  color: STUDIO_THEME.textOnDarkSecondary,
                }}
              >
                <Terminal size={15} color={accentColor} />
                <span>{title}</span>
              </div>
            </div>

            <div
              style={{
                flex: 1,
                padding: "28px 30px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 16,
              }}
            >
              {displayLines.slice(0, 4).map((ln, idx) => {
                const lp = appleSpring(fps, frame, 4 + idx * 4);
                return (
                  <div
                    key={idx}
                    style={{
                      padding: "16px 20px",
                      borderRadius: 14,
                      backgroundColor: idx === 0 ? "#1E293B" : "#1C1C20",
                      border:
                        idx === 0
                          ? `1px solid ${accentColor}`
                          : "1px solid rgba(255,255,255,0.06)",
                      fontFamily: FONTS.mono,
                      fontWeight: 600,
                      fontSize: isPortrait ? 24 : 21,
                      color: STUDIO_THEME.textOnDarkPrimary,
                      opacity: lp,
                      transform: `translate3d(0, ${interpolate(lp, [0, 1], [16, 0])}px, 0)`,
                    }}
                  >
                    {ln}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* MaskedLineReveal Typography Below */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: accentColor,
          }}
        >
          {eyebrow}
        </span>
        <MaskedLineReveal
          lines={[headlineBelow || title]}
          delayFrames={6}
          fontSize={isPortrait ? 52 : 46}
          color={STUDIO_THEME.textOnLightPrimary}
        />
      </div>
    </AbsoluteFill>
  );
};
