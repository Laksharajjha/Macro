import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Cpu, Sparkles, Terminal } from "lucide-react";
import type { MedallionItem } from "../types/storyboard";
import { FONTS, hexToRgba } from "../theme";
import { readableTextOn, safeTextColor, STUDIO_THEME } from "../theme/studioTheme";

/**
 * Clean matte off-white #F5F5F7 Apple Studio backdrop with subtle radial lighting
 * and crisp EPXLAIN watermark (#86868B) positioned above the YouTube Shorts bottom UI safe zone.
 */
export const TactileStudioBackdrop: React.FC<{ watermark?: string }> = ({
  watermark = "EPXLAIN",
}) => {
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STUDIO_THEME.canvasBg,
        backgroundImage: STUDIO_THEME.canvasGradient,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Crisp bottom studio watermark above YouTube Shorts UI safe zone */}
      <div
        style={{
          position: "absolute",
          bottom: isPortrait ? 240 : 48,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 34,
            letterSpacing: "-0.04em",
            color: STUDIO_THEME.watermarkGray,
          }}
        >
          {watermark}
        </span>
      </div>
    </AbsoluteFill>
  );
};

interface BezelShowcaseCardProps {
  title?: string;
  subtitle?: string;
  lines?: string[];
  localPath?: string;
  accentColor?: string;
  height?: number;
  delayFrames?: number;
}

/**
 * 3D white-bezeled device/UI showcase frame with realistic layered shadow (zero CSS blur).
 */
export const BezelShowcaseCard: React.FC<BezelShowcaseCardProps> = ({
  title = "LIVE INTERFACE",
  subtitle = "",
  lines = [],
  localPath = "",
  accentColor = "#2563EB",
  height = 540,
  delayFrames = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    fps,
    frame: Math.max(0, frame - delayFrames),
    config: { damping: 13, stiffness: 195, mass: 0.75 },
  });

  const scale = interpolate(enter, [0, 1], [0.88, 1]);
  const rotateX = interpolate(enter, [0, 1], [10, 2]);
  const translateY = interpolate(enter, [0, 1], [36, 0]);
  const imgSrc = localPath ? staticFile(localPath.replace(/^\/+/, "")) : "";

  const displayLines =
    lines.length > 0
      ? lines
      : [
          "Initializing real-time signal analysis...",
          subtitle || "Tracking structural supply & capital shifts",
          "Status: Verified & active",
        ];

  return (
    <div
      style={{
        width: "100%",
        height,
        borderRadius: 32,
        border: "14px solid #FFFFFF",
        backgroundColor: "#141416",
        boxShadow: STUDIO_THEME.surfaceLightShadow,
        overflow: "hidden",
        position: "relative",
        display: "flex",
        flexDirection: "column",
        opacity: interpolate(enter, [0, 1], [0, 1]),
        transform: `perspective(1200px) rotateX(${rotateX}deg) translate3d(0, ${translateY}px, 0) scale(${scale})`,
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
              transform: `scale(${interpolate(frame, [0, 120], [1.02, 1.1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(20,20,22,0.08) 0%, rgba(20,20,22,0.78) 100%)",
            }}
          />
          {title && (
            <div
              style={{
                position: "absolute",
                left: 28,
                right: 28,
                bottom: 24,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontWeight: 700,
                  fontSize: 28,
                  color: "#FFFFFF",
                }}
              >
                {title}
              </span>
              <span
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  backgroundColor: accentColor,
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 15,
                  color: readableTextOn(accentColor),
                }}
              >
                LIVE
              </span>
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#141416",
          }}
        >
          {/* Dark-mode UI top window bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "18px 26px",
              backgroundColor: "#1C1C20",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ display: "flex", gap: 9 }}>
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
                fontWeight: 700,
                fontSize: 15,
                color: "#A1A1AA",
              }}
            >
              <Terminal size={15} color={accentColor} />
              <span>{title || "MACRO_ENGINE"}</span>
            </div>
          </div>

          {/* Interactive Dark-Mode UI Mockup Rows */}
          <div
            style={{
              flex: 1,
              padding: "28px 30px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 18,
            }}
          >
            {displayLines.slice(0, 4).map((line, idx) => {
              const rowEnter = spring({
                fps,
                frame: Math.max(0, frame - (delayFrames + 5 + idx * 5)),
                config: { damping: 14, stiffness: 190, mass: 0.65 },
              });
              const isPrimary = idx === 0;
              return (
                <div
                  key={idx}
                  style={{
                    padding: "18px 22px",
                    borderRadius: 16,
                    backgroundColor: isPrimary
                      ? hexToRgba(accentColor, 0.16)
                      : "#1D1D22",
                    border: `1.5px solid ${
                      isPrimary
                        ? hexToRgba(accentColor, 0.55)
                        : "rgba(255,255,255,0.08)"
                    }`,
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    opacity: rowEnter,
                    transform: `translate3d(${interpolate(rowEnter, [0, 1], [-18, 0])}px, 0, 0)`,
                  }}
                >
                  <Sparkles
                    size={20}
                    color={isPrimary ? accentColor : "#71717A"}
                  />
                  <span
                    style={{
                      fontFamily: isPrimary ? FONTS.sans : FONTS.mono,
                      fontWeight: isPrimary ? 700 : 600,
                      fontSize: isPrimary ? 25 : 21,
                      color: isPrimary ? "#FFFFFF" : "#D4D4D8",
                      lineHeight: 1.3,
                    }}
                  >
                    {line}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

interface MedallionBadgeProps {
  item: MedallionItem;
  size?: number;
  delayFrames?: number;
  accentColor?: string;
}

/**
 * Glossy 3D circular brand/entity medallion badge (180x180 default).
 */
export const MedallionHero: React.FC<MedallionBadgeProps> = ({
  item,
  size = 180,
  delayFrames = 4,
  accentColor = "#2563EB",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bounce = spring({
    fps,
    frame: Math.max(0, frame - delayFrames),
    config: { damping: 11, stiffness: 220, mass: 0.7 },
  });

  const scale = interpolate(bounce, [0, 1], [0.45, 1]);
  const translateY = interpolate(bounce, [0, 1], [28, 0]);
  const imgSrc = item.local_path
    ? staticFile(item.local_path.replace(/^\/+/, ""))
    : "";
  const monogram =
    item.monogram ||
    (item.label ? item.label.slice(0, 2).toUpperCase() : "AI");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14,
        opacity: interpolate(bounce, [0, 0.4, 1], [0, 1, 1]),
        transform: `translate3d(0, ${translateY}px, 0) scale(${scale})`,
        willChange: "transform, opacity",
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          background: `linear-gradient(145deg, ${
            item.bg_color || "#1C1C20"
          } 0%, #0D0D10 100%)`,
          border: "3px solid rgba(255, 255, 255, 0.85)",
          boxShadow: "0 24px 48px rgba(0, 0, 0, 0.22)",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {/* Top-edge specular sheen */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: "12%",
            right: "12%",
            height: "42%",
            borderRadius: "50%",
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 100%)",
            pointerEvents: "none",
          }}
        />
        {imgSrc ? (
          <Img
            src={imgSrc}
            style={{
              width: "100%",
              height: "100%",
              objectFit: imgSrc.toLowerCase().includes(".svg") ? "contain" : "cover",
              padding: imgSrc.toLowerCase().includes(".svg") ? Math.round(size * 0.2) : 0,
              backgroundColor: imgSrc.toLowerCase().includes(".svg") ? "#FFFFFF" : "transparent",
            }}
          />
        ) : item.monogram ? (
          <span
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: Math.round(size * 0.34),
              color: safeTextColor("dark", "primary"),
              letterSpacing: "-0.03em",
            }}
          >
            {monogram}
          </span>
        ) : (
          <Cpu size={Math.round(size * 0.42)} color={accentColor} />
        )}
      </div>

      {item.label && (
        <span
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 700,
            fontSize: 22,
            color: safeTextColor("light", "secondary"),
            letterSpacing: "-0.01em",
          }}
        >
          {item.label}
        </span>
      )}
    </div>
  );
};

export const MedallionDuo: React.FC<{
  items: MedallionItem[];
  accentColor?: string;
  size?: number;
}> = ({ items, accentColor = "#2563EB", size = 180 }) => {
  const list =
    items.length > 0
      ? items.slice(0, 2)
      : [
          { label: "LEGACY", monogram: "01", bg_color: "#27272A", icon_query: "", local_path: "" },
          { label: "NEW ERA", monogram: "02", bg_color: accentColor, icon_query: "", local_path: "" },
        ];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 44,
      }}
    >
      {list.map((item, idx) => (
        <MedallionHero
          key={`${item.label}-${idx}`}
          item={item}
          size={size}
          delayFrames={4 + idx * 5}
          accentColor={accentColor}
        />
      ))}
    </div>
  );
};

interface EditorialKineticTextProps {
  text: string;
  durationFrames: number;
  highlightWords?: string[];
  accentColor?: string;
  fontSize?: number;
  align?: "left" | "center";
}

/**
 * Clean off-white studio typography (#1D1D1F, 62px bold, tight tracking)
 * with smooth word-by-word reveal and #2563EB / #000000 highlights.
 */
export const EditorialKineticText: React.FC<EditorialKineticTextProps> = ({
  text,
  durationFrames,
  highlightWords = [],
  accentColor = "#2563EB",
  fontSize = 62,
  align = "left",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = text.split(" ").filter(Boolean);
  const highlightSet = new Set(
    highlightWords.map((w) => w.toLowerCase().replace(/[^a-z0-9$%.-]/g, ""))
  );
  const spanFrames = Math.max(10, Math.round(durationFrames * 0.68));
  const framesPerWord = spanFrames / Math.max(1, words.length);

  return (
    <div
      style={{
        fontFamily: FONTS.sans,
        fontWeight: 600,
        fontSize,
        lineHeight: 1.18,
        letterSpacing: "-0.03em",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : "flex-start",
        gap: "8px 14px",
      }}
    >
      {words.map((word, idx) => {
        const startF = idx * framesPerWord;
        const wordSpring = spring({
          fps,
          frame: Math.max(0, frame - startF),
          config: { damping: 16, stiffness: 220, mass: 0.6 },
        });
        const clean = word.toLowerCase().replace(/[^a-z0-9$%.-]/g, "");
        const isNumeric = /\d/.test(clean);
        const isHighlighted = highlightSet.has(clean) || isNumeric;
        const opacity = interpolate(wordSpring, [0, 1], [0.18, 1]);
        const y = interpolate(wordSpring, [0, 1], [12, 0]);

        return (
          <span
            key={idx}
            style={{
              display: "inline-block",
              color: isHighlighted ? accentColor : safeTextColor("light", "primary"),
              fontWeight: isHighlighted ? 800 : 600,
              opacity,
              transform: `translate3d(0, ${y}px, 0)`,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
