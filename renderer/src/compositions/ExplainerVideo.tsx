import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Loop,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  normalizeSceneTimeline,
  type Scene,
  type VideoStoryboard,
  type VisualTheme,
  type WordTimestamp,
} from "../types/storyboard";
import { COLORS, getThemePalette, hexToRgba } from "../theme";
import { STUDIO_THEME } from "../theme/studioTheme";
import { DarkCanvasBackground } from "../components/DarkCanvasBackground";
import { TactileStudioBackdrop } from "../components/TactileStudio";
import { AppleBentoGrid } from "../components/AppleBentoGrid";
import { AppleHardwareStage } from "../components/AppleHardwareStage";
import { AppleMetricLockup } from "../components/AppleMetricLockup";
import { AppleComparisonSplit } from "../components/AppleComparisonSplit";
import { AppleEditorialCut } from "../components/AppleEditorialCut";
import { AppleKineticStatement } from "../components/AppleKineticStatement";
import { InsiderComposition } from "../insider/InsiderComposition";
import { InsiderSceneRenderer } from "../insider/InsiderSceneRouter";
import {
  AudioSpectrumBar,
  TopHookBanner,
} from "../components/CinemaRig";
import { CameraRig } from "../components/CameraRig";
import { KineticCaptions } from "../components/KineticCaptions";
import { StatHeroScene } from "../scenes/StatHeroScene";
import { LineChartScene } from "../scenes/LineChartScene";
import { HeadlineCalloutScene } from "../scenes/HeadlineCalloutScene";
import { EntityFlowScene } from "../scenes/EntityFlowScene";
import { SplitComparisonScene } from "../scenes/SplitComparisonScene";
import { RacingBarsScene } from "../scenes/RacingBarsScene";
import { EventTimelineScene } from "../scenes/EventTimelineScene";
import { MediaFrameCard } from "../scenes/MediaFrameCard";
import { KineticStatHero } from "../scenes/KineticStatHero";
import { SplitVersusClash } from "../scenes/SplitVersusClash";
import { NodeFlowDiagram } from "../scenes/NodeFlowDiagram";
import { NewspaperHighlight } from "../scenes/NewspaperHighlight";
import { ScrubbingTimeline } from "../scenes/ScrubbingTimeline";
import { TerminalCodeReveal } from "../scenes/TerminalCodeReveal";
import { KineticQuoteCard } from "../scenes/KineticQuoteCard";
import { TactileExplainerScene } from "../scenes/TactileExplainerScene";
import { BezelHeroScene } from "../scenes/BezelHeroScene";
import { MedallionVersusScene } from "../scenes/MedallionVersusScene";
import { EditorialStatSlam } from "../scenes/EditorialStatSlam";
import { FullBleedDocumentCut } from "../scenes/FullBleedDocumentCut";

function resolveMediaSrc(path: string): string {
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:")
  ) {
    return path;
  }
  const clean = path.startsWith("/") ? path.slice(1) : path;
  return staticFile(clean);
}

function getSceneAccent(
  scene: Scene | undefined,
  storyboardAccent?: string
): string {
  const fallback = storyboardAccent || COLORS.cyan;
  if (!scene) return fallback;
  switch (scene.scene_type) {
    case "stat_hero":
    case "line_chart":
    case "racing_bars":
    case "event_timeline":
    case "MediaFrameCard":
    case "KineticStatHero":
    case "SplitVersusClash":
    case "NodeFlowDiagram":
    case "NewspaperHighlight":
    case "ScrubbingTimeline":
    case "TerminalCodeReveal":
    case "KineticQuoteCard":
    case "TactileExplainerScene":
    case "BezelHeroScene":
    case "MedallionVersusScene":
    case "EditorialStatSlam":
    case "FullBleedDocumentCut":
    case "FloatingHeroAnchor":
    case "ZoomingScreenPan":
    case "SequentialFlowBuild":
    case "CornerFramedBulletReveal":
    case "MultiIconGridPop":
      return scene.accent_color || fallback;
    case "headline_callout":
    case "split_comparison":
      return COLORS.gold;
    case "entity_flow":
      return COLORS.cyan;
  }
}

const SceneRenderer: React.FC<{
  scene: Scene;
  wordTimestamps: WordTimestamp[];
  visualTheme: VisualTheme;
}> = ({ scene, wordTimestamps, visualTheme }) => {
  const useAppleStudio =
    visualTheme === "tactile_studio" || visualTheme === "archival_editorial";

  if (useAppleStudio) {
    const accent = STUDIO_THEME.accentBlue;
    switch (scene.scene_type) {
      case "MediaFrameCard":
        if (scene.treatment === "split_doc_card") {
          return (
            <AppleHardwareStage
              title={scene.headline}
              eyebrow="VISUAL EVIDENCE"
              localPath={scene.local_path}
              headlineBelow={scene.sublabel || scene.narration_segment}
              accentColor={accent}
            />
          );
        }
        return (
          <AppleEditorialCut
            categoryTag={scene.credit || "VISUAL EVIDENCE"}
            headline={scene.headline}
            sublabel={scene.sublabel}
            localPath={scene.local_path}
            durationFrames={scene.duration_frames}
            accentColor={accent}
          />
        );
      case "KineticStatHero":
        return (
          <AppleMetricLockup
            eyebrow={scene.delta_badge || "KEY SIGNAL"}
            headline={scene.headline}
            targetValue={scene.target_value}
            prefix={scene.prefix}
            suffix={scene.suffix}
            sublabel={scene.sublabel}
            accentColor={accent}
          />
        );
      case "EditorialStatSlam":
        return (
          <AppleMetricLockup
            eyebrow={scene.eyebrow || "KEY METRIC"}
            headline={scene.editorial_text || scene.narration_segment}
            targetValue={scene.stat_value}
            prefix={scene.prefix}
            suffix={scene.suffix}
            accentColor={accent}
          />
        );
      case "SplitVersusClash":
        return (
          <AppleComparisonSplit
            title={scene.title}
            leftHeader={scene.left_header}
            rightHeader={scene.right_header}
            rows={scene.rows.map((r) => ({
              metric: r.metric,
              leftVal: r.left_val,
              rightVal: r.right_val,
              winner: r.winner,
            }))}
            accentColor={accent}
          />
        );
      case "NodeFlowDiagram":
        return (
          <AppleBentoGrid
            title={scene.title}
            eyebrow={scene.subtitle || "SYSTEM ARCHITECTURE"}
            tiles={scene.nodes.map((n, i) => ({
              eyebrow: `NODE 0${i + 1}`,
              metric: n.metric,
              headline: n.label,
              dark: i % 2 === 1,
            }))}
            accentColor={accent}
          />
        );
      case "ScrubbingTimeline":
        return (
          <AppleBentoGrid
            title={scene.title}
            eyebrow="TIMELINE"
            tiles={scene.events.map((ev, i) => ({
              eyebrow: ev.date,
              metric: ev.impact_label,
              headline: ev.headline,
              detail: ev.description,
              dark: i % 2 === 1,
            }))}
            accentColor={accent}
          />
        );
      case "NewspaperHighlight":
        return (
          <AppleKineticStatement
            text={scene.headline_text}
            eyebrow={`${scene.source_name} • ${scene.date_label}`}
            attribution={scene.narration_segment}
            durationFrames={scene.duration_frames}
            highlightWords={scene.highlight_phrase.split(" ")}
            accentColor={accent}
          />
        );
      case "FullBleedDocumentCut":
        return (
          <AppleKineticStatement
            text={scene.headline_text}
            eyebrow={`${scene.source_name} • ${scene.date_label}`}
            attribution={scene.editorial_note || scene.narration_segment}
            durationFrames={scene.duration_frames}
            highlightWords={scene.highlight_phrase.split(" ")}
            accentColor={accent}
          />
        );
      case "TerminalCodeReveal":
        return (
          <AppleHardwareStage
            title={scene.title}
            eyebrow={scene.subtitle || "TECHNICAL SPEC"}
            lines={scene.lines.map((l) => `${l.prefix} ${l.code}`)}
            headlineBelow={scene.narration_segment}
            accentColor={accent}
          />
        );
      case "BezelHeroScene":
        return (
          <AppleHardwareStage
            title={scene.bezel_title || "SYSTEM"}
            lines={scene.bezel_lines}
            localPath={scene.local_path}
            headlineBelow={scene.editorial_text || scene.narration_segment}
            accentColor={accent}
          />
        );
      case "KineticQuoteCard":
        return (
          <AppleKineticStatement
            text={scene.quote_text}
            eyebrow={scene.sublabel || "THE TAKEAWAY"}
            attribution={scene.attribution}
            durationFrames={scene.duration_frames}
            accentColor={accent}
          />
        );
      case "TactileExplainerScene":
        return (
          <AppleBentoGrid
            title={scene.bezel_title || "KEY INSIGHT"}
            eyebrow={scene.bezel_subtitle || "ANALYSIS"}
            tiles={[
              {
                eyebrow: "CORE SIGNAL",
                headline: scene.editorial_text || scene.narration_segment,
                imagePath: scene.local_path,
                dark: false,
              },
              ...(scene.medallions || []).slice(0, 2).map((m, i) => ({
                eyebrow: m.monogram || `0${i + 1}`,
                headline: m.label || "Entity",
                dark: true,
              })),
              ...(scene.bezel_lines || []).slice(0, 1).map((ln) => ({
                eyebrow: "DETAIL",
                headline: ln,
                dark: false,
              })),
            ]}
            accentColor={accent}
          />
        );
      case "MedallionVersusScene":
        return (
          <AppleComparisonSplit
            title={scene.editorial_text || "Comparison"}
            eyebrow={scene.badge_label || "VS"}
            leftHeader={scene.medallions[0]?.label || "Option A"}
            rightHeader={scene.medallions[1]?.label || "Option B"}
            rows={[
              {
                metric: "Position",
                leftVal: scene.medallions[0]?.monogram || "A",
                rightVal: scene.medallions[1]?.monogram || "B",
                winner: "left",
              },
            ]}
            accentColor={accent}
          />
        );
    }
  }

  switch (scene.scene_type) {
    case "MediaFrameCard":
      return <MediaFrameCard scene={scene} visualTheme={visualTheme} />;
    case "KineticStatHero":
      return (
        <KineticStatHero
          scene={scene}
          wordTimestamps={wordTimestamps}
          visualTheme={visualTheme}
        />
      );
    case "SplitVersusClash":
      return <SplitVersusClash scene={scene} visualTheme={visualTheme} />;
    case "NodeFlowDiagram":
      return <NodeFlowDiagram scene={scene} visualTheme={visualTheme} />;
    case "NewspaperHighlight":
      return <NewspaperHighlight scene={scene} visualTheme={visualTheme} />;
    case "ScrubbingTimeline":
      return (
        <ScrubbingTimeline
          scene={scene}
          wordTimestamps={wordTimestamps}
          visualTheme={visualTheme}
        />
      );
    case "TerminalCodeReveal":
      return <TerminalCodeReveal scene={scene} visualTheme={visualTheme} />;
    case "KineticQuoteCard":
      return <KineticQuoteCard scene={scene} visualTheme={visualTheme} />;
    case "TactileExplainerScene":
      return <TactileExplainerScene scene={scene} />;
    case "BezelHeroScene":
      return <BezelHeroScene scene={scene} />;
    case "MedallionVersusScene":
      return <MedallionVersusScene scene={scene} />;
    case "EditorialStatSlam":
      return <EditorialStatSlam scene={scene} />;
    case "FullBleedDocumentCut":
      return <FullBleedDocumentCut scene={scene} />;
    case "FloatingHeroAnchor":
    case "ZoomingScreenPan":
    case "SequentialFlowBuild":
    case "CornerFramedBulletReveal":
    case "MultiIconGridPop":
      return <InsiderSceneRenderer scene={scene} wordTimestamps={wordTimestamps} />;
    case "stat_hero":
      return <StatHeroScene scene={scene} wordTimestamps={wordTimestamps} />;
    case "line_chart":
      return <LineChartScene scene={scene} />;
    case "headline_callout":
      return <HeadlineCalloutScene scene={scene} />;
    case "entity_flow":
      return <EntityFlowScene scene={scene} />;
    case "split_comparison":
      return <SplitComparisonScene scene={scene} />;
    case "racing_bars":
      return <RacingBarsScene scene={scene} />;
    case "event_timeline":
      return <EventTimelineScene scene={scene} wordTimestamps={wordTimestamps} />;
  }
};

const LegacyExplainerVideo: React.FC<VideoStoryboard> = ({
  visual_theme = "broadcast_doc",
  accent_color,
  total_duration_frames,
  hook_badge,
  audio_path,
  bgm_path,
  word_timestamps,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const { scenes: normalizedScenes, totalDurationFrames } = useMemo(
    () => normalizeSceneTimeline(scenes, fps),
    [scenes, fps]
  );

  const activeScene = useMemo(
    () =>
      normalizedScenes.find(
        (s) => frame >= s.start_frame && frame < s.start_frame + s.duration_frames
      ) ?? normalizedScenes[0],
    [normalizedScenes, frame]
  );

  const activeAccent = getSceneAccent(activeScene, accent_color);
  const palette = getThemePalette(visual_theme, activeAccent);

  const effectiveTotalFrames = Math.max(1, totalDurationFrames || total_duration_frames);
  const progressPct = Math.min(
    100,
    Math.max(0, (frame / effectiveTotalFrames) * 100)
  );

  const resolvedBgm = resolveMediaSrc(
    bgm_path && bgm_path.trim().length > 0 ? bgm_path : "/sfx/ambient_bed.wav"
  );

  const isTactileStudio =
    visual_theme === "tactile_studio" || visual_theme === "archival_editorial";
  const effectiveBarAccent = isTactileStudio ? STUDIO_THEME.accentBlue : activeAccent;

  return (
    <AbsoluteFill style={{ backgroundColor: isTactileStudio ? STUDIO_THEME.canvasBg : palette.bg }}>
      {/* Multi-layered 2.5D parallax HUD & theme backdrop (or clean Apple Studio canvas) */}
      {isTactileStudio ? (
        <TactileStudioBackdrop watermark="EPXLAIN" />
      ) : (
        <DarkCanvasBackground
          accentColor={activeAccent}
          visualTheme={visual_theme}
        />
      )}

      {/* Background music loop */}
      <Loop durationInFrames={fps * 10}>
        <Audio src={resolvedBgm} volume={0.07} />
      </Loop>

      {/* Continuous root narration audio (mounted outside any Sequence) */}
      {audio_path && audio_path.trim().length > 0 && (
        <Audio src={resolveMediaSrc(audio_path)} volume={1.0} />
      )}

      {/* Top Hook Banner (first 3 seconds) */}
      <TopHookBanner
        hookBadge={hook_badge}
        accentColor={effectiveBarAccent}
        isLightCanvas={isTactileStudio}
      />

      {/* Strictly sequential non-overlapping Scene Sequences */}
      {normalizedScenes.map((scene, idx) => (
        <React.Fragment key={scene.scene_id}>
          <Sequence
            from={scene.start_frame}
            durationInFrames={scene.duration_frames}
          >
            <CameraRig
              durationFrames={scene.duration_frames}
              transitionType={scene.transition_type}
              sceneIndex={idx}
            >
              <SceneRenderer
                scene={scene}
                wordTimestamps={word_timestamps}
                visualTheme={visual_theme}
              />
            </CameraRig>
          </Sequence>

          {scene.sfx_cue !== "none" && (
            <Sequence
              from={scene.start_frame}
              durationInFrames={Math.min(60, scene.duration_frames)}
            >
              <Audio
                src={staticFile(`sfx/${scene.sfx_cue}.wav`)}
                volume={0.35}
              />
            </Sequence>
          )}
        </React.Fragment>
      ))}

      {/* Live audio-reactive spectrum bar (dark modes only so studio watermark stays clean) */}
      {!isTactileStudio && (
        <AudioSpectrumBar
          wordTimestamps={word_timestamps}
          accentColor={effectiveBarAccent}
        />
      )}

      {/* Pop-in kinetic captions */}
      <KineticCaptions
        wordTimestamps={word_timestamps}
        accentColor={effectiveBarAccent}
        isLightCanvas={isTactileStudio}
      />

      {/* Sleek progress bar */}
      <div
        style={{
          position: "absolute",
          bottom: isPortrait ? 100 : 22,
          left: isPortrait ? 56 : 110,
          right: isPortrait ? 56 : 110,
          height: 5,
          borderRadius: 999,
          backgroundColor: isTactileStudio
            ? "rgba(0, 0, 0, 0.08)"
            : "rgba(255, 255, 255, 0.08)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            background: isTactileStudio
              ? STUDIO_THEME.accentBlue
              : `linear-gradient(90deg, ${COLORS.cyan}, ${COLORS.gold})`,
            borderRadius: 999,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

/** Routes insider_studio storyboards to the fast-paced edited Shorts engine. */
export const ExplainerVideo: React.FC<VideoStoryboard> = (props) =>
  props.visual_theme === "insider_studio" ? (
    <InsiderComposition {...props} />
  ) : (
    <LegacyExplainerVideo {...props} />
  );
