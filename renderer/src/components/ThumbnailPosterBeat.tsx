import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleSpring } from "../motion/appleMotion";
import { FONTS } from "../theme";

interface ThumbnailPosterBeatProps {
  title: string;
  hookBadge?: string;
  imagePath?: string;
  accentColor?: string;
}

/**
 * Clean 14-frame (~0.45s) built-in Thumbnail Hero Frame designed for
 * YouTube Shorts' frame selector: giant 3-5 word display hook (78px-88px),
 * featured editorial image or crisp dark UI bezel, and minimal EPXLAIN label.
 */
export const ThumbnailPosterBeat: React.FC<ThumbnailPosterBeatProps> = ({
  title,
  hookBadge = "THE REAL SIGNAL",
  imagePath = "",
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const p = appleSpring(fps, frame, 0);
  const words = (title || hookBadge).split(" ").filter(Boolean).slice(0, 5);
  const emphasisIdx = words.length > 2 ? words.length - 1 : 0;
  const imgSrc = imagePath ? staticFile(imagePath.replace(/^\/+/, "")) : "";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STUDIO_THEME.canvasBg,
        backgroundImage: STUDIO_THEME.canvasGradient,
        paddingTop: isPortrait ? 150 : 64,
        paddingBottom: isPortrait ? 290 : 100,
        paddingLeft: isPortrait ? 52 : 120,
        paddingRight: isPortrait ? 52 : 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: 36,
      }}
    >
      {/* Minimal EPXLAIN label */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 22px",
          borderRadius: 999,
          backgroundColor: STUDIO_THEME.surfaceLight,
          border: STUDIO_THEME.surfaceLightBorder,
          boxShadow: "0 10px 24px rgba(0,0,0,0.06)",
          fontFamily: FONTS.mono,
          fontWeight: 800,
          fontSize: 20,
          letterSpacing: "0.08em",
          color: STUDIO_THEME.textOnLightSecondary,
          opacity: p,
        }}
      >
        <span style={{ color: accentColor }}>EPXLAIN</span>
        <span>•</span>
        <span>{hookBadge}</span>
      </div>

      {/* Giant 3-5 word display hook (78px-88px) */}
      <div
        style={{
          fontFamily: APPLE_FONT_STACK,
          fontWeight: 800,
          fontSize: isPortrait ? 82 : 86,
          lineHeight: 1.06,
          letterSpacing: "-0.04em",
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 18px",
          opacity: p,
          transform: `translate3d(0, ${Math.round(interpolate(p, [0, 1], [18, 0]))}px, 0)`,
        }}
      >
        {words.map((w, idx) => (
          <span
            key={idx}
            style={{
              color:
                idx === emphasisIdx
                  ? accentColor
                  : STUDIO_THEME.textOnLightPrimary,
            }}
          >
            {w}
          </span>
        ))}
      </div>

      {/* Featured White-Bezeled Editorial Image or Clean UI Showcase Card */}
      <div
        style={{
          width: "100%",
          height: isPortrait ? 720 : 420,
          borderRadius: 32,
          border: "14px solid #FFFFFF",
          backgroundColor: STUDIO_THEME.surfaceDark,
          boxShadow: STUDIO_THEME.surfaceLightShadow,
          overflow: "hidden",
          position: "relative",
          opacity: p,
        }}
      >
        {imgSrc ? (
          <Img
            src={imgSrc}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "center 20%",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              padding: "44px 40px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              background:
                "linear-gradient(145deg, #1A1C22 0%, #141416 100%)",
            }}
          >
            <div style={{ display: "flex", gap: 10 }}>
              <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#FF5F56" }} />
              <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#FFBD2E" }} />
              <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#27C93F" }} />
            </div>
            <div
              style={{
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: isPortrait ? 52 : 48,
                lineHeight: 1.15,
                letterSpacing: "-0.03em",
                color: STUDIO_THEME.textOnDarkPrimary,
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 22,
                color: accentColor,
              }}
            >
              VISUAL DEEP DIVE →
            </div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
