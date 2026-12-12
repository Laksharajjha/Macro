import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTimestamp } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME, safeTextColor } from "../theme/studioTheme";
import { KineticPhraseOverlay } from "./KineticPhraseOverlay";
import { assetSrc, clamp01, Continuity, crispPop } from "./InsiderShared";

interface ZoomingScreenPanProps {
  phrases: string[];
  imagePath?: string;
  screenTitle?: string;
  screenUrl?: string;
  screenLines?: string[];
  highlightPhrase?: string;
  zoomFrom?: number;
  zoomTo?: number;
  panFrom?: number;
  panTo?: number;
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
  continuity: Continuity;
}

/**
 * Screenshot/document in a clean shadow-backed frame with a continuous camera zoom & pan,
 * so consecutive beats on the same screen feel like one live screen-recording edit.
 */
export const ZoomingScreenPan: React.FC<ZoomingScreenPanProps> = ({
  phrases,
  imagePath = "",
  screenTitle = "",
  screenUrl = "",
  screenLines = [],
  highlightPhrase = "",
  zoomFrom = 1.0,
  zoomTo = 1.25,
  panFrom = 0,
  panTo = 160,
  sceneStartFrame,
  durationFrames,
  wordTimestamps,
  continuity,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const enter = continuity.isContinuation ? 1 : crispPop(fps, frame, 0);
  const t = interpolate(frame, [0, Math.max(1, durationFrames)], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scale = zoomFrom + (zoomTo - zoomFrom) * t;
  const panY = Math.round(panFrom + (panTo - panFrom) * t);
  const src = assetSrc(imagePath);
  const hl = highlightPhrase.trim().toLowerCase();

  const screenBox: React.CSSProperties = isPortrait
    ? { left: 70, right: 70, top: 200, height: 880 }
    : { left: 110, width: 980, top: 110, bottom: 150 };
  const phraseBox: React.CSSProperties = isPortrait
    ? { left: 64, right: 64, top: 1150, height: 470 }
    : { left: 1160, right: 100, top: 200, bottom: 200 };

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          ...screenBox,
          borderRadius: 22,
          overflow: "hidden",
          backgroundColor: INSIDER_THEME.canvas,
          boxShadow: INSIDER_THEME.floatShadow,
          opacity: 1,
          transform: `translate3d(0, ${Math.round((1 - enter) * 28)}px, 0)`,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            transformOrigin: "50% 18%",
            transform: `translate3d(0, ${-panY}px, 0) scale(${scale})`,
          }}
        >
          {src ? (
            <Img
              src={src}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top" }}
            />
          ) : (
            <div style={{ width: "100%", minHeight: "100%", backgroundColor: "#FFFFFF" }}>
              {/* Browser chrome */}
              <div
                style={{
                  height: 68,
                  backgroundColor: "#F2F2F4",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "0 24px",
                }}
              >
                <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#FF5F56" }} />
                <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#FFBD2E" }} />
                <span style={{ width: 14, height: 14, borderRadius: "50%", backgroundColor: "#27C93F" }} />
                <div
                  style={{
                    marginLeft: 18,
                    flex: 1,
                    height: 38,
                    borderRadius: 10,
                    backgroundColor: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    padding: "0 16px",
                    fontFamily: FONTS.sans,
                    fontWeight: 500,
                    fontSize: 20,
                    color: safeTextColor("light", "secondary"),
                  }}
                >
                  {screenUrl || "epxlain.com/brief"}
                </div>
              </div>
              {/* Document body */}
              <div style={{ padding: "48px 52px", display: "flex", flexDirection: "column", gap: 26 }}>
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 800,
                    fontSize: 50,
                    lineHeight: 1.12,
                    letterSpacing: "-0.03em",
                    color: safeTextColor("light", "primary"),
                  }}
                >
                  {screenTitle || "Briefing Document"}
                </div>
                <div style={{ height: 2, backgroundColor: "rgba(0,0,0,0.08)" }} />
                {screenLines.map((line, i) => {
                  const isHl = hl.length > 0 && line.toLowerCase().includes(hl);
                  return (
                    <div
                      key={i}
                      style={{
                        fontFamily: FONTS.sans,
                        fontWeight: isHl ? 700 : 500,
                        fontSize: 30,
                        lineHeight: 1.42,
                        color: safeTextColor("light", "primary"),
                        backgroundColor: isHl ? INSIDER_THEME.marker : "transparent",
                        padding: isHl ? "4px 10px" : "4px 0",
                        borderRadius: 6,
                      }}
                    >
                      {line}
                    </div>
                  );
                })}
                {[0.92, 0.78, 0.86, 0.64, 0.9, 0.72].map((w, i) => (
                  <div
                    key={`bar-${i}`}
                    style={{
                      width: `${w * 100}%`,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: "#EDEDF0",
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ position: "absolute", ...phraseBox, display: "flex", alignItems: isPortrait ? "flex-start" : "center" }}>
        <KineticPhraseOverlay
          phrases={phrases}
          sceneStartFrame={sceneStartFrame}
          durationFrames={durationFrames}
          wordTimestamps={wordTimestamps}
          fontSize={isPortrait ? 66 : 58}
          heroSize={isPortrait ? 126 : 112}
          align={isPortrait ? "center" : "left"}
        />
      </div>
    </AbsoluteFill>
  );
};
