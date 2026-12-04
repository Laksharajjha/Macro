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
import type { Scene, VideoStoryboard, WordTimestamp } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";
import { DarkCanvasBackground } from "../components/DarkCanvasBackground";
import { StatHeroScene } from "../scenes/StatHeroScene";
import { LineChartScene } from "../scenes/LineChartScene";
import { HeadlineCalloutScene } from "../scenes/HeadlineCalloutScene";
import { EntityFlowScene } from "../scenes/EntityFlowScene";
import { SplitComparisonScene } from "../scenes/SplitComparisonScene";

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

const SceneRenderer: React.FC<{
  scene: Scene;
  wordTimestamps: WordTimestamp[];
}> = ({ scene, wordTimestamps }) => {
  switch (scene.scene_type) {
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
  }
};

const KineticCaptions: React.FC<{ wordTimestamps: WordTimestamp[] }> = ({
  wordTimestamps,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  const chunks = useMemo(() => {
    const out: WordTimestamp[][] = [];
    for (let i = 0; i < wordTimestamps.length; i += 3) {
      out.push(wordTimestamps.slice(i, i + 3));
    }
    return out;
  }, [wordTimestamps]);

  const activeChunk = useMemo(() => {
    return chunks.find((chunk) => {
      if (chunk.length === 0) return false;
      const start = chunk[0].start_ms;
      const end = chunk[chunk.length - 1].end_ms + 180;
      return currentMs >= start && currentMs <= end;
    });
  }, [chunks, currentMs]);

  if (!activeChunk || activeChunk.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        bottom: 54,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 14,
          padding: "12px 28px",
          borderRadius: 999,
          backgroundColor: "rgba(17, 22, 34, 0.88)",
          border: `1px solid ${COLORS.cardBorder}`,
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.5)",
        }}
      >
        {activeChunk.map((wt, idx) => {
          const isActive = currentMs >= wt.start_ms && currentMs <= wt.end_ms + 40;
          return (
            <span
              key={`${wt.start_ms}-${idx}`}
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: 30,
                letterSpacing: "-0.01em",
                color: isActive ? COLORS.cyan : COLORS.textPrimary,
                textShadow: isActive
                  ? `0 0 18px ${hexToRgba(COLORS.cyan, 0.55)}`
                  : "none",
              }}
            >
              {wt.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const ExplainerVideo: React.FC<VideoStoryboard> = ({
  total_duration_frames,
  audio_path,
  bgm_path,
  word_timestamps,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progressPct = Math.min(
    100,
    Math.max(0, (frame / Math.max(1, total_duration_frames)) * 100)
  );

  const resolvedBgm = resolveMediaSrc(
    bgm_path && bgm_path.trim().length > 0 ? bgm_path : "/sfx/ambient_bed.wav"
  );

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bgObsidian }}>
      {/* Ambient dark obsidian grid + film grain */}
      <DarkCanvasBackground />

      {/* Background music loop */}
      <Loop durationInFrames={fps * 10}>
        <Audio src={resolvedBgm} volume={0.07} />
      </Loop>

      {/* Optional narration audio */}
      {audio_path && audio_path.trim().length > 0 && (
        <Audio src={resolveMediaSrc(audio_path)} volume={1} />
      )}

      {/* Scene sequence & per-scene SFX cues */}
      {scenes.map((scene) => (
        <React.Fragment key={scene.scene_id}>
          <Sequence
            from={scene.start_frame}
            durationInFrames={scene.duration_frames}
          >
            <SceneRenderer scene={scene} wordTimestamps={word_timestamps} />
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

      {/* Kinetic burned-in keyword captions */}
      <KineticCaptions wordTimestamps={word_timestamps} />

      {/* Sleek bottom-third progress bar */}
      <div
        style={{
          position: "absolute",
          bottom: 24,
          left: 110,
          right: 110,
          height: 5,
          borderRadius: 999,
          backgroundColor: "rgba(255, 255, 255, 0.08)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            background: `linear-gradient(90deg, ${COLORS.cyan}, ${COLORS.gold})`,
            boxShadow: `0 0 14px ${hexToRgba(COLORS.cyan, 0.6)}`,
            borderRadius: 999,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
