import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS } from "../theme";

interface AppleEditorialCutProps {
  categoryTag: string;
  headline: string;
  sublabel?: string;
  localPath?: string;
  durationFrames: number;
  accentColor?: string;
}

/**
 * Proper 55-68% vertical-stage editorial image framing inside a crisp white bezel
 * (border: 14px solid #FFFFFF, borderRadius: 32px, objectPosition: "center 20%"),
 * paired with large unboxed #1D1D1F editorial typography beneath.
 */
export const AppleEditorialCut: React.FC<AppleEditorialCutProps> = ({
  categoryTag,
  headline,
  sublabel = "",
  localPath = "",
  durationFrames,
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const frameP = appleSpring(fps, frame, 0);
  const textP = appleSpring(fps, frame, 4);
  const kbScale = interpolate(frame, [0, Math.max(1, durationFrames)], [1.0, 1.07], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const imgSrc = localPath ? staticFile(localPath.replace(/^\/+/, "")) : "";

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 150 : 54,
        paddingBottom: isPortrait ? 300 : 100,
        paddingLeft: isPortrait ? 44 : 100,
        paddingRight: isPortrait ? 44 : 100,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
      }}
    >
      {/* 55-68% Vertical Stage White-Bezeled Photo Frame */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: isPortrait ? 920 : 560,
          borderRadius: 32,
          border: "14px solid #FFFFFF",
          overflow: "hidden",
          backgroundColor: STUDIO_THEME.surfaceDark,
          boxShadow: STUDIO_THEME.surfaceLightShadow,
          opacity: frameP,
          transform: `translate3d(0, ${Math.round(interpolate(frameP, [0, 1], [24, 0]))}px, 0)`,
          willChange: "transform, opacity",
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
              transform: `scale(${kbScale}) translate3d(0,0,0)`,
              willChange: "transform",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background:
                "linear-gradient(135deg, #1D1D1F 0%, #2C2C32 55%, #141416 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 48,
            }}
          >
            <span
              style={{
                fontFamily: APPLE_FONT_STACK,
                fontWeight: 800,
                fontSize: isPortrait ? 48 : 52,
                letterSpacing: "-0.03em",
                color: STUDIO_THEME.textOnDarkPrimary,
                textAlign: "center",
              }}
            >
              {headline}
            </span>
          </div>
        )}
      </div>

      {/* Large Unboxed #1D1D1F Editorial Typography Directly Beneath */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          opacity: textP,
        }}
      >
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: accentColor,
          }}
        >
          {categoryTag || "EDITORIAL DISPATCH"}
        </div>

        <MaskedLineReveal
          lines={[headline]}
          delayFrames={4}
          fontSize={isPortrait ? 56 : 52}
          color={STUDIO_THEME.textOnLightPrimary}
        />

        {sublabel ? (
          <p
            style={{
              fontFamily: APPLE_FONT_STACK,
              fontWeight: 500,
              fontSize: isPortrait ? 26 : 24,
              lineHeight: 1.35,
              color: STUDIO_THEME.textOnLightSecondary,
              margin: 0,
            }}
          >
            {sublabel}
          </p>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
