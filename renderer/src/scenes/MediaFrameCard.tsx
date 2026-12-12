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
import { Camera } from "lucide-react";
import type { MediaFrameCardScene, VisualTheme } from "../types/storyboard";
import { FONTS, getThemePalette, hexToRgba } from "../theme";
import { safeTextColor } from "../theme/studioTheme";

interface MediaFrameCardProps {
  scene: MediaFrameCardScene;
  visualTheme?: VisualTheme;
}

export const MediaFrameCard: React.FC<MediaFrameCardProps> = ({
  scene,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);
  const isFullBleed =
    scene.layout_mode === "full_bleed" ||
    (scene.layout_mode === "auto" &&
      (visualTheme === "broadcast_doc" || visualTheme === "kinetic_brutalist"));

  // 4-layer staggered choreography (0, 3, 6, 9)
  const layer0 = spring({ fps, frame, config: { damping: 13, stiffness: 190, mass: 0.75 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const layer3 = spring({ fps, frame: Math.max(0, frame - 9), config: { damping: 15, stiffness: 175, mass: 0.7 } });

  // 3D card tilt entrance
  const tiltX = interpolate(layer0, [0, 1], [8, 0]);
  const cardScale = interpolate(layer0, [0, 1], [0.92, 1]);

  // Continuous Ken Burns zoom & pan
  const kbScale = interpolate(frame, [0, scene.duration_frames], [1.02, 1.14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const kbX = interpolate(frame, [0, scene.duration_frames], [-16, 16], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Animated corner viewfinder brackets
  const bracketInset = interpolate(layer1, [0, 1], [34, 18]);

  // Sliding lower-third editorial chyron bar
  const chyronX = interpolate(layer2, [0, 1], [-80, 0]);

  const imgSrc = scene.local_path
    ? staticFile(scene.local_path.replace(/^\/+/, ""))
    : "";

  const isDuotone = scene.treatment === "editorial_duotone";
  const isSplitDoc = scene.treatment === "split_doc_card";

  return (
    <AbsoluteFill
      style={
        isFullBleed
          ? { padding: 0 }
          : {
              paddingTop: isPortrait ? 180 : 72,
              paddingBottom: isPortrait ? 320 : 120,
              paddingLeft: isPortrait ? 48 : 110,
              paddingRight: isPortrait ? 48 : 110,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 32,
            }
      }
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: isFullBleed ? "100%" : isPortrait ? 960 : 680,
          borderRadius: isFullBleed ? 0 : 24,
          overflow: "hidden",
          backgroundColor: palette.surface,
          border: isFullBleed
            ? "none"
            : `1.5px solid ${hexToRgba(palette.accent, 0.45)}`,
          boxShadow: isFullBleed ? "none" : "0 28px 72px rgba(0, 0, 0, 0.78)",
          opacity: interpolate(layer0, [0, 1], [0, 1]),
          transform: isFullBleed
            ? `scale(${interpolate(layer0, [0, 1], [1.04, 1])}) translate3d(0, 0, 0)`
            : `perspective(1200px) rotateX(${tiltX}deg) scale(${cardScale}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
          display: "flex",
          flexDirection: isSplitDoc && !isFullBleed ? "column" : "row",
        }}
      >
        {/* Photo Stage */}
        <div
          style={{
            position: isSplitDoc ? "relative" : "absolute",
            inset: isSplitDoc ? undefined : 0,
            height: isSplitDoc ? "58%" : "100%",
            width: "100%",
            overflow: "hidden",
          }}
        >
          {imgSrc && (
            <Img
              src={imgSrc}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: `scale(${kbScale}) translate3d(${kbX}px, 0, 0)`,
                willChange: "transform",
                filter: isDuotone ? "grayscale(75%) contrast(1.15)" : "contrast(1.06)",
              }}
            />
          )}

          {isDuotone && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: hexToRgba(scene.accent_color, 0.28),
                mixBlendMode: "multiply",
              }}
            />
          )}

          {/* Matte-black #0B0B0B vignette framing */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(11,11,11,0.35) 0%, rgba(11,11,11,0.12) 40%, rgba(11,11,11,0.92) 96%)",
            }}
          />

          {/* 4 Animated Corner Viewfinder Brackets */}
          {[
            { top: bracketInset, left: bracketInset, borderTop: `3px solid ${scene.accent_color}`, borderLeft: `3px solid ${scene.accent_color}` },
            { top: bracketInset, right: bracketInset, borderTop: `3px solid ${scene.accent_color}`, borderRight: `3px solid ${scene.accent_color}` },
            { bottom: bracketInset, left: bracketInset, borderBottom: `3px solid ${scene.accent_color}`, borderLeft: `3px solid ${scene.accent_color}` },
            { bottom: bracketInset, right: bracketInset, borderBottom: `3px solid ${scene.accent_color}`, borderRight: `3px solid ${scene.accent_color}` },
          ].map((bStyle, idx) => (
            <div
              key={idx}
              style={{
                position: "absolute",
                width: 26,
                height: 26,
                opacity: layer1,
                ...bStyle,
              }}
            />
          ))}
        </div>

        {/* Sliding Lower-Third Editorial Chyron Bar */}
        <div
          style={{
            position: isSplitDoc && !isFullBleed ? "relative" : "absolute",
            left: isSplitDoc && !isFullBleed ? undefined : 0,
            right: isSplitDoc && !isFullBleed ? undefined : 0,
            bottom: isSplitDoc && !isFullBleed ? undefined : 0,
            flex: isSplitDoc && !isFullBleed ? 1 : undefined,
            padding: isFullBleed
              ? isPortrait
                ? "40px 44px 310px"
                : "40px 84px 120px"
              : isPortrait
              ? "36px 36px 32px"
              : "40px 48px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            gap: 16,
            backgroundColor: isSplitDoc && !isFullBleed ? palette.surfaceAlt : "transparent",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignSelf: "flex-start",
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: hexToRgba(scene.accent_color, 0.22),
              border: `1px solid ${hexToRgba(scene.accent_color, 0.6)}`,
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 16,
              color: scene.accent_color,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              opacity: layer1,
              transform: `translate3d(${chyronX}px, 0, 0)`,
            }}
          >
            VISUAL EVIDENCE
          </div>

          <div
            style={{
              borderLeft: `5px solid ${scene.accent_color}`,
              paddingLeft: 18,
              opacity: layer2,
              transform: `translate3d(${chyronX}px, 0, 0)`,
            }}
          >
            <h2
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: isPortrait ? 44 : 50,
                lineHeight: 1.12,
                color:
                  isSplitDoc && !isFullBleed && palette.isLight
                    ? safeTextColor("light", "primary")
                    : "#F8FAFC",
                margin: 0,
                letterSpacing: "-0.02em",
              }}
            >
              {scene.headline}
            </h2>
          </div>

          {scene.sublabel && (
            <p
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 500,
                fontSize: isPortrait ? 25 : 24,
                lineHeight: 1.38,
                color:
                  isSplitDoc && !isFullBleed && palette.isLight
                    ? safeTextColor("light", "secondary")
                    : "#CBD5E1",
                margin: 0,
                opacity: layer3,
                transform: `translate3d(0, ${interpolate(layer3, [0, 1], [14, 0])}px, 0)`,
              }}
            >
              {scene.sublabel}
            </p>
          )}

          {scene.credit && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontFamily: FONTS.mono,
                fontSize: 16,
                color: "#94A3B8",
                opacity: layer3,
              }}
            >
              <Camera size={16} color={scene.accent_color} />
              <span>{scene.credit}</span>
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};
