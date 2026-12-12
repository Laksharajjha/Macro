import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { APPLE_FONT_STACK, STUDIO_THEME } from "../theme/studioTheme";
import { appleSpring, MaskedLineReveal } from "../motion/appleMotion";
import { FONTS } from "../theme";

interface AppleKineticStatementProps {
  text: string;
  eyebrow?: string;
  attribution?: string;
  durationFrames: number;
  highlightWords?: string[];
  accentColor?: string;
}

/**
 * Unboxed full-stage display typography (64px-74px, #1D1D1F) revealing line-by-line
 * out of masked baselines (overflow: hidden + translateY) with #0071E3 emphasis.
 */
export const AppleKineticStatement: React.FC<AppleKineticStatementProps> = ({
  text,
  eyebrow = "THE TAKEAWAY",
  attribution = "",
  highlightWords = [],
  accentColor = STUDIO_THEME.accentBlue,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const headP = appleSpring(fps, frame, 0);

  // Split text into 2-4 balanced display lines for MaskedLineReveal
  const lines = useMemo(() => {
    const words = text.split(" ").filter(Boolean);
    const maxChars = isPortrait ? 20 : 28;
    const out: string[] = [];
    let current = "";
    for (const w of words) {
      if (current && (current + " " + w).length > maxChars) {
        out.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) out.push(current);
    return out;
  }, [text, isPortrait]);

  const highlightSet = new Set(
    highlightWords.map((w) => w.toLowerCase().replace(/[^a-z0-9$%.-]/g, ""))
  );

  // Check if a line contains an emphasis word or number to colorize with #0071E3
  const hasEmphasis = (line: string) =>
    line.split(" ").some((w) => {
      const clean = w.toLowerCase().replace(/[^a-z0-9$%.-]/g, "");
      return highlightSet.has(clean) || /\d/.test(clean);
    });

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 310 : 110,
        paddingLeft: isPortrait ? 52 : 130,
        paddingRight: isPortrait ? 52 : 130,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: 32,
      }}
    >
      <div
        style={{
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: 20,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: STUDIO_THEME.textOnLightSecondary,
          opacity: headP,
        }}
      >
        {eyebrow}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%" }}>
        {lines.map((line, idx) => (
          <MaskedLineReveal
            key={idx}
            lines={[line]}
            delayFrames={idx * 4}
            fontSize={isPortrait ? 64 : 72}
            lineHeight={1.12}
            fontWeight={800}
            color={
              hasEmphasis(line)
                ? accentColor
                : STUDIO_THEME.textOnLightPrimary
            }
          />
        ))}
      </div>

      {attribution ? (
        <div
          style={{
            paddingTop: 18,
            borderTop: "1px solid rgba(0, 0, 0, 0.10)",
            width: "100%",
            fontFamily: APPLE_FONT_STACK,
            fontWeight: 600,
            fontSize: 24,
            lineHeight: 1.38,
            color: STUDIO_THEME.textOnLightSecondary,
            opacity: headP,
          }}
        >
          {attribution}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
