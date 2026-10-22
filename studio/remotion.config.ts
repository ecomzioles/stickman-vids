import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
if (process.env.STUDIO_BROWSER_EXECUTABLE) Config.setBrowserExecutable(process.env.STUDIO_BROWSER_EXECUTABLE);
