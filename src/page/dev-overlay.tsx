import { Retouche } from "retouche-dev";

import retoucheConfig from "../../retouche.config.ts";

export default function DevOverlay() {
  return <Retouche config={retoucheConfig} />;
}
