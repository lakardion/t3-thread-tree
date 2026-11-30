/** The workflow modal of Settings → Workflows: what a workflow does, its start input, trigger, settings and needs. */
import { Eye } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import type { Field, Setting, Workflow } from "../shared/workflow-start.ts";
import { HINT } from "./settings-ui.tsx";

/** The field in sentence case: `extra-prompt` is "Extra prompt". */
export const label = (field: string) => {
  const text = field.replaceAll("-", " ");
  return text[0].toUpperCase() + text.slice(1);
};

/** Where a person can start a workflow that reads the field. */
const FIELD_TEXT: Record<Field, string> = {
  threadId: "a thread",
  pr: "a PR",
  stack: "a PR stack",
  threadIds: "Looks done",
  project: "a project",
  text: "free text",
};

/** A T3 trigger text as one line: `webhook sentry` is "Webhook: sentry", `daily at 09:00` is "Schedule: daily at 09:00". */
export const triggerLine = (t: string) =>
  t === "webhook"
    ? "Webhook"
    : t.startsWith("webhook ")
      ? `Webhook: ${t.slice(8)}`
      : /^(every|daily) /.test(t)
        ? `Schedule: ${t}`
        : t[0].toUpperCase() + t.slice(1);

/** The value of a setting in words. Null when the stored values are not loaded. */
export const settingText = (s: Setting, values: Record<string, unknown> | null) => {
  if (values === null) return null;
  const v = values[s.key];
  if (s.field === "extra-prompt") return v ? "Optional. Set." : "Optional. Not set.";
  if (v === undefined) return "Default";
  if (typeof v === "boolean") return v ? "On" : "Off";
  return typeof v === "string" ? v : JSON.stringify(v);
};

export const EyeButton = ({ name, onOpen }: { name: string; onOpen: () => void }) => (
  <Button
    type="button"
    variant="quiet"
    size="icon-sm"
    aria-label={`About ${name}`}
    title={`About ${name}`}
    onClick={onOpen}
  >
    <Eye className="size-4" />
  </Button>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-1.5">
    <h4 className="m-0 text-xs font-semibold text-muted-foreground">{title}</h4>
    <div className="grid gap-1.5 text-[13px]">{children}</div>
  </section>
);

function InfoStack({ w, values }: { w: Workflow; values: Record<string, unknown> | null }) {
  const d = w.description;
  return (
    <div className="grid gap-4">
      {d?.what.length ? (
        <Section title="What it does">
          {d.what.map((p) => (
            <p key={p} className="m-0 leading-relaxed">
              {p}
            </p>
          ))}
        </Section>
      ) : (
        !d && (
          <p className={cn(HINT, "m-0")}>
            No description. Add a <code>{"/** */"}</code> comment above <code>workflow(...)</code> in{" "}
            <code className="break-words">{w.file ?? "the workflow file"}</code>.
          </p>
        )
      )}
      <Section title="Start input">
        {w.fields === null ? (
          <p className="m-0 text-muted-foreground">Unknown</p>
        ) : w.fields.length ? (
          <ul className="m-0 grid list-none gap-1 p-0">
            {w.fields.map((f) => (
              <li key={f} className="flex items-baseline gap-2">
                <span>From {FIELD_TEXT[f]}</span>
                <code className="text-[11px] text-muted-foreground">{f}</code>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-muted-foreground">None</p>
        )}
      </Section>
      {w.triggers.length > 0 && (
        <Section title="Trigger">
          {w.triggers.map((t) => (
            <p key={t} className="m-0">
              {triggerLine(t)}
            </p>
          ))}
        </Section>
      )}
      {w.settings?.length ? (
        <Section title="Settings">
          <ul className="m-0 grid list-none gap-1 p-0">
            {w.settings.map((s) => (
              <li key={s.key} className="flex justify-between gap-3">
                <span>{label(s.field)}</span>
                <span className="truncate text-muted-foreground">{settingText(s, values)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {d?.needs && (
        <Section title="Needs">
          <ul className="m-0 grid list-disc gap-0.5 pl-4">
            {d.needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** The modal of one workflow. `values` are the stored settings, null when not loaded. */
export const WorkflowInfo = ({
  w,
  values,
  onClose,
}: {
  w: Workflow | null;
  values: Record<string, unknown> | null;
  onClose: () => void;
}) => (
  <Dialog open={!!w} onOpenChange={(o) => !o && onClose()}>
    <DialogContent className="max-h-[85vh] gap-4 overflow-y-auto p-5 sm:max-w-md">
      {w && (
        <>
          <DialogHeader className="text-left">
            <DialogTitle>{w.name}</DialogTitle>
            <DialogDescription className="sr-only">About the {w.name} workflow.</DialogDescription>
          </DialogHeader>
          <InfoStack w={w} values={values} />
        </>
      )}
    </DialogContent>
  </Dialog>
);
