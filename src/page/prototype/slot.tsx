/** Renders the current prototype variant with the given props. The baseline renders nothing. */
import { type ReactNode, useSyncExternalStore } from "react";

import { getVariant, subscribe } from "./variants.ts";

export function PrototypeSlot(props: Record<string, unknown>) {
  const Component = useSyncExternalStore(subscribe, getVariant).Component as (p: typeof props) => ReactNode;
  return <Component {...props} />;
}
