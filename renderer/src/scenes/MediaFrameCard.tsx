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
import type { MediaFrameCardScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface MediaFrameCardProps {
  scene: MediaFrameCardScene;
}

export const MediaFrameCard: React.FC<MediaFrameCardProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const entrance = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 150, mass: 0.75 },
  });

  // Smooth Ken Burns zoom & pan
  const kbScale = interpolate(frame, [0, scene.duration_frames], [1.02, 1.14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const kbX = interpolate(frame, [0, scene.duration_frames], [-14, 14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const imgSrc = scene.local_path
    ? staticFile(scene.local_path.replace(/^\/+/, ""))
    : "";

  const isDuotone = scene.treatment === "editorial_duotone";
  const isSplitDoc = scene.treatment === "split_doc_card";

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
      <div
        style={{
          position: "relative",
          width: "100%",
          height: isPortrait ? 960 : 680,
          borderRadius: 24,
          overflow: "hidden",
          backgroundColor: "#13161F",
          border: `1.5px solid ${hexToRgba(scene.accent_color, 0.45)}`,
          boxShadow: "0 28px 72px rgba(0, 0, 0, 0.78)",
          opacity: interpolate(entrance, [0, 1], [0, 1]),
          transform: `scale(${interpolate(entrance, [0, 1], [0.94, 1])}) translateZ(0)`,
          willChange: "transform, opacity",
          display: "flex",
          flexDirection: isSplitDoc ? "column" : "row",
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
                transform: `scale(${kbScale}) translateX(${kbX}px) translateZ(0)`,
                willChange: "transform",
                filter: isDuotone ? "grayscale(75%) contrast(1.15)" : "contrast(1.06)",
              }}
            />
          )}

          {/* Editorial duotone tint */}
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
        </div>

        {/* Kinetic Headline & Source Overlay */}
        <div
          style={{
            position: isSplitDoc ? "relative" : "absolute",
            left: isSplitDoc ? undefined : 0,
            right: isSplitDoc ? undefined : 0,
            bottom: isSplitDoc ? undefined : 0,
            flex: isSplitDoc ? 1 : undefined,
            padding: isPortrait ? "36px 36px 32px" : "40px 48px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            gap: 16,
            backgroundColor: isSplitDoc ? "#111520" : "transparent",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignSelf: "flex-start",
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: hexToRgba(scene.accent_color, 0.2),
              border: `1px solid ${hexToRgba(scene.accent_color, 0.55)}`,
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 16,
              color: scene.accent_color,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            VISUAL EVIDENCE
          </div>

          <h2
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 800,
              fontSize: isPortrait ? 46 : 52,
              lineHeight: 1.12,
              color: COLORS.textPrimary,
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {scene.headline}
          </h2>

          {scene.sublabel && (
            <p
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 500,
                fontSize: isPortrait ? 25 : 24,
                lineHeight: 1.38,
                color: "#CBD5E1",
                margin: 0,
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
                color: COLORS.textMuted,
                marginTop: 4,
              }}
            >
              <Camera size={16} color={scene.accent_color} />
              <span>Source: {scene.credit}</span>
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};
