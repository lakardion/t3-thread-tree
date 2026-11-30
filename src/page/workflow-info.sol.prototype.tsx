// Two placements for the Workflows eye and two layouts for its read-only modal.
import { Eye, Terminal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Fold, HINT, SettingsGroup } from "./settings-ui.tsx";
import { FIELD_TEXT, type ProtoSetting, type ProtoWorkflow } from "./workflow-info.prototype-data.ts";
import type { VariantProps } from "./workflow-info.prototype.tsx";
import { changes, label } from "./workflow-settings.tsx";

type Draft = Record<string, string | boolean | undefined>;

function settingText(setting: ProtoSetting) {
  if (setting.field === "extra-prompt") return setting.value ? "Optional. Set." : "Optional. Not set.";
  return setting.value == null
    ? "Default"
    : typeof setting.value === "string"
      ? setting.value
      : JSON.stringify(setting.value);
}

function Facts({ items }: { items: { name: string; value: string }[] }) {
  if (!items.length) return <p className="text-muted-foreground">None</p>;
  return (
    <dl className="grid gap-1.5">
      {items.map(({ name, value }) => (
        <div key={name} className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function About({ workflow, sheet }: { workflow: ProtoWorkflow; sheet: boolean }) {
  const triggers = workflow.triggers.filter(({ kind }) => kind !== "manual");
  const sections: { heading: string; content: ReactNode }[] = [];
  if (workflow.what) {
    sections.push({
      heading: "What it does",
      content: (
        <div className="grid gap-2">
          {workflow.what.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      ),
    });
  }
  sections.push({
    heading: "Start input",
    content: <Facts items={workflow.fields.map((field) => ({ name: field, value: FIELD_TEXT[field] }))} />,
  });
  if (triggers.length) {
    sections.push({
      heading: "Trigger",
      content: (
        <div className="grid gap-1">
          {triggers.map(({ text }) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      ),
    });
  }
  sections.push({
    heading: "Settings",
    content: (
      <Facts
        items={workflow.settings.map((setting) => ({ name: label(setting.field), value: settingText(setting) }))}
      />
    ),
  });
  if (workflow.needs) {
    sections.push({
      heading: "Needs",
      content: (
        <ul className="list-disc space-y-1 pl-4">
          {workflow.needs.map((need) => (
            <li key={need}>{need}</li>
          ))}
        </ul>
      ),
    });
  }

  return (
    <DialogContent
      aria-describedby={undefined}
      className={cn(
        "grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0",
        sheet
          ? "inset-y-0 right-0 left-auto h-dvh max-w-[min(100%,34rem)] translate-x-0 translate-y-0 rounded-none border-y-0 border-r-0 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
          : "max-h-[calc(100dvh-2rem)] sm:max-w-xl",
      )}
    >
      <header className="border-b px-5 py-4 pr-12">
        <DialogTitle className="leading-tight wrap-anywhere">{workflow.name}</DialogTitle>
      </header>
      <div
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain px-5 text-sm leading-relaxed",
          !sheet && "grid gap-4 py-4",
        )}
      >
        {sections.map(({ heading, content }) => (
          <section
            key={heading}
            className={cn(
              "grid min-w-0 gap-1.5 wrap-anywhere",
              sheet && "grid-cols-[6.25rem_minmax(0,1fr)] gap-3 border-b py-4 last:border-b-0 max-[360px]:grid-cols-1",
            )}
          >
            <h3 className={cn("text-[13px] font-semibold", sheet && "text-muted-foreground")}>{heading}</h3>
            {content}
          </section>
        ))}
        {workflow.what === null && (
          <p className={cn(HINT, "leading-relaxed wrap-anywhere", sheet && "py-4")}>
            No description. Add a <code>{"/** */"}</code> comment above <code>workflow(...)</code> in{" "}
            <code>{workflow.file}</code>.
          </p>
        )}
      </div>
    </DialogContent>
  );
}

function SettingsForm({ settings, onSave }: { settings: ProtoSetting[]; onSave: (settings: ProtoSetting[]) => void }) {
  const id = useId();
  const values = Object.fromEntries(settings.filter((s) => s.value !== undefined).map((s) => [s.key, s.value]));
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(
      settings.map(({ key, value }) => [
        key,
        value == null || typeof value === "boolean"
          ? (value ?? undefined)
          : typeof value === "string"
            ? value
            : JSON.stringify(value),
      ]),
    ),
  );
  const pending = changes(settings, draft, values);
  const set = (key: string, value: Draft[string]) => setDraft((previous) => ({ ...previous, [key]: value }));

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const updates = new Map(pending.map(({ key, value }) => [key, value]));
        onSave(
          settings.map((setting) =>
            updates.has(setting.key) ? { ...setting, value: updates.get(setting.key) ?? undefined } : setting,
          ),
        );
      }}
    >
      {settings.map(({ key, field, type }) => {
        const controlId = `${id}-${field}`;
        const value = draft[key];
        return (
          <div key={key} className="grid gap-1">
            <div className="flex items-center justify-between">
              <Label htmlFor={controlId} className="text-xs">
                {label(field)}
              </Label>
              {type !== "other" && value !== undefined && value !== "" && (
                <button
                  type="button"
                  className="text-[11px] text-muted-foreground hover:underline"
                  onClick={() => set(key, undefined)}
                >
                  Use default
                </button>
              )}
            </div>
            {type === "other" ? (
              <code
                id={controlId}
                className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] break-all"
              >
                <Terminal className="size-3 shrink-0" /> t3 workflow store set {key} '…'
              </code>
            ) : type === "boolean" ? (
              <Switch id={controlId} checked={value === true} onCheckedChange={(checked) => set(key, checked)} />
            ) : field === "extra-prompt" ? (
              <>
                <Textarea
                  id={controlId}
                  rows={3}
                  placeholder="None"
                  value={String(value ?? "")}
                  onChange={(e) => set(key, e.target.value)}
                  className="text-[13px]"
                />
                <p className={HINT}>Adds one last agent step to each run.</p>
              </>
            ) : (
              <Input
                id={controlId}
                type={type === "number" ? "number" : "text"}
                placeholder="Default"
                value={String(value ?? "")}
                onChange={(e) => set(key, e.target.value)}
                className="h-8 text-[13px]"
              />
            )}
          </div>
        );
      })}
      <Button type="submit" size="sm" className="justify-self-end" disabled={!pending.length}>
        Save
      </Button>
    </form>
  );
}

function WorkflowRow({ workflow, sheet = false }: { workflow: ProtoWorkflow; sheet?: boolean }) {
  const [settings, setSettings] = useState(workflow.settings);
  const count = settings.filter(({ value }) => value != null).length;
  const aboutLabel = `About ${workflow.name}`;
  const eye = (
    <DialogTrigger asChild>
      <Button type="button" variant="quiet" size="icon-sm" aria-label={aboutLabel} title={aboutLabel}>
        <Eye aria-hidden />
      </Button>
    </DialogTrigger>
  );

  return (
    <Dialog>
      {settings.length ? (
        <div className={cn(sheet && "relative [&_[data-slot=collapsible-trigger]]:pl-11")}>
          {sheet && <div className="absolute top-1 left-2">{eye}</div>}
          <Fold
            label={workflow.name}
            value={count ? `${count} of ${settings.length} set` : "Defaults"}
            tone={count ? "ok" : "none"}
            action={sheet ? undefined : eye}
          >
            <SettingsForm settings={settings} onSave={setSettings} />
          </Fold>
        </div>
      ) : (
        <div
          className={cn(
            "flex min-h-10 items-center gap-1 text-[13px]",
            sheet ? "px-2" : "justify-between pr-[34px] pl-3",
          )}
        >
          {sheet && eye}
          <span>{workflow.name}</span>
          {!sheet && eye}
        </div>
      )}
      <About workflow={{ ...workflow, settings }} sheet={sheet} />
    </Dialog>
  );
}

function CenteredDialog({ workflows }: VariantProps) {
  return (
    <SettingsGroup title="Workflows">
      {workflows.map((workflow) => (
        <WorkflowRow key={workflow.name} workflow={workflow} />
      ))}
    </SettingsGroup>
  );
}

function SideSheet({ workflows }: VariantProps) {
  return (
    <SettingsGroup title="Workflows">
      {workflows.map((workflow) => (
        <WorkflowRow key={workflow.name} workflow={workflow} sheet />
      ))}
    </SettingsGroup>
  );
}

export const VARIANTS_sol = [
  { id: "sol-a", label: "Row-end eye · Dialog", model: "OpenAI Sol", Component: CenteredDialog },
  { id: "sol-b", label: "Leading eye · Side sheet", model: "OpenAI Sol", Component: SideSheet },
];
