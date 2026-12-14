import { Composition } from "remotion";
import { Iklan, TOTAL } from "./Iklan";

export const RemotionRoot: React.FC = () => (
  <Composition id="Iklan" component={Iklan} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
);
