import { Composition } from "remotion";
import { MyComposition } from "./Composition";
import { Lightbulb, LIGHTBULB_FRAMES } from "./videos/lightbulb/Lightbulb";
import { BachDang, BACHDANG_FRAMES } from "./videos/bachdang/BachDang";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition id="LightbulbShort" component={Lightbulb} durationInFrames={LIGHTBULB_FRAMES} fps={30} width={1080} height={1920} />
      <Composition id="BachDangShort" component={BachDang} durationInFrames={BACHDANG_FRAMES} fps={30} width={1080} height={1920} />
    </>
  );
};
