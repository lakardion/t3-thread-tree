/** Two variants of the eye button and the workflow modal in Settings → Workflows. */
import { ChevronDown, Eye, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Fold, HINT, SettingsGroup } from "./settings-ui.tsx";
import { FIELD_TEXT, type ProtoSetting, type ProtoWorkflow } from "./workflow-info.prototype-data.ts";
import type { VariantProps } from "./workflow-info.prototype.tsx";
import { label } from "./workflow-settings.tsx";

const TRIGGER_KIND = { manual: "By hand", cron: "Schedule", webhook: "Webhook" } as const;

const settingText = (s: ProtoSetting) =>
  s.field === "extra-prompt"
    ? s.value
      ? "Optional. Set."
      : "Optional. Not set."
    : s.value === undefined
      ? "Default"
      : typeof s.value === "boolean"
        ? s.value
          ? "On"
          : "Off"
        : typeof s.value === "string"
          ? s.value
          : JSON.stringify(s.value);

const autoTriggers = (w: ProtoWorkflow) => w.triggers.filter((t) => t.kind !== "manual");

const noWhat = (w: ProtoWorkflow) => (
  <p className={cn(HINT, "m-0")}>
    No description. Add a <code>{"/** */"}</code> comment above <code>workflow(...)</code> in{" "}
    <code className="break-words">{w.file}</code>.
  </p>
);

const setCount = (w: ProtoWorkflow) => w.settings.filter((s) => s.value !== undefined).length;

/** The settings form of today, without the store: values are local only. */
function ProtoForm({ w }: { w: ProtoWorkflow }) {
  return (
    <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
      {w.settings.map((s) => {
        const id = `proto-${s.key}`;
        const v = typeof s.value === "string" || typeof s.value === "number" ? String(s.value) : "";
        return (
          <div key={s.key} className="grid gap-1">
            <Label htmlFor={id} className="text-xs">
              {label(s.field)}
            </Label>
            {s.type === "boolean" ? (
              <Switch id={id} defaultChecked={s.value === true} />
            ) : s.field === "extra-prompt" ? (
              <Textarea id={id} rows={3} placeholder="None" defaultValue={v} className="text-[13px]" />
            ) : s.type === "other" ? (
              <code className="rounded-[6px] bg-muted px-2 py-1 text-[11px] break-all">
                t3 workflow store set {s.key} '…'
              </code>
            ) : (
              <Input id={id} placeholder="Default" defaultValue={v} className="h-8 text-[13px]" />
            )}
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled>
          Save
        </Button>
      </div>
    </form>
  );
}

const EyeButton = ({ w, onOpen, className }: { w: ProtoWorkflow; onOpen: () => void; className?: string }) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    aria-label={`About ${w.name}`}
    title={`About ${w.name}`}
    onClick={onOpen}
    className={cn("size-7 text-muted-foreground hover:text-foreground", className)}
  >
    <Eye className="size-4" />
  </Button>
);

/* ------------------------------------------------------------------ */
/* Variant A: eye at the row end, centered dialog, headed stack.      */
/* ------------------------------------------------------------------ */

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-1.5">
    <h4 className="m-0 text-xs font-semibold text-muted-foreground">{title}</h4>
    <div className="grid gap-1.5 text-[13px]">{children}</div>
  </section>
);

function InfoStack({ w }: { w: ProtoWorkflow }) {
  const auto = autoTriggers(w);
  return (
    <div className="grid gap-4">
      {w.what ? (
        <Section title="What it does">
          {w.what.map((p) => (
            <p key={p} className="m-0 leading-relaxed">
              {p}
            </p>
          ))}
        </Section>
      ) : (
        noWhat(w)
      )}
      <Section title="Start input">
        {w.fields.length ? (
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
      {auto.length > 0 && (
        <Section title="Trigger">
          {auto.map((t) => (
            <p key={t.text} className="m-0">
              {t.text === TRIGGER_KIND[t.kind] ? t.text : `${TRIGGER_KIND[t.kind]}: ${t.text}`}
            </p>
          ))}
        </Section>
      )}
      {w.settings.length > 0 && (
        <Section title="Settings">
          <ul className="m-0 grid list-none gap-1 p-0">
            {w.settings.map((s) => (
              <li key={s.key} className="flex justify-between gap-3">
                <span>{label(s.field)}</span>
                <span className="truncate text-muted-foreground">{settingText(s)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {w.needs && (
        <Section title="Needs">
          <ul className="m-0 grid list-disc gap-0.5 pl-4">
            {w.needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function VariantA({ workflows }: VariantProps) {
  const [open, setOpen] = useState<ProtoWorkflow | null>(null);
  return (
    <>
      <SettingsGroup title="Workflows">
        {workflows.map((w) => {
          const eye = <EyeButton w={w} onOpen={() => setOpen(w)} />;
          if (!w.settings.length)
            return (
              <div key={w.name} className="flex items-center justify-between gap-2 py-1.5 pr-[34px] pl-3">
                <span className="text-[13px]">{w.name}</span>
                {eye}
              </div>
            );
          const n = setCount(w);
          return (
            <Fold
              key={w.name}
              label={w.name}
              value={n ? `${n} of ${w.settings.length} set` : "Defaults"}
              tone={n ? "ok" : "none"}
              action={eye}
            >
              <ProtoForm w={w} />
            </Fold>
          );
        })}
      </SettingsGroup>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[85vh] gap-4 overflow-y-auto p-5 sm:max-w-md">
          {open && (
            <>
              <DialogHeader className="text-left">
                <DialogTitle className="text-base">{open.name}</DialogTitle>
                <DialogDescription className="sr-only">About the {open.name} workflow.</DialogDescription>
              </DialogHeader>
              <InfoStack w={open} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Variant B: eye inline after the name, side sheet, label/value grid. */
/* ------------------------------------------------------------------ */

const Pair = ({ k, children }: { k: string; children: ReactNode }) => (
  <>
    <dt className="pt-px text-xs text-muted-foreground">{k}</dt>
    <dd className="m-0 min-w-0 text-[13px]">{children}</dd>
  </>
);

function InfoGrid({ w }: { w: ProtoWorkflow }) {
  const auto = autoTriggers(w);
  return (
    <div className="grid gap-4">
      {w.what ? (
        <div className="grid gap-2 text-[13px] leading-relaxed">
          {w.what.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
      ) : (
        noWhat(w)
      )}
      <dl className="m-0 grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-2.5 border-t pt-3">
        <Pair k="Start from">{w.fields.length ? w.fields.map((f) => FIELD_TEXT[f]).join(", ") : "None"}</Pair>
        {auto.length > 0 && <Pair k="Trigger">{auto.map((t) => t.text).join(", ")}</Pair>}
        {w.settings.length > 0 && (
          <Pair k="Settings">
            <ul className="m-0 grid list-none gap-1 p-0">
              {w.settings.map((s) => (
                <li key={s.key}>
                  {label(s.field)} <span className="text-muted-foreground">· {settingText(s)}</span>
                </li>
              ))}
            </ul>
          </Pair>
        )}
        {w.needs && (
          <Pair k="Needs">
            <ul className="m-0 grid list-disc gap-0.5 pl-4">
              {w.needs.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Pair>
        )}
      </dl>
    </div>
  );
}

function InlineFold({ w, eye }: { w: ProtoWorkflow; eye: ReactNode }) {
  const n = setCount(w);
  return (
    <Collapsible className="group">
      <div className="relative flex items-center gap-1 px-3 py-1.5">
        {/** The trigger fills the row behind the name; the eye sits above it, so its click does not fold. */}
        <CollapsibleTrigger aria-label={w.name} className="absolute inset-0" />
        <span className="pointer-events-none relative text-[13px]">{w.name}</span>
        <span className="relative">{eye}</span>
        <span className="pointer-events-none relative ml-auto flex items-center gap-1.5">
          <span className={cn("text-xs", n ? "text-status-done-fg" : "text-muted-foreground")}>
            {n ? `${n} of ${w.settings.length} set` : "Defaults"}
          </span>
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
        </span>
      </div>
      <CollapsibleContent className="px-3 pb-3">
        <ProtoForm w={w} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function VariantB({ workflows }: VariantProps) {
  const [open, setOpen] = useState<ProtoWorkflow | null>(null);
  return (
    <>
      <SettingsGroup title="Workflows">
        {workflows.map((w) => {
          const eye = <EyeButton w={w} onOpen={() => setOpen(w)} className="size-6 [&_svg]:size-3.5" />;
          return w.settings.length ? (
            <InlineFold key={w.name} w={w} eye={eye} />
          ) : (
            <div key={w.name} className="flex items-center gap-1 px-3 py-1.5">
              <span className="text-[13px]">{w.name}</span>
              {eye}
            </div>
          );
        })}
      </SettingsGroup>
      <Drawer direction="right" open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DrawerContent className="w-[min(24rem,calc(100%-2rem))] data-[vaul-drawer-direction=right]:sm:max-w-sm">
          {open && (
            <>
              <DrawerHeader className="flex-row items-center justify-between border-b px-4 py-2.5">
                <DrawerTitle className="text-base">{open.name}</DrawerTitle>
                <DrawerClose asChild>
                  <Button type="button" variant="ghost" size="icon" aria-label="Close" className="size-7">
                    <X className="size-4" />
                  </Button>
                </DrawerClose>
                <DrawerDescription className="sr-only">About the {open.name} workflow.</DrawerDescription>
              </DrawerHeader>
              <div className="overflow-y-auto p-4">
                <InfoGrid w={open} />
              </div>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}

export const VARIANTS_opus = [
  { id: "opus-a", label: "A: row-end eye, dialog", model: "Claude Opus 5.5", Component: VariantA },
  { id: "opus-b", label: "B: inline eye, side sheet", model: "Claude Opus 5.5", Component: VariantB },
];
