import { Composition } from "remotion";
import { IklanTebarQuran, TOTAL } from "./IklanTebarQuran";

export const RemotionRoot: React.FC = () => (
  <Composition id="Iklan" component={IklanTebarQuran} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
);
