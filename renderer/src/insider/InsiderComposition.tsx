import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Loop,
  Sequence,
  staticFile,
  useVideoConfig,
} from "remotion";
import { normalizeSceneTimeline, type Scene, type VideoStoryboard } from "../types/storyboard";
import { FONTS } from "../theme";
import { INSIDER_THEME } from "../theme/studioTheme";
import type { Continuity } from "../components/InsiderShared";
import { InsiderSceneRenderer } from "./InsiderSceneRouter";

function resolveMediaSrc(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  return staticFile(path.startsWith("/") ? path.slice(1) : path);
}

/** Key identifying a visual anchor; consecutive beats with the same key continue seamlessly. */
function anchorKey(scene: Scene): string {
  switch (scene.scene_type) {
    case "FloatingHeroAnchor":
      return `FHA|${scene.local_path || scene.image_query || ""}|${scene.anchor?.label || ""}|${scene.anchor?.monogram || ""}`;
    case "ZoomingScreenPan":
      return `ZSP|${scene.local_path || scene.image_query || ""}|${scene.screen_title || ""}`;
    case "MediaFrameCard":
      return `FHA|${scene.local_path || scene.query || ""}|${scene.headline || ""}`;
    default:
      return `UNIQUE|${scene.scene_id}`;
  }
}

/** Direct cut wrapper with zero opacity-0 white strobe flash on scene boundaries. */
const InsiderCut: React.FC<{ isContinuation: boolean; children: React.ReactNode }> = ({
  children,
}) => {
  return <AbsoluteFill>{children}</AbsoluteFill>;
};

/**
 * InsiderForce-style edited Shorts composition: pure #FFFFFF canvas, floating visuals,
 * word-synced kinetic phrases, rapid beat cuts, and a minimal EPXLAIN watermark.
 */
export const InsiderComposition: React.FC<VideoStoryboard> = ({
  audio_path,
  bgm_path,
  word_timestamps,
  scenes,
}) => {
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const normalized = useMemo(() => normalizeSceneTimeline(scenes, fps).scenes, [scenes, fps]);

  const continuities = useMemo<Continuity[]>(() => {
    const out: Continuity[] = [];
    let prevKey = "";
    for (let i = 0; i < normalized.length; i++) {
      const key = anchorKey(normalized[i]);
      if (i > 0 && key === prevKey && !key.startsWith("UNIQUE|")) {
        const prev = out[i - 1];
        out.push({
          offset: prev.offset + normalized[i - 1].duration_frames,
          total: 0,
          isContinuation: true,
        });
      } else {
        out.push({ offset: 0, total: 0, isContinuation: false });
      }
      prevKey = key;
    }
    // Back-fill run totals
    let i = 0;
    while (i < normalized.length) {
      let j = i;
      let total = normalized[i].duration_frames;
      while (j + 1 < normalized.length && out[j + 1].isContinuation) {
        j++;
        total += normalized[j].duration_frames;
      }
      for (let k = i; k <= j; k++) out[k].total = total;
      i = j + 1;
    }
    return out;
  }, [normalized]);

  const resolvedBgm = resolveMediaSrc(
    bgm_path && bgm_path.trim().length > 0 ? bgm_path : "/sfx/ambient_bed.wav"
  );

  return (
    <AbsoluteFill style={{ backgroundColor: INSIDER_THEME.canvas }}>
      <Loop durationInFrames={fps * 10}>
        <Audio src={resolvedBgm} volume={0.06} />
      </Loop>

      {audio_path && audio_path.trim().length > 0 && (
        <Audio src={resolveMediaSrc(audio_path)} volume={1.0} />
      )}

      {normalized.map((scene, idx) => {
        const c = continuities[idx];
        return (
          <React.Fragment key={scene.scene_id}>
            <Sequence from={scene.start_frame} durationInFrames={scene.duration_frames}>
              <InsiderCut isContinuation={c.isContinuation}>
                <InsiderSceneRenderer scene={scene} wordTimestamps={word_timestamps} continuity={c} />
              </InsiderCut>
            </Sequence>
            {!c.isContinuation && scene.sfx_cue !== "none" && (
              <Sequence from={scene.start_frame} durationInFrames={Math.min(45, scene.duration_frames)}>
                <Audio src={staticFile(`sfx/${scene.sfx_cue}.wav`)} volume={0.22} />
              </Sequence>
            )}
          </React.Fragment>
        );
      })}

      {/* Minimal watermark above the YouTube Shorts bottom UI safe zone */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: isPortrait ? 230 : 40,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 32,
            letterSpacing: "-0.03em",
            color: INSIDER_THEME.watermark,
          }}
        >
          EPXLAIN
        </span>
      </div>
    </AbsoluteFill>
  );
};
