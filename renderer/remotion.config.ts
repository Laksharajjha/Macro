import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);

if (process.env.REMOTION_BROWSER_EXECUTABLE) {
  Config.setBrowserExecutable(process.env.REMOTION_BROWSER_EXECUTABLE);
} else if (process.platform === "darwin") {
  Config.setBrowserExecutable(
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  );
}
