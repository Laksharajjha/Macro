import React from "react";
import { Composition } from "remotion";
import { ExplainerVideo } from "./compositions/ExplainerVideo";
import { VideoStoryboard, VideoStoryboardSchema } from "./types/storyboard";
import sampleStoryboardJson from "../public/sample_storyboard.json";

const defaultStoryboard: VideoStoryboard =
  VideoStoryboardSchema.parse(sampleStoryboardJson);

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="MacroPulseVideo"
      component={ExplainerVideo}
      durationInFrames={defaultStoryboard.total_duration_frames}
      fps={defaultStoryboard.fps}
      width={1920}
      height={1080}
      schema={VideoStoryboardSchema}
      defaultProps={defaultStoryboard}
    />
  );
};
