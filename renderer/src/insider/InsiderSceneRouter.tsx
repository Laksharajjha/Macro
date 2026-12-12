import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import type { Scene, WordTimestamp } from "../types/storyboard";
import { autoPhrases, KineticPhraseOverlay } from "../components/KineticPhraseOverlay";
import { FloatingHeroAnchor } from "../components/FloatingHeroAnchor";
import { ZoomingScreenPan } from "../components/ZoomingScreenPan";
import { SequentialFlowBuild } from "../components/SequentialFlowBuild";
import { CornerFramedBulletReveal } from "../components/CornerFramedBulletReveal";
import { MultiIconGridPop } from "../components/MultiIconGridPop";
import { Continuity, medallion, NO_CONTINUITY } from "../components/InsiderShared";

function fmtNumber(v: number): string {
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Full-stage word-synced typographic beat (no anchor). */
const PhraseOnlyBeat: React.FC<{
  phrases: string[];
  sceneStartFrame: number;
  durationFrames: number;
  wordTimestamps: WordTimestamp[];
}> = ({ phrases, sceneStartFrame, durationFrames, wordTimestamps }) => {
  const { width, height } = useVideoConfig();
  const isPortrait = height > width;
  return (
    <AbsoluteFill
      style={{
        paddingLeft: isPortrait ? 64 : 160,
        paddingRight: isPortrait ? 64 : 160,
        paddingTop: isPortrait ? 300 : 120,
        paddingBottom: isPortrait ? 420 : 160,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <KineticPhraseOverlay
        phrases={phrases}
        sceneStartFrame={sceneStartFrame}
        durationFrames={durationFrames}
        wordTimestamps={wordTimestamps}
        fontSize={isPortrait ? 78 : 72}
        heroSize={isPortrait ? 148 : 136}
      />
    </AbsoluteFill>
  );
};

/**
 * Routes every storyboard scene type (new insider primitives + all legacy visual types)
 * onto the 5 fast-paced InsiderForce-style edited primitives. Backend schemas stay unchanged.
 */
export const InsiderSceneRenderer: React.FC<{
  scene: Scene;
  wordTimestamps: WordTimestamp[];
  continuity?: Continuity;
}> = ({ scene, wordTimestamps, continuity = NO_CONTINUITY }) => {
  const base = {
    sceneStartFrame: scene.start_frame,
    durationFrames: scene.duration_frames,
    wordTimestamps,
  };
  const narrationPhrases = autoPhrases(scene.narration_segment || "");
  const pick = (p?: string[]) => (p && p.length > 0 ? p : narrationPhrases);

  switch (scene.scene_type) {
    case "FloatingHeroAnchor":
      return (
        <FloatingHeroAnchor
          {...base}
          phrases={pick(scene.phrases)}
          imagePath={scene.local_path || ""}
          anchor={scene.anchor ?? null}
          continuity={continuity}
        />
      );
    case "ZoomingScreenPan":
      return (
        <ZoomingScreenPan
          {...base}
          phrases={pick(scene.phrases)}
          imagePath={scene.local_path || ""}
          screenTitle={scene.screen_title || ""}
          screenUrl={scene.screen_url || ""}
          screenLines={scene.screen_lines ?? []}
          highlightPhrase={scene.highlight_phrase || ""}
          zoomFrom={scene.zoom_from}
          zoomTo={scene.zoom_to}
          panFrom={scene.pan_from}
          panTo={scene.pan_to}
          continuity={continuity}
        />
      );
    case "SequentialFlowBuild":
      return (
        <SequentialFlowBuild
          {...base}
          phrases={scene.phrases ?? []}
          left={scene.left?.label || scene.left?.monogram ? scene.left : medallion("Before", 0)}
          right={scene.right?.label || scene.right?.monogram ? scene.right : medallion("After", 1)}
          resultStat={scene.result_stat || ""}
          resultLabel={scene.result_label || ""}
        />
      );
    case "CornerFramedBulletReveal":
      return (
        <CornerFramedBulletReveal
          title={scene.title || ""}
          bullets={
            scene.bullets && scene.bullets.length > 0
              ? scene.bullets
              : narrationPhrases.map((p) => p.replace(/[*_^]/g, ""))
          }
          cornerItems={
            scene.corner_items && scene.corner_items.length > 0
              ? scene.corner_items
              : [medallion(scene.title || "EPXLAIN", 0), medallion(scene.title || "EPXLAIN", 1)]
          }
          imagePath={scene.local_path || ""}
          durationFrames={scene.duration_frames}
          continuity={continuity}
        />
      );
    case "MultiIconGridPop":
      return (
        <MultiIconGridPop
          {...base}
          phrases={
            scene.phrases && scene.phrases.length > 0
              ? scene.phrases
              : scene.headline
              ? [`**${scene.headline}**`]
              : narrationPhrases
          }
          items={scene.items && scene.items.length > 0 ? scene.items : [medallion("A", 0), medallion("B", 1)]}
        />
      );

    // --- Legacy visual_type mappings ---
    case "MediaFrameCard":
      return (
        <FloatingHeroAnchor
          {...base}
          phrases={narrationPhrases}
          imagePath={scene.local_path}
          anchor={medallion(scene.headline, 0)}
          continuity={continuity}
        />
      );
    case "KineticStatHero":
      return (
        <PhraseOnlyBeat
          {...base}
          phrases={[`**${scene.headline}**`, `^${scene.prefix}${fmtNumber(scene.target_value)}${scene.suffix}^`]}
        />
      );
    case "EditorialStatSlam":
      return (
        <PhraseOnlyBeat
          {...base}
          phrases={[
            `**${scene.eyebrow || "The number"}**`,
            `^${scene.prefix}${fmtNumber(scene.stat_value)}${scene.suffix}^`,
          ]}
        />
      );
    case "SplitVersusClash": {
      const r = scene.rows[0];
      return (
        <SequentialFlowBuild
          {...base}
          phrases={[`**${scene.title}**`]}
          left={medallion(scene.left_header, 0)}
          right={medallion(scene.right_header, 1)}
          resultStat={r ? `${r.left_val} vs ${r.right_val}` : ""}
          resultLabel={r ? r.metric : ""}
        />
      );
    }
    case "MedallionVersusScene":
      return (
        <SequentialFlowBuild
          {...base}
          phrases={narrationPhrases.slice(0, 1)}
          left={scene.medallions[0] ?? medallion("A", 0)}
          right={scene.medallions[1] ?? medallion("B", 1)}
          resultStat={scene.badge_label}
        />
      );
    case "NodeFlowDiagram":
      return (
        <MultiIconGridPop
          {...base}
          phrases={[`**${scene.title}**`]}
          items={scene.nodes.slice(0, 4).map((n, i) => medallion(n.label, i))}
        />
      );
    case "TactileExplainerScene":
      return scene.medallions.length >= 2 ? (
        <MultiIconGridPop {...base} phrases={narrationPhrases} items={scene.medallions} />
      ) : (
        <FloatingHeroAnchor
          {...base}
          phrases={narrationPhrases}
          imagePath={scene.local_path}
          anchor={scene.medallions[0] ?? medallion(scene.bezel_title || "EPXLAIN", 0)}
          continuity={continuity}
        />
      );
    case "BezelHeroScene":
      return (
        <ZoomingScreenPan
          {...base}
          phrases={narrationPhrases}
          imagePath={scene.local_path}
          screenTitle={scene.bezel_title}
          screenLines={scene.bezel_lines}
          continuity={continuity}
        />
      );
    case "NewspaperHighlight":
      return (
        <ZoomingScreenPan
          {...base}
          phrases={narrationPhrases}
          screenTitle={scene.headline_text}
          screenUrl={scene.url_domain}
          screenLines={[scene.narration_segment]}
          highlightPhrase={scene.highlight_phrase}
          continuity={continuity}
        />
      );
    case "FullBleedDocumentCut":
      return (
        <ZoomingScreenPan
          {...base}
          phrases={narrationPhrases}
          screenTitle={scene.headline_text}
          screenUrl={scene.source_name}
          screenLines={[scene.editorial_note || scene.narration_segment]}
          highlightPhrase={scene.highlight_phrase}
          continuity={continuity}
        />
      );
    case "ScrubbingTimeline":
      return (
        <CornerFramedBulletReveal
          title={scene.title}
          bullets={scene.events.map((e) => `${e.date} — ${e.headline}`)}
          cornerItems={[medallion(scene.events[0]?.date ?? "Then", 0), medallion(scene.events[scene.events.length - 1]?.date ?? "Now", 1)]}
          durationFrames={scene.duration_frames}
          continuity={continuity}
        />
      );
    case "TerminalCodeReveal":
      return (
        <CornerFramedBulletReveal
          title={scene.title}
          bullets={scene.lines.map((l) => l.code)}
          cornerItems={[medallion(scene.title, 0), medallion(scene.subtitle || scene.title, 1)]}
          durationFrames={scene.duration_frames}
          continuity={continuity}
        />
      );
    case "KineticQuoteCard":
      return <PhraseOnlyBeat {...base} phrases={autoPhrases(scene.quote_text)} />;
    default:
      return <PhraseOnlyBeat {...base} phrases={narrationPhrases} />;
  }
};
