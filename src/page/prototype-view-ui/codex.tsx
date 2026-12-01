/** Throwaway comparison of chip-by-chip edits and an expandable filter panel. */
import { Check, ChevronDown, Filter, ListFilter, ListTree, Plus, Rows3, X } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import type { Variant, VariantProps } from "./index.tsx";

const valuesByFacet = {
  Status: ["Needs input", "Plan ready", "Your turn", "Failed", "Working", "Idle and snoozed", "Done", "snoozed"],
  Stack: ["PR stack", "Virtual stack", "Joined stack", "None"],
  "Bottom of stack": ["Yes", "No"],
  "PR state": ["Draft", "Open", "Merged", "Closed", "No PR"],
  Checks: ["Failing", "Pending", "Passing", "None"],
  Review: ["Changes requested", "Review required", "Approved", "None"],
  Conflicts: ["Conflicting", "Clean"],
  "T3 project": ["Thread tree", "Frontend", "Wiki"],
  "Linear project": ["Filter views", "Developer experience", "No project"],
  "Issue key": ["TREE-006", "TREE-014", "FE-232", "No key"],
  "Review thread": ["Yes", "No"],
  "Watched label": ["needs-qa", "release-blocker", "None"],
};
type Facet = keyof typeof valuesByFacet;
type Operator = "is" | "is not";
type Condition = { facet: Facet; operator: Operator; values: string[] };
type View = { id: string; name: string; conditions: Condition[]; builtIn?: true };

const facets = Object.keys(valuesByFacet) as Facet[];
const groupable = ["Status", "Stack", "PR state", "Checks", "Review", "Conflicts", "Review thread", "Watched label"];
const groupOptions = ["None", "T3 project", "Linear project", ...groupable];
const initialViews: View[] = [
  { id: "all", name: "All", builtIn: true, conditions: [{ facet: "Status", operator: "is not", values: ["snoozed"] }] },
  {
    id: "needs",
    name: "Needs you",
    builtIn: true,
    conditions: [{ facet: "Status", operator: "is", values: ["Needs input", "Plan ready", "Your turn", "Failed"] }],
  },
  {
    id: "stacks",
    name: "My stacks",
    conditions: [{ facet: "Stack", operator: "is", values: ["PR stack", "Joined stack"] }],
  },
  { id: "ci", name: "Failing CI", conditions: [{ facet: "Checks", operator: "is", values: ["Failing"] }] },
];

const fieldClass = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm outline-offset-2";
const chipClass = "inline-flex max-w-full items-center rounded-md border bg-background text-foreground";

function toggleValue(condition: Condition, value: string) {
  const values = valuesByFacet[condition.facet].filter((option) =>
    option === value ? !condition.values.includes(option) : condition.values.includes(option),
  );
  return { ...condition, values };
}

function newCondition(facet: Facet): Condition {
  return { facet, operator: "is", values: [] };
}

function summary(condition: Condition) {
  return `${condition.facet} ${condition.operator} ${condition.values.join(" or ")}`;
}

function useViews() {
  const [views, setViews] = useState(initialViews);
  const [id, setId] = useState("all");
  const [draft, setDraft] = useState<Condition[] | null>(null);
  const [empty, setEmpty] = useState(false);
  const [nameAction, setNameAction] = useState<"save" | "rename" | null>(null);
  const [name, setName] = useState("");
  const [deleted, setDeleted] = useState<{ view: View; index: number } | null>(null);
  const view = views.find((item) => item.id === id) ?? initialViews[0];
  const conditions = draft ?? view.conditions;
  const modified = JSON.stringify(conditions) !== JSON.stringify(view.conditions);
  const trimmed = name.trim();
  const duplicate = views.some(
    (item) => item.name.toLowerCase() === trimmed.toLowerCase() && !(nameAction === "rename" && item.id === id),
  );

  function choose(next: string) {
    if (next === id) return;
    setId(next);
    setDraft(null);
    setEmpty(false);
  }

  function update(condition: Condition, previous = condition.facet) {
    const next = conditions.filter((item) => item.facet !== previous);
    const index = conditions.findIndex((item) => item.facet === previous);
    if (condition.values.length) next.splice(index < 0 ? next.length : index, 0, condition);
    setDraft(next);
  }

  function remove(facet: Facet) {
    setDraft(conditions.filter((item) => item.facet !== facet));
  }

  function save() {
    if (view.builtIn) return;
    setViews(views.map((item) => (item.id === id ? { ...item, conditions } : item)));
    setDraft(null);
  }

  function askName(action: "save" | "rename") {
    setName(action === "rename" ? view.name : "");
    setNameAction(action);
  }

  function submitName() {
    if (!trimmed || trimmed.length > 40 || duplicate) return;
    if (nameAction === "rename") {
      setViews(views.map((item) => (item.id === id ? { ...item, name: trimmed } : item)));
    } else {
      const next = { id: crypto.randomUUID(), name: trimmed, conditions };
      setViews([...views, next]);
      setId(next.id);
      setDraft(null);
    }
    setNameAction(null);
  }

  function deleteView() {
    if (view.builtIn) return;
    setDeleted({ view, index: views.indexOf(view) });
    setViews(views.filter((item) => item.id !== id));
    choose("all");
  }

  function undoDelete() {
    if (!deleted) return;
    setViews((current) => current.toSpliced(deleted.index, 0, deleted.view));
    setDeleted(null);
  }

  function showAll() {
    setId("all");
    setDraft(null);
    setEmpty(false);
  }

  return {
    views,
    view,
    conditions,
    modified,
    empty,
    setEmpty,
    choose,
    update,
    remove,
    save,
    askName,
    nameAction,
    setNameAction,
    name,
    setName,
    trimmed,
    duplicate,
    submitName,
    deleteView,
    undoDelete,
    deleted,
    setDeleted,
    showAll,
    discard: () => setDraft(null),
    clear: () => {
      setDraft([]);
      setEmpty(false);
    },
  };
}

type ViewState = ReturnType<typeof useViews>;

function NeedsCount() {
  return <span className="rounded bg-status-needs-input px-1 text-[11px] leading-4 text-white tabular-nums">3</span>;
}

function ViewPicker({ state }: { state: ViewState }) {
  const { view, modified } = state;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-w-40 gap-1.5 px-2 text-foreground max-compact:max-w-28 max-phone:max-w-25"
          aria-label={`View: ${view.name}${view.id === "needs" ? ", 3 threads" : ""}${modified ? ", modified" : ""}`}
        >
          <span className="truncate">{view.name}</span>
          {view.id === "needs" && <NeedsCount />}
          {modified && <span className="size-1.5 shrink-0 rounded-full bg-status-needs-input" />}
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Views</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={view.id} onValueChange={state.choose}>
          {state.views.map((item) => (
            <DropdownMenuRadioItem key={item.id} value={item.id}>
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.id === "needs" && <NeedsCount />}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {!view.builtIn && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => state.askName("rename")}>Rename view</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={state.deleteView}>
              Delete view
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={state.empty} onCheckedChange={state.setEmpty}>
          Preview empty results
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Grouping() {
  const [group, setGroup] = useState("None");
  const [subgroup, setSubgroup] = useState("None");

  return (
    <div className="flex items-center gap-0.5">
      <GroupingMenu
        label="Group by"
        value={group}
        options={groupOptions}
        setValue={(value) => {
          setGroup(value);
          if (value === "None" || value === subgroup) setSubgroup("None");
        }}
      />
      <GroupingMenu
        label="Subgroup by"
        value={subgroup}
        options={["None", ...groupable.filter((option) => option !== group)]}
        setValue={setSubgroup}
        disabled={group === "None"}
      />
    </div>
  );
}

function GroupingMenu({
  label,
  value,
  options,
  setValue,
  disabled = false,
}: {
  label: "Group by" | "Subgroup by";
  value: string;
  options: string[];
  setValue: (value: string) => void;
  disabled?: boolean;
}) {
  const Icon = label === "Group by" ? Rows3 : ListTree;
  const title = `${label}: ${disabled ? "Off" : value}`;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant={value === "None" ? "ghost" : "secondary"}
          className="max-compact:size-7 max-compact:px-0"
          title={title}
          aria-label={title}
          disabled={disabled}
        >
          <Icon className="size-3.5" />
          <span className="max-compact:hidden">{value === "None" ? label : value}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={setValue}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {option}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ModifiedActions({ state, onDiscard = state.discard }: { state: ViewState; onDiscard?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      <span className="mr-1 text-muted-foreground">Unsaved changes</span>
      <Button size="xs" variant="ghost" onClick={onDiscard}>
        Discard
      </Button>
      <Button size="xs" variant={state.view.builtIn ? "default" : "outline"} onClick={() => state.askName("save")}>
        Save as new
      </Button>
      {!state.view.builtIn && (
        <Button size="xs" onClick={state.save}>
          Save
        </Button>
      )}
    </div>
  );
}

function ViewFeedback({ state }: { state: ViewState }) {
  return (
    <>
      <Dialog
        open={state.nameAction !== null}
        onOpenChange={(open) => {
          if (!open) state.setNameAction(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogTitle>{state.nameAction === "rename" ? "Rename view" : "Save as new view"}</DialogTitle>
          <DialogDescription>Use a unique name up to 40 characters.</DialogDescription>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              state.submitName();
            }}
          >
            <label htmlFor="codex-view-name" className="grid gap-1.5 text-sm">
              View name
              <Input
                id="codex-view-name"
                required
                value={state.name}
                onChange={(event) => state.setName(event.target.value)}
              />
            </label>
            {state.duplicate && <p className="text-sm text-destructive">This name already exists.</p>}
            {state.trimmed.length > 40 && <p className="text-sm text-destructive">Use 40 characters or fewer.</p>}
            <Button
              className="justify-self-end"
              disabled={!state.trimmed || state.duplicate || state.trimmed.length > 40}
            >
              {state.nameAction === "rename" ? "Rename" : "Save view"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      {state.deleted &&
        createPortal(
          <div className="fixed inset-x-4 bottom-16 z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-md border bg-popover p-2 pl-3 text-sm text-popover-foreground shadow-lg">
            <span className="min-w-0 truncate" role="status">
              Deleted “{state.deleted.view.name}”
            </span>
            <Button size="xs" variant="outline" onClick={state.undoDelete}>
              Undo
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Dismiss notification"
              onClick={() => state.setDeleted(null)}
            >
              <X />
            </Button>
          </div>,
          document.body,
        )}
    </>
  );
}

function EmptyResults({ state }: { state: ViewState }) {
  if (!state.empty) return null;
  return (
    <div data-prototype-empty="" className="rounded-lg border bg-card px-4 py-12 text-center text-card-foreground">
      <style>{`#proto-list-top:has([data-prototype-empty]) ~ * { display: none; }`}</style>
      <Filter className="mx-auto mb-2 size-5 text-muted-foreground" />
      <h2 className="mb-3 text-sm font-semibold">No threads match “{state.view.name}”</h2>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="outline" onClick={state.showAll}>
          Show all threads
        </Button>
        {state.modified && (
          <Button size="sm" variant="ghost" onClick={state.clear}>
            Clear filter
          </Button>
        )}
      </div>
    </div>
  );
}

function OperatorField({ condition, onChange }: { condition: Condition; onChange: (condition: Condition) => void }) {
  return (
    <select
      aria-label={`${condition.facet} operator`}
      className={fieldClass}
      value={condition.operator}
      onChange={(event) => onChange({ ...condition, operator: event.target.value as Operator })}
    >
      <option value="is">is</option>
      <option value="is not">is not</option>
    </select>
  );
}

function Chip({
  condition,
  children,
  remove,
}: {
  condition: Condition;
  children: React.ReactNode;
  remove: () => void;
}) {
  return (
    <div className={chipClass}>
      {children}
      <Button
        className="rounded-l-none border-l"
        variant="ghost"
        size="icon-xs"
        aria-label={`Remove ${condition.facet} filter`}
        onClick={remove}
      >
        <X />
      </Button>
    </div>
  );
}

function ConditionEditor({ state, condition }: { state: ViewState; condition?: Condition }) {
  const available = facets.filter(
    (facet) => facet === condition?.facet || !state.conditions.some((item) => item.facet === facet),
  );
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<Condition | null>(condition ?? null);

  return (
    <Popover
      open={open}
      onOpenChange={(show) => {
        if (show) setNext(condition ?? null);
        setOpen(show);
      }}
    >
      <PopoverTrigger asChild>
        {condition ? (
          <Button
            variant="ghost"
            size="xs"
            className="min-w-0 shrink rounded-r-none font-normal"
            aria-label={`Edit ${summary(condition)}`}
          >
            <span className="truncate">
              <strong>{condition.facet}</strong> {condition.operator} {condition.values.join(" or ")}
            </span>
            <ChevronDown />
          </Button>
        ) : (
          <Button size="xs" variant="outline" disabled={!available.length}>
            <Plus /> Add filter
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={condition ? "Edit filter" : "Add filter"}
        className="grid w-72 gap-3 p-3"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">
            Facet
            <select
              className={`${fieldClass} text-foreground`}
              value={next?.facet ?? ""}
              onChange={(event) => setNext(newCondition(event.target.value as Facet))}
            >
              <option value="" disabled>
                Choose facet
              </option>
              {available.map((facet) => (
                <option key={facet}>{facet}</option>
              ))}
            </select>
          </label>
          {next && <OperatorField condition={next} onChange={setNext} />}
        </div>
        {next && (
          <fieldset className="grid gap-0.5">
            <legend className="mb-1 text-xs text-muted-foreground">Match any selected value</legend>
            {valuesByFacet[next.facet].map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-accent"
              >
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={next.values.includes(value)}
                  onChange={() => setNext(toggleValue(next, value))}
                />
                {value}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex justify-end gap-1.5 border-t pt-2">
          <Button size="xs" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="xs"
            disabled={!next?.values.length}
            onClick={() => {
              if (next) state.update(next, condition?.facet);
              setOpen(false);
            }}
          >
            {condition ? "Apply" : "Add condition"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ChipRow({ listTop }: VariantProps) {
  const state = useViews();
  return (
    <>
      <div className="flex items-center gap-1">
        <ViewPicker state={state} />
        <Grouping />
      </div>
      {listTop &&
        createPortal(
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5" aria-label="Active filters">
                {state.conditions.map((condition) => (
                  <Chip key={condition.facet} condition={condition} remove={() => state.remove(condition.facet)}>
                    <ConditionEditor state={state} condition={condition} />
                  </Chip>
                ))}
                <ConditionEditor key={state.view.id} state={state} />
              </div>
              {state.modified && <ModifiedActions state={state} />}
            </div>
            <EmptyResults state={state} />
          </>,
          listTop,
        )}
      <ViewFeedback state={state} />
    </>
  );
}

function PanelValues({ condition, update }: { condition: Condition; update: (next: Condition) => void }) {
  return (
    <div className="grid items-start gap-2 px-2 pb-2 max-phone:grid-cols-1 min-phone:grid-cols-[auto_1fr]">
      <OperatorField condition={condition} onChange={update} />
      <div className="flex flex-wrap gap-1" role="group" aria-label={`${condition.facet} values, match any selected`}>
        {valuesByFacet[condition.facet].map((value) => {
          const selected = condition.values.includes(value);
          return (
            <Button
              key={value}
              size="xs"
              variant={selected ? "secondary" : "outline"}
              aria-pressed={selected}
              onClick={() => update(toggleValue(condition, value))}
            >
              {selected && <Check />}
              {value}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function FilterPanel({
  state,
  editing,
  setEditing,
}: {
  state: ViewState;
  editing: Facet | null;
  setEditing: (next: Facet | null) => void;
}) {
  const available = facets.filter((facet) => !state.conditions.some((condition) => condition.facet === facet));
  const [operator, setOperator] = useState<Operator>("is");
  const pending = editing && available.includes(editing) ? { ...newCondition(editing), operator } : null;

  function remove(facet: Facet) {
    state.remove(facet);
    if (editing === facet) setEditing(null);
  }

  return (
    <section
      id="codex-filter-panel"
      aria-label="Filters"
      className="mb-3 max-w-3xl rounded-lg border bg-card text-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-sm font-semibold">Filters</h2>
          {state.conditions.length > 1 && <span className="text-xs text-muted-foreground">Match all conditions</span>}
        </div>
        {state.modified && (
          <ModifiedActions
            state={state}
            onDiscard={() => {
              setEditing(null);
              state.discard();
            }}
          />
        )}
      </div>
      <div className="grid gap-1.5 p-2">
        {state.conditions.map((condition) => (
          <div key={condition.facet} className="min-w-0 rounded-md border bg-background">
            <div className="flex items-center justify-between gap-2 p-1">
              <Button
                variant="ghost"
                size="xs"
                className="h-auto min-h-7 min-w-0 justify-start text-left whitespace-normal"
                aria-expanded={editing === condition.facet}
                onClick={() => setEditing(editing === condition.facet ? null : condition.facet)}
              >
                <ChevronDown className={editing === condition.facet ? "" : "-rotate-90"} />
                <span>
                  <strong>{condition.facet}</strong>{" "}
                  <span className="font-normal text-muted-foreground">
                    {condition.operator} {condition.values.join(" or ")}
                  </span>
                </span>
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${condition.facet} filter`}
                onClick={() => remove(condition.facet)}
              >
                <X />
              </Button>
            </div>
            {editing === condition.facet && (
              <PanelValues
                condition={condition}
                update={(next) => {
                  if (!next.values.length) setOperator(next.operator);
                  state.update(next);
                }}
              />
            )}
          </div>
        ))}
        {pending ? (
          <div className="rounded-md border border-dashed bg-background">
            <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs">
              <strong>{pending.facet}</strong>
              <Button size="xs" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
            <PanelValues
              condition={pending}
              update={(next) => {
                setOperator(next.operator);
                if (next.values.length) state.update(next);
              }}
            />
          </div>
        ) : (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="outline" className="justify-self-start" disabled={!available.length}>
                <Plus /> Add condition
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto"
            >
              <DropdownMenuLabel>Choose facet</DropdownMenuLabel>
              {available.map((facet) => (
                <DropdownMenuItem
                  key={facet}
                  onSelect={() => {
                    setOperator("is");
                    setEditing(facet);
                  }}
                >
                  {facet}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </section>
  );
}

function ExpandablePanel({ listTop }: VariantProps) {
  const state = useViews();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<{ viewId: string; facet: Facet } | null>(null);
  const editing = editor?.viewId === state.view.id ? editor.facet : null;
  const setEditing = (facet: Facet | null) => setEditor(facet ? { viewId: state.view.id, facet } : null);

  function toggle() {
    setOpen(!open);
    setEditing(null);
  }

  return (
    <>
      <div className="flex items-center gap-1">
        <ViewPicker state={state} />
        <Button
          size="sm"
          variant={open ? "secondary" : "ghost"}
          className="gap-1.5 px-2 max-compact:h-7 max-compact:px-1.5 max-phone:hidden"
          aria-label={`Filters, ${state.conditions.length} active`}
          aria-expanded={open}
          aria-controls={open ? "codex-filter-panel" : undefined}
          onClick={toggle}
        >
          <ListFilter className="size-3.5" />
          <span className="max-compact:hidden">Filters</span>
          <span className="rounded bg-muted px-1 text-xs text-muted-foreground tabular-nums">
            {state.conditions.length}
          </span>
        </Button>
        <Grouping />
      </div>
      {listTop &&
        createPortal(
          <>
            <div
              className={
                open || (!state.conditions.length && !state.modified)
                  ? "mb-3 flex flex-wrap items-center gap-2 min-phone:hidden"
                  : "mb-3 flex flex-wrap items-center gap-2"
              }
            >
              <Button
                size="xs"
                variant={open ? "secondary" : "outline"}
                className="min-phone:hidden"
                aria-label={`Filters, ${state.conditions.length} active`}
                aria-expanded={open}
                aria-controls={open ? "codex-filter-panel" : undefined}
                onClick={toggle}
              >
                <ListFilter /> Filters <span className="tabular-nums">{state.conditions.length}</span>
              </Button>
              {!open && state.conditions.length > 0 && (
                <div className="flex min-w-0 flex-wrap gap-1.5" aria-label="Active filters">
                  {state.conditions.map((condition) => (
                    <Chip key={condition.facet} condition={condition} remove={() => state.remove(condition.facet)}>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="min-w-0 shrink rounded-r-none font-normal"
                        aria-label={`Edit ${summary(condition)}`}
                        onClick={() => {
                          setOpen(true);
                          setEditing(condition.facet);
                        }}
                      >
                        <span className="truncate">
                          <strong>{condition.facet}</strong> {condition.operator} {condition.values.join(" or ")}
                        </span>
                      </Button>
                    </Chip>
                  ))}
                </div>
              )}
              {!open && state.modified && <ModifiedActions state={state} />}
            </div>
            {open && <FilterPanel key={state.view.id} state={state} editing={editing} setEditing={setEditing} />}
            <EmptyResults state={state} />
          </>,
          listTop,
        )}
      <ViewFeedback state={state} />
    </>
  );
}

export const variants: Variant[] = [
  { key: "C", name: "Chip row", model: "GPT-6.2 Sol", Component: ChipRow },
  { key: "D", name: "Inline filter panel", model: "GPT-6.2 Sol", Component: ExpandablePanel },
];
