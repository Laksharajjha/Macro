import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTimestamp } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME, safeTextColor } from "../theme/studioTheme";

export type TokenStyle = "normal" | "bold" | "italic" | "hero";

export interface PhraseToken {
  text: string;
  style: TokenStyle;
}

const TOKEN_SOURCE = String.raw`\*\*([^*]+)\*\*|_([^_]+)_|\^([^^]+)\^|(\S+)`;

/**
 * Parse inline phrase markup into styled word tokens:
 *   **heavy bold**  _italic emphasis_  ^HERO NUMBER^  plain words
 */
export function parsePhrase(raw: string): PhraseToken[] {
  const out: PhraseToken[] = [];
  const re = new RegExp(TOKEN_SOURCE, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m[1]) {
      m[1].split(/\s+/).filter(Boolean).forEach((t) => out.push({ text: t, style: "bold" }));
    } else if (m[2]) {
      m[2].split(/\s+/).filter(Boolean).forEach((t) => out.push({ text: t, style: "italic" }));
    } else if (m[3]) {
      out.push({ text: m[3].trim(), style: "hero" });
    } else if (m[4]) {
      out.push({ text: m[4], style: "normal" });
    }
  }
  return out;
}

/** Derive 3-6 word kinetic phrases from narration (numbers become hero tokens, last word bold). */
export function autoPhrases(text: string, maxWords = 5): string[] {
  const words = text
    .replace(/[*_^]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const groups = Math.max(1, Math.ceil(words.length / maxWords));
  const per = Math.ceil(words.length / groups);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += per) {
    const chunk = words.slice(i, i + per);
    let hasHero = false;
    const marked = chunk.map((w) => {
      if (!hasHero && /\d/.test(w)) {
        hasHero = true;
        return `^${w.replace(/[.,;:!?]+$/, "")}^`;
      }
      return w;
    });
    if (!hasHero && marked.length > 1) {
      marked[marked.length - 1] = `**${marked[marked.length - 1]}**`;
    }
    out.push(marked.join(" "));
  }
  return out;
}

interface KineticPhraseOverlayProps {
  phrases: string[];
  /** Global start frame of the beat (for syncing to narration word timestamps). */
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
  fontSize?: number;
  heroSize?: number;
  align?: "left" | "center";
  /** Canvas surface contrast guard: "light" enforces dark ink (#111111), "dark" uses #FFFFFF. */
  surface?: "light" | "dark";
  /** Fraction of the beat used for word reveals when no timestamps fall inside the beat. */
  revealWindow?: [number, number];
}

/**
 * Word-synced, mixed-weight kinetic typography. Phrases hard-cut in sequence; within a
 * phrase each word appears in real time with the narration. Unrevealed words keep their
 * layout slot (opacity 0) so lines never reflow or jump.
 */
export const KineticPhraseOverlay: React.FC<KineticPhraseOverlayProps> = ({
  phrases,
  sceneStartFrame,
  durationFrames,
  wordTimestamps,
  fontSize = 66,
  heroSize = 124,
  align = "center",
  surface = "light",
  revealWindow = [0.02, 0.86],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const parsed = useMemo(
    () => phrases.filter((p) => p.trim().length > 0).map(parsePhrase).filter((t) => t.length > 0),
    [phrases]
  );

  const revealFrames = useMemo(() => {
    const total = parsed.reduce((acc, p) => acc + p.length, 0);
    const sceneEnd = sceneStartFrame + durationFrames;
    const spoken = wordTimestamps
      .map((w) => Math.round((w.start_ms / 1000) * fps))
      .filter((f) => f >= sceneStartFrame && f < sceneEnd)
      .map((f) => f - sceneStartFrame);
    const startF = Math.round(durationFrames * revealWindow[0]);
    const span = Math.max(1, Math.round(durationFrames * (revealWindow[1] - revealWindow[0])));
    const out: number[] = [];
    for (let i = 0; i < total; i++) {
      if (i === 0) {
        out.push(0);
      } else if (spoken.length >= 2) {
        out.push(spoken[Math.min(spoken.length - 1, Math.floor((i * spoken.length) / total))]);
      } else {
        out.push(startF + Math.floor((i * span) / Math.max(1, total)));
      }
    }
    return out;
  }, [parsed, sceneStartFrame, durationFrames, wordTimestamps, fps, revealWindow]);

  if (parsed.length === 0) return null;

  // Global token index where each phrase begins
  const phraseStartIdx: number[] = [];
  let acc = 0;
  for (const p of parsed) {
    phraseStartIdx.push(acc);
    acc += p.length;
  }

  let active = 0;
  for (let p = 1; p < parsed.length; p++) {
    if (frame >= revealFrames[phraseStartIdx[p]]) active = p;
  }

  const tokens = parsed[active];
  const baseIdx = phraseStartIdx[active];
  const multi = tokens.length > 1;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        justifyContent: align === "center" ? "center" : "flex-start",
        textAlign: align,
        gap: "6px 20px",
        width: "100%",
        fontFamily: FONTS.sans,
        fontSize,
        lineHeight: 1.1,
        letterSpacing: "-0.03em",
      }}
    >
      {tokens.map((tok, i) => {
        const r = revealFrames[baseIdx + i] ?? 0;
        const prog = i === 0 ? 1 : Math.min(1, Math.max(0, (frame - r) / 2));

        const inkPrimary = safeTextColor(surface, "primary");
        const style: React.CSSProperties =
          tok.style === "hero"
            ? {
                color: surface === "light" ? INSIDER_THEME.accent : inkPrimary,
                fontWeight: 900,
                fontSize: heroSize,
                lineHeight: 1.0,
                letterSpacing: "-0.05em",
                width: multi ? "100%" : undefined,
                textAlign: align,
              }
            : tok.style === "bold"
            ? { color: inkPrimary, fontWeight: 800 }
            : tok.style === "italic"
            ? {
                color: inkPrimary,
                fontFamily: FONTS.serif,
                fontWeight: 700,
                fontStyle: "italic",
              }
            : { color: inkPrimary, fontWeight: 500 };

        return (
          <span
            key={`${active}-${i}`}
            style={{
              display: "inline-block",
              opacity: prog,
              ...style,
            }}
          >
            {tok.text}
          </span>
        );
      })}
    </div>
  );
};
