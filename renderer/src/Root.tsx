import React from "react";
import { CalculateMetadataFunction, Composition } from "remotion";
import { ExplainerVideo } from "./compositions/ExplainerVideo";
import {
  normalizeSceneTimeline,
  VideoStoryboard,
  VideoStoryboardSchema,
} from "./types/storyboard";
import sampleStoryboardJson from "../public/sample_storyboard.json";

const defaultStoryboard: VideoStoryboard =
  VideoStoryboardSchema.parse(sampleStoryboardJson);

const calculateMetadata: CalculateMetadataFunction<VideoStoryboard> = ({
  props,
}) => {
  const isPortrait = props.aspect_ratio === "9:16";
  const fps = props.fps || 30;
  const { totalDurationFrames } = normalizeSceneTimeline(props.scenes, fps);
  return {
    durationInFrames: totalDurationFrames,
    fps,
    width: isPortrait ? 1080 : 1920,
    height: isPortrait ? 1920 : 1080,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="MacroPulseVideo"
      component={ExplainerVideo}
      durationInFrames={defaultStoryboard.total_duration_frames}
      fps={defaultStoryboard.fps || 30}
      width={defaultStoryboard.aspect_ratio === "9:16" ? 1080 : 1920}
      height={defaultStoryboard.aspect_ratio === "9:16" ? 1920 : 1080}
      schema={VideoStoryboardSchema}
      defaultProps={defaultStoryboard}
      calculateMetadata={calculateMetadata}
    />
  );
};
