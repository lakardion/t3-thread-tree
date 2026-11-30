/** Prototype: the eye button and the workflow modal in Settings → Workflows, with a picker for the variants. */
import type { ComponentType } from "react";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { VARIANTS_opus } from "./workflow-info.opus.prototype.tsx";
import { PROTO_WORKFLOWS, type ProtoWorkflow } from "./workflow-info.prototype-data.ts";
import { VARIANTS_sol } from "./workflow-info.sol.prototype.tsx";

/** Each variant renders the whole Workflows group from the fake workflows. */
export type VariantProps = { workflows: ProtoWorkflow[] };

type Variant = { id: string; label: string; model: string; Component: ComponentType<VariantProps> };

/** Variants register here. */
const VARIANTS: Variant[] = [...VARIANTS_opus, ...VARIANTS_sol];

export function WorkflowInfoProto() {
  const [id, setId] = useState(() => new URLSearchParams(location.search).get("variant") ?? VARIANTS[0]?.id);
  const v = VARIANTS.find((x) => x.id === id) ?? VARIANTS[0];
  const pick = (next: string) => {
    setId(next);
    const url = new URL(location.href);
    url.searchParams.set("variant", next);
    history.replaceState(null, "", url);
  };
  return (
    <div className="grid gap-2 rounded-lg border border-dashed border-primary p-2">
      <div className="flex flex-wrap gap-1">
        <span className="px-1 text-[11px] font-semibold text-primary">Prototype</span>
        {VARIANTS.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => pick(x.id)}
            className={cn(
              "rounded px-1.5 py-0.5 text-[11px]",
              x.id === v?.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            {x.label} · {x.model}
          </button>
        ))}
      </div>
      {v ? <v.Component workflows={PROTO_WORKFLOWS} /> : <p className="m-0 text-xs">No variant yet.</p>}
    </div>
  );
}
