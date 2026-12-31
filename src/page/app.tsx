import "retouche-dev/instrument";
import { CollisionPriority, CollisionType } from "@dnd-kit/abstract";
import {
  Accessibility,
  type defaultPreset,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Draggable,
  type DragDropManager,
} from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { ChevronsDownUp, ChevronsUpDown } from "lucide";
import {
  Check,
  CircleArrowUp,
  Contrast,
  ExternalLink,
  Eye,
  GitBranch,
  GripVertical,
  Inbox,
  Layers,
  Link2,
  LoaderCircle,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
  Tag,
  TriangleAlert,
  X,
  Zap,
} from "lucide-react";
import { MorphIcon } from "morphicons/react";
import {
  createContext,
  Fragment,
  lazy,
  memo,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type Ref,
  type RefObject,
  type SetStateAction,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import appIcon from "../../assets/icon.svg" with { type: "text" };
import type { UpdateState } from "../shared/desktop.ts";
import { hits } from "../shared/find.ts";
import type { LocalConfig, LocalState, ModelPick, Offered } from "../shared/model.ts";
import { isRun, type RunItem } from "../shared/runs.ts";
import type { CliStatus, Delivery } from "../shared/send.ts";
import { CATCH_UP, isIn } from "../shared/status.ts";
import {
  allThreads,
  flat as flatThreads,
  parseLabels,
  parseLinear,
  type Group,
  type LinearKeyState,
  type OpenComments,
  type PrNode,
  type ThreadNode,
  type Tree,
} from "../shared/tree.ts";
import { BUILT_IN_VIEWS, FACETS, GROUP_FACETS, type GroupFacet, type SavedView, type View } from "../shared/views.ts";
import { ALL, activeView, migrateDisplay, migrateView, resolveView, SECTIONS_KEY, VIEW_KEY } from "./active-view.ts";
import { effectivePick, foldValue, switchBody } from "./catch-up-fold.ts";
import { CatchUpTitle } from "./catch-up-line.tsx";
import { issueMenu, PointerMenus, prMenu, stackMenu } from "./chip-menu.tsx";
import { useNow } from "./clock.ts";
import { CopyPrompt } from "./copy-prompt.tsx";
import { CrashBoundary, watchErrors } from "./crash.tsx";
import { useDesktopSync } from "./desktop-sync.ts";
import { ChipRow, FilterMenu, type FilterModel } from "./filter-menu.tsx";
import { linearParams, setCondition } from "./filter.ts";
import { FindDialog, FIND_KEY, SAVE_AS_KEY, SAVE_KEY } from "./find.tsx";
import { FoldMarks } from "./fold-marks.tsx";
import {
  ago,
  agoAt,
  branchCaption,
  chainPrs,
  chainRows,
  folded,
  foldIds,
  initials,
  ink,
  isMergedRow,
  isMergedStop,
  labelPill,
  linearHref,
  numberRows,
  prTone,
  railLines,
  type RailItem,
  type RailLines,
  railRows,
  railView,
  sharedKey,
  shortDate,
  stackRuns,
  stopLabel,
  stripKey,
} from "./format.ts";
import { groupProject } from "./graph-scope.ts";
import { GroupingSection } from "./grouping.tsx";
import { HeadNote, RowAge, closedText } from "./hover-facts.tsx";
import { IconState } from "./icon-state.tsx";
import { RestartToast } from "./install-offer.tsx";
import { Hint, useKeyHints } from "./key-hints.tsx";
import { KeyListDialog, PAGE_KEYS } from "./key-list.tsx";
import { keyPlace, pageKey, type KeyContext, type KeyPlace } from "./keys.ts";
import { SetupDialog } from "./local-setup-dialog.tsx";
import { looksDone, parseSkip, pruneSkip, SKIP_KEY, type Skip } from "./looks-done.ts";
import { LooksDoneButton, LooksDoneDialog, UndoToast } from "./looks-done.tsx";
import { MapGroup, RailLine, railGroups, railRuns } from "./map-group.tsx";
import {
  countHeader,
  favicon,
  needsYou,
  needsYouThreads,
  needsYouTip,
  nextTarget,
  openNextQueue,
  remember,
  tabTitle,
  waits,
} from "./needs-you.ts";
import { CONTROLS, useOpenerFocus } from "./opener-focus.ts";
import {
  PROJECTS,
  isLinear,
  parseOrders,
  prune,
  baseList,
  dropIndex,
  groupsKey,
  pinIdOf,
  pinnedList,
  reorder,
  runUnitId,
  threadUnitId,
  threadsKey,
  type Freeze,
} from "./order.ts";
import { PinnedMark, Pins } from "./pin-button.tsx";
import { MAC, WIN } from "./platform.ts";
import { PrGraphDialog } from "./pr-graph.tsx";
import {
  flag,
  FIND_ENTER_SHOWS_KEY,
  forget,
  idSet,
  KEY_HINTS_KEY,
  load,
  oneOf,
  ruleList,
  rulesParam,
  save,
  usePref,
  type Codec,
  type Rule,
} from "./prefs.ts";
import { PhaseContext, Presence, QuietContext, useMotion, usePhase, usePresence } from "./presence.tsx";
import { ProjectIcon, ProjectIcons, projectHex } from "./project-icon.tsx";
import { PrototypeSwitcher } from "./prototype/switcher.tsx";
import { ProviderIcon } from "./provider-icon.tsx";
import { useQuietTip } from "./quiet-tip.ts";
import { Reveal, revealRow } from "./reveal.tsx";
import { graphStop, openMenu, pinStop, rowContextMenu, rowPin, rowStop } from "./row-menu.ts";
import {
  Chevron,
  END_SLOT,
  MenuItem,
  OPEN_LINK,
  OpenGraph,
  PointerMenu,
  ROW_BUTTON,
  RowMenu,
  SendTo,
  Settles,
  StartItem,
  ThreadMenu,
} from "./row-menu.tsx";
import { RunRow } from "./run-row.tsx";
import { addView, removeView, renameView, restoreView, saveView, shownView } from "./saved-views.ts";
import { useScrollHold } from "./scroll-hold.ts";
import { CliGate, LastMessage, SendDialog, useLastMessage } from "./send-dialog.tsx";
import { fetchViews, postSettle, postViews } from "./send.ts";
import { Fold, HINT, Row, SettingsGroup, type Tone } from "./settings-ui.tsx";
import { LEGEND, LegendIcon, STATUS, StatusIcon, statusTip } from "./status-icon.tsx";
import { foldClicks, foldTarget, hoverTarget, nextStop, refocusIndex, stopsIn } from "./stops.ts";
import { Swap, useChanges } from "./swap.tsx";
import { treeStore, useTree, flatFacts, indexIn, listOf, sameProps, type Cfg } from "./tree-store.ts";
import { TriageButton, TriageCard } from "./triage.tsx";
import { FILTER_ITEM, NameDialog, ViewBar, ViewToast } from "./view-bar.tsx";
import {
  activity,
  closedCounts,
  ageTip,
  blockTime,
  FLAT,
  flatFoldIds,
  flatItemOf,
  flatten,
  folds,
  groupTime,
  headerTip,
  isContext,
  lastRunOf,
  pathFolds,
  sectionHolding,
  subgroupOf,
  subHolding,
  unAt,
  clearNames,
  nameRows,
  vtName,
  vtSkip,
  type OrderDiff,
  type FlatItem,
  type GroupBy,
  type Layout,
  type SectionPath,
  type SortBy,
  type Sub,
  type SubgroupBy,
} from "./view.ts";
import { useWindow } from "./window-list.ts";
import { WorkflowSettings } from "./workflow-settings.tsx";
import { stackPoint } from "./workflow-start.ts";
import { WorkflowStarter, StartDialog, StartedToast, useFit, type StartRequest } from "./workflow-start.tsx";

/** The tab icon; its href follows the needs-you count. */
const iconLink = document.head.appendChild(
  Object.assign(document.createElement("link"), { rel: "icon", type: "image/svg+xml", href: "data:," }),
);

/** The Windows command runs in PowerShell, where `~` expands. */
const TOKEN_CMD = `~/.t3/bin/${WIN ? "t3.cmd" : "t3"} auth session issue --scope orchestration:read --scope orchestration:operate --scope filesystem:read --label thread-tree --ttl 52w --token-only | ${WIN ? "clip" : "pbcopy"}`;
const CLOSED_KEY = "thread-tree:closed";
const PINS_KEY = "thread-tree:pins";
const SETTLED_KEY = "thread-tree:settled";
const RULES_KEY = "thread-tree:rules";
const PROJECT_NAMES_KEY = "thread-tree:project-names";
const PROJECT_EDGES_KEY = "thread-tree:project-edges";
const STATUS_TEXT_KEY = "thread-tree:status-text";
const THEME_KEY = "thread-tree:theme";
const CLI_KEY = "thread-tree:cli";
const ORDER_KEY = "thread-tree:order";
const LINEAR_KEY = "thread-tree:linear";
const LABELS_KEY = "thread-tree:labels";
const SORT_KEY = "thread-tree:sort";
const GROUP_BY_KEY = "thread-tree:group-by";
const SUBGROUP_BY_KEY = "thread-tree:subgroup-by";
const ORDER_LINEAR_KEY = "thread-tree:order-linear";
const THEMES = ["system", "light", "dark"] as const;
type Theme = (typeof THEMES)[number];

/** Sends the token to the server, which saves it and reconnects to T3. */
function TokenForm() {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const submit = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      const res = await fetch("/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: value }),
      });
      /** Any answer but 400 means the server saved the token. */
      if (res.status !== 400) setValue("");
      if (!res.ok) throw new Error((await res.text()) || `Save failed (${res.status})`);
      setMessage({ text: "Connected to T3.", error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), error: true });
    }
    setSaving(false);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <ButtonGroup className="mt-1.5 w-full">
        <Input
          type="password"
          aria-label="T3 token"
          placeholder="Paste a token"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" disabled={!value || saving}>
          Save
        </Button>
      </ButtonGroup>
      <p aria-live="polite" className={cn("mt-2 text-xs", message?.error && "text-destructive")}>
        {saving ? (
          <span className="inline-flex items-center gap-1.5">
            <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" /> Saving and connecting to T3…
          </span>
        ) : (
          message?.text
        )}
      </p>
      <ProgressReveal show={saving} value={null} label="Connection progress" className="pt-1.5" />
    </form>
  );
}

type LinearProps = { linear: Tree["linear"]; setLinear: (workspace: string, teams: string) => void };

/** Mounts with the panel, so the fields start from the current setting each time it opens. */
function LinearForm({ linear, setLinear }: LinearProps) {
  const [workspace, setWorkspace] = useState(linear?.workspace ?? "");
  const [teams, setTeams] = useState(linear?.teams.join(", ") ?? "");
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setLinear(workspace, teams);
        setSaved(true);
      }}
    >
      <p className={HINT}>Issue keys in thread titles, like ENG-123, link to their Linear issue.</p>
      <div className="grid gap-1.5">
        <Label htmlFor="linear-workspace">Workspace</Label>
        <Input
          id="linear-workspace"
          placeholder="acme"
          value={workspace}
          onChange={(e) => setWorkspace(e.target.value)}
        />
        <p className={HINT}>
          The name after <code>linear.app/</code> in any Linear URL. You can paste the URL. Empty turns the links off.
        </p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="linear-teams">Team keys (optional)</Label>
        <Input id="linear-teams" placeholder="ENG, OPS" value={teams} onChange={(e) => setTeams(e.target.value)} />
        <p className={HINT}>
          The prefix of an issue key: ENG in ENG-123. Separate keys with commas. Empty: every issue key links.
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        {saved && <span className={HINT}>Saved.</span>}
        <Button type="submit" size="sm">
          Save
        </Button>
      </div>
    </form>
  );
}

/** Sends the Linear API key to the server. The page never reads the key back. */
function LinearKeyForm() {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const submit = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      const res = await fetch("/linear-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: value }),
      });
      /** Clears the field only when the server saved the key. */
      if (res.ok) setValue("");
      if (!res.ok) throw new Error((await res.text()) || `Save failed (${res.status})`);
      setMessage({ text: "Saved.", error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), error: true });
    }
    setSaving(false);
  };
  return (
    <form
      className="grid gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Label htmlFor="linear-api-key">API key</Label>
      <ButtonGroup className="w-full">
        <Input
          id="linear-api-key"
          type="password"
          placeholder="Paste a key"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" disabled={!value || saving}>
          Save
        </Button>
      </ButtonGroup>
      <p className={HINT}>
        Make a personal API key at <code>linear.app/settings/account/security</code>. The app uses it to read the
        project and milestone of each issue. Paste a new one at any time to replace it.
      </p>
      <p aria-live="polite" className={cn(HINT, message?.error && "text-destructive")}>
        {message?.text}
      </p>
    </form>
  );
}

const LOCAL_BASE_URL = "http://localhost:11434/v1";

const LOCAL_FOLD: Record<LocalState, [string, Tone]> = {
  ok: ["Ready", "ok"],
  down: ["Not reachable", "warn"],
  missing: ["Model not found", "warn"],
  unset: ["Not set", "warn"],
};

type LocalInfo = { config: LocalConfig | null; state: LocalState };

/** Mounts after the first load, so the fields start from the saved config and the message survives a Save. */
function LocalModelForm({
  config,
  t3cli,
  onSaved,
}: {
  config: LocalConfig | null;
  t3cli: CliStatus | null;
  onSaved: (l: LocalInfo) => void;
}) {
  const [setupOpen, setSetupOpen] = useState(false);
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? LOCAL_BASE_URL);
  const [model, setModel] = useState(config?.model ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const submit = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      const res = await fetch("/local-model", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, model }),
      });
      if (!res.ok) throw new Error((await res.text()) || `Save failed (${res.status})`);
      onSaved((await res.json()) as LocalInfo);
      setMessage({ text: "Saved.", error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), error: true });
    }
    setSaving(false);
  };
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className={HINT}>
        Runs the Catch-up on a model on this machine. An agent thread can install and set it up for you.
      </p>
      <div>
        <CliGate t3cli={t3cli}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={t3cli?.available === false}
            onClick={() => setSetupOpen(true)}
          >
            Set up with an agent
          </Button>
        </CliGate>
        <SetupDialog open={setupOpen} onOpenChange={setSetupOpen} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="local-base-url">Base URL</Label>
        <Input
          id="local-base-url"
          placeholder={LOCAL_BASE_URL}
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="local-model-name">Model</Label>
        <Input
          id="local-model-name"
          placeholder={WIN ? "qwen3.5:4b-q4_K_M" : "qwen3.5:4b-nvfp4"}
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <span aria-live="polite" className={cn(HINT, message?.error && "text-destructive")}>
          {message?.text}
        </span>
        <Button type="submit" size="sm" disabled={!baseUrl || !model || saving}>
          Save
        </Button>
      </div>
    </form>
  );
}

type LabelsProps = { labels: string[]; setLabels: (s: string) => void };

/** Mounts with the panel, so the field starts from the current setting each time it opens. */
function LabelsForm({ labels, setLabels }: LabelsProps) {
  const [value, setValue] = useState(labels.join(", "));
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setLabels(value);
        setSaved(true);
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="watched-labels">Label names</Label>
        <Input
          id="watched-labels"
          placeholder="ready-for-review"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className={HINT}>
          Separate names with commas. A row shows a pill when one of its PRs has one of these labels. Empty: no pills.
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        {saved && <span className={HINT}>Saved.</span>}
        <Button type="submit" size="sm">
          Save
        </Button>
      </div>
    </form>
  );
}

/** Light, system, dark: icons only, so the three parts are the same width. */
const THEME_ICONS: [Theme, string, typeof Sun][] = [
  ["light", "Light", Sun],
  ["system", "System", Contrast],
  ["dark", "Dark", Moon],
];
const ThemeToggle = ({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) => (
  <ToggleGroup
    type="single"
    size="sm"
    variant="outline"
    aria-label="Theme"
    value={theme}
    onValueChange={(v) => v && setTheme(v as Theme)}
  >
    {THEME_ICONS.map(([t, name, Icon]) => (
      <ToggleGroupItem key={t} value={t} aria-label={name} className={cn(FILTER_ITEM, "w-9 px-0")}>
        {/** The tooltip sits inside: as the trigger it would replace the item's `data-state="on"`. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex size-full items-center justify-center">
              <Icon />
            </span>
          </TooltipTrigger>
          <TooltipContent>{name}</TooltipContent>
        </Tooltip>
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
);

const SORTS: [SortBy, string][] = [
  ["manual", "Manual"],
  ["updated", "Last updated"],
];

/** The saved Group by choice: None, a tree (T3 project, Linear project) or the flat sections of a facet. */
type GroupChoice = "none" | "t3" | "linear" | GroupFacet;

/** One label and one small select of the Display popover. */
function DisplayRow({
  label,
  value,
  set,
  items,
  disabled,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  items: [id: string, name: string, disabled?: boolean][];
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={set} disabled={disabled}>
        <SelectTrigger size="sm" className="w-40" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="end">
          {items.map(([id, name, off]) => (
            <SelectItem key={id} value={id} disabled={off}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * The Display popover: Group by, Subgroup by and Ordering. `children` and the button form the control group that the
 * popover anchors to, so it opens under the group while the button is hidden below 560 px. A dot shows when a choice is
 * not the default. "Linear project" stays disabled until the server holds a working Linear key. "Watched label" shows
 * only while Watched labels are set. Subgroup by is disabled with Group by None and never offers the Group by facet.
 */
function DisplayPopover({
  open,
  onOpenChange,
  children,
  group,
  setGroup,
  subgroup,
  setSubgroup,
  sortBy,
  setSortBy,
  reset,
  linearKey,
  hasLabels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  group: GroupChoice;
  setGroup: (g: GroupChoice) => void;
  subgroup: SubgroupBy;
  setSubgroup: (g: SubgroupBy) => void;
  sortBy: SortBy;
  setSortBy: (s: SortBy) => void;
  reset: () => void;
  linearKey: LinearKeyState | undefined;
  hasLabels: boolean;
}) {
  const changed = group !== "none" || subgroup !== "off" || sortBy !== "manual";
  const { tip, onCloseAutoFocus } = useQuietTip();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div className="flex items-center gap-1">
          {children}
          <Tooltip {...tip}>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Display"
                  aria-keyshortcuts="Shift+D"
                  className="relative max-tight:hidden pointer-coarse:min-h-11"
                >
                  <SlidersHorizontal />
                  {changed && (
                    <>
                      <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                      <span className="sr-only">Changed</span>
                    </>
                  )}
                  <Hint surface="header" className="-top-2 -right-2">
                    D
                  </Hint>
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>Display (D)</TooltipContent>
          </Tooltip>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="grid w-80 gap-2.5 p-0 pt-3" onCloseAutoFocus={onCloseAutoFocus}>
        <div className="grid gap-2.5 px-3">
          <DisplayRow
            label="Group by"
            value={group}
            set={(v) => setGroup(v as GroupChoice)}
            items={[
              ["none", "None"],
              ["t3", "T3 project"],
              ["linear", "Linear project", linearKey !== "ok"],
              ...GROUP_FACETS.filter((f) => f !== "label" || hasLabels || group === "label").map(
                (f): [string, string] => [f, FACETS[f].label],
              ),
            ]}
          />
          <DisplayRow
            label="Subgroup by"
            value={subgroup}
            set={(v) => setSubgroup(v as SubgroupBy)}
            disabled={group === "none"}
            items={[
              ["off", "Off"],
              ...GROUP_FACETS.filter((f) => f !== group && (f !== "label" || hasLabels || subgroup === "label")).map(
                (f): [string, string] => [f, FACETS[f].label],
              ),
            ]}
          />
          <DisplayRow label="Ordering" value={sortBy} set={(v) => setSortBy(v as SortBy)} items={SORTS} />
        </div>
        <div className="flex justify-end border-t px-3 py-2">
          <Button size="xs" variant="ghost" disabled={!changed} onClick={reset}>
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Follows the update state of the main process. Undefined in the browser. */
function useUpdate(): UpdateState | undefined {
  const [state, setState] = useState<UpdateState>();
  useEffect(() => {
    const bridge = window.desktopBridge;
    if (!bridge) return;
    const off = bridge.onUpdateState(setState);
    void bridge.updateState().then((s) => setState((current) => current ?? s));
    return off;
  }, []);
  return state;
}

/** Circumference of the r=6 ring. */
const RING = 2 * Math.PI * 6;

/** An update shows as a dot, and a running install as a progress ring in place of the cog. */
function SettingsButton({
  buttonRef,
  update,
  open,
  toggle,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  update: UpdateState | undefined;
  open: boolean;
  toggle: () => void;
}) {
  const install = update?.install ?? null;
  const running = install !== null && install.stage !== "failed";
  const spinning = install?.stage === "unpacking" || (install?.stage === "downloading" && install.progress === null);
  const filled = install?.stage === "downloading" && install.progress !== null ? install.progress : spinning ? 0.25 : 1;
  const note =
    install?.stage === "downloading"
      ? `downloading update${install.progress === null ? "" : ` ${Math.round(install.progress * 100)}%`}`
      : install?.stage === "unpacking"
        ? "unpacking update"
        : install?.stage === "restarting"
          ? "restarting"
          : install?.stage === "failed"
            ? "update failed"
            : update?.release
              ? "update available"
              : null;
  const dot = install?.stage === "failed" ? "bg-destructive" : !install && update?.release ? "bg-primary" : null;
  return (
    <Button
      ref={buttonRef}
      variant={open ? "secondary" : "ghost"}
      size="icon-sm"
      aria-expanded={open}
      aria-label={note ? `Settings, ${note}` : "Settings"}
      aria-keyshortcuts=","
      title="Settings (,)"
      onClick={toggle}
    >
      <Hint surface="header" className="-top-2 -right-2">
        ,
      </Hint>
      {running ? (
        <svg
          viewBox="0 0 16 16"
          className={cn("size-4 -rotate-90", spinning && "animate-spin motion-reduce:animate-none")}
          aria-hidden
        >
          <circle cx="8" cy="8" r="6" fill="none" strokeWidth="2" className="stroke-muted-foreground/25" />
          <circle
            cx="8"
            cy="8"
            r="6"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - filled)}
            className="stroke-primary transition-[stroke-dashoffset] duration-150"
          />
        </svg>
      ) : (
        <span className="relative inline-flex">
          <Settings aria-hidden />
          {dot && (
            <span className={cn("absolute -top-0.5 -right-0.5 size-1.5 rounded-full ring-2 ring-background", dot)} />
          )}
        </span>
      )}
    </Button>
  );
}

/** A bar that collapses away when `show` is false. A `value` of null is indeterminate. */
function ProgressReveal({
  show,
  value,
  label,
  className,
}: {
  show: boolean;
  value: number | null;
  label: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden={!show}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-250 ease-in-out motion-reduce:transition-none",
        show ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>
          <Progress value={value} aria-label={label} />
        </div>
      </div>
    </div>
  );
}

/** The version row, with the update state as its hint, and a bar while an install runs. */
function UpdateRow({ update }: { update: UpdateState }) {
  const { release, install, checking, checkedAt, checkFailed } = update;
  const bridge = window.desktopBridge;
  const recheck = (label: string, variant: "ghost" | "outline") => (
    <Button variant={variant} size="sm" disabled={checking} onClick={() => bridge?.checkUpdates(true)}>
      {label}
    </Button>
  );
  const releasePage = (
    <Button variant="outline" size="sm" onClick={() => bridge?.openRelease()}>
      <ExternalLink /> Open release page
    </Button>
  );
  const next = release?.version;
  let line: ReactNode;
  let action: ReactNode = null;
  let bar: number | null | undefined;
  if (install?.stage === "downloading") {
    const percent = install.progress === null ? null : Math.round(install.progress * 100);
    line = percent === null ? `Downloading ${next}…` : `Downloading ${next}… ${percent}%`;
    bar = percent;
  } else if (install?.stage === "unpacking") {
    line = `Unpacking ${next}… Keep the app open.`;
    bar = null;
  } else if (install?.stage === "restarting") {
    line = `Restarting into ${next}…`;
    bar = 100;
  } else if (install?.stage === "failed") {
    line = <span className="text-destructive">Cannot install the update: {install.error}</span>;
    action = (
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" onClick={() => bridge?.installUpdate()}>
          Try again
        </Button>
        {releasePage}
      </div>
    );
  } else if (release) {
    line = `Version ${next} is available`;
    action = release.canInstall ? (
      <Button size="sm" onClick={() => bridge?.installUpdate()}>
        <CircleArrowUp /> Update and restart
      </Button>
    ) : (
      releasePage
    );
  } else if (checking || (checkedAt === null && !checkFailed)) {
    line = (
      <span className="inline-flex items-center gap-1.5">
        <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" /> Checking for updates…
      </span>
    );
    action = recheck("Check again", "ghost");
  } else if (checkFailed) {
    line = <span className="text-destructive">Cannot check for updates.</span>;
    action = recheck("Try again", "outline");
  } else {
    line = `Up to date · checked ${hhmm(checkedAt!)}`;
    action = recheck("Check again", "ghost");
  }
  const showProgress = bar !== undefined;
  return (
    <div>
      <Row
        label={
          <>
            Version <span className="font-mono text-xs">{update.version}</span>
          </>
        }
        hint={<span aria-live="polite">{line}</span>}
      >
        {action}
      </Row>
      <ProgressReveal
        show={showProgress}
        value={bar === undefined ? 100 : bar}
        label="Update progress"
        className="px-3 pb-3"
      />
    </div>
  );
}

const tokenSummary = (conn: Tree["conn"] | undefined) =>
  conn === "no-token" ? "Not set" : conn === "unauthorized" ? "Rejected" : "Connected";
const linearSummary = (l: Tree["linear"]) =>
  l ? [l.workspace, l.teams.join(", ")].filter(Boolean).join(" · ") : "Not set";
const linearFoldValue = (l: Tree["linear"], key: Tree["linearKey"] | undefined) =>
  [l && linearSummary(l), key === "rejected" ? "Key rejected" : key === "ok" ? "Key set" : "Key not set"]
    .filter(Boolean)
    .join(" · ");

/** The Catch-up switch and the Model pick that it runs on. */
function CatchUpFold(p: {
  clis: Offered | null;
  pick: ModelPick | undefined;
  on: boolean | undefined;
  setPick: (c: ModelPick) => void;
  setOn: (on: boolean) => void;
  openLocal: () => void;
}) {
  const { text, tone } = foldValue(p.clis, p.pick, p.on);
  return (
    <Fold
      label="Catch-up"
      value={text}
      tone={tone}
      action={
        p.clis && p.clis.length > 0 ? (
          <Switch aria-label="Catch-up" checked={p.on === true} onCheckedChange={p.setOn} />
        ) : undefined
      }
    >
      {p.clis?.length === 0 && (
        <div className="grid justify-items-start gap-1">
          <p className={cn(HINT, "m-0")}>
            No logged-in claude or codex CLI and no Local model. The Catch-up has no model to run.
          </p>
          <Button variant="link" size="xs" className="px-0" onClick={p.openLocal}>
            Set up a Local model
          </Button>
        </div>
      )}
      {p.clis && p.clis.length > 0 && (
        <div className="grid gap-3">
          <RadioGroup
            aria-label="Model"
            value={p.pick ?? ""}
            onValueChange={(v) => p.setPick(v as ModelPick)}
            disabled={p.on !== true}
            className="gap-2"
          >
            {p.clis.map((c) => (
              <div key={c.id} className="flex items-center gap-2">
                <RadioGroupItem id={`catch-up-${c.id}`} value={c.id} />
                <Label htmlFor={`catch-up-${c.id}`} variant="choice">
                  <ProviderIcon cli={c.id} className="size-3.5" />
                  {c.label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}
    </Fold>
  );
}

type PanelProps = LinearProps &
  LabelsProps & {
    close: () => void;
    buttonRef: RefObject<HTMLButtonElement | null>;
    settled: boolean;
    setSettled: (v: boolean) => void;
    rules: Rule[];
    setRules: Dispatch<SetStateAction<Rule[]>>;
    statusText: boolean;
    setStatusText: (v: boolean) => void;
    keyHints: boolean;
    setKeyHints: (v: boolean) => void;
    findEnterShows: boolean;
    setFindEnterShows: (v: boolean) => void;
    projectNames: boolean;
    setProjectNames: (v: boolean) => void;
    projectEdges: boolean;
    setProjectEdges: (v: boolean) => void;
    canReset: boolean;
    resetOrder: () => void;
    theme: Theme;
    setTheme: (t: Theme) => void;
    update: UpdateState | undefined;
    conn: Tree["conn"] | undefined;
    linearKey: Tree["linearKey"] | undefined;
    workflowScan: Tree["workflowScan"] | undefined;
    workflows: Tree["workflows"] | undefined;
    workflowsEnabled: Tree["workflowsEnabled"] | undefined;
    workflowsInstall: Tree["workflowsInstall"] | undefined;
    /** Opens the T3 token fold. */
    tokenOpen: boolean;
    /** Opens the Linear links fold. */
    linearOpen: boolean;
    /** Reloads the offered Model picks. */
    reloadModels: () => void;
    clis: Offered | null;
    t3cli: CliStatus | null;
    pick: ModelPick | undefined;
    catchUpOn: boolean | undefined;
    setPick: (c: ModelPick) => void;
    setCatchUp: (on: boolean) => void;
    /** Opens the key list. */
    openKeys: () => void;
  };

/** View options and settings, beside the list so a change shows at once. */
function SettingsPanel(p: PanelProps) {
  const { close, buttonRef } = p;
  const panelRef = useRef<HTMLElement>(null);
  useScrollHold(panelRef);
  useEffect(() => {
    /** Skips the Escape that cancels a keyboard drag. */
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    const onClick = (e: MouseEvent) => {
      const target = e.target;
      /** The key list opens from the panel, over it. */
      if (target instanceof Element && target.closest("[data-key-list]")) return;
      if (target instanceof Node && !panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        close();
      }
    };
    addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    return () => {
      removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick, true);
    };
  }, [close, buttonRef]);
  useEffect(() => window.desktopBridge?.checkUpdates(false), []);
  useEffect(() => panelRef.current?.querySelector<HTMLElement>(CONTROLS)?.focus(), []);
  const [local, setLocal] = useState<LocalInfo | null>(null);
  const [localOpen, setLocalOpen] = useState(false);
  useEffect(() => {
    fetch("/local-model")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<LocalInfo>;
      })
      .then(setLocal, () => setLocal({ config: null, state: "unset" }));
  }, []);
  const [localText, localTone]: [ReactNode, Tone] = local ? LOCAL_FOLD[local.state] : ["Checking…", "none"];
  const token = tokenSummary(p.conn);
  return (
    <aside
      ref={panelRef}
      aria-label="Settings"
      data-overlay=""
      data-settings=""
      className="scroll-hold fixed top-0 right-0 z-40 flex h-full w-[380px] max-w-full [scrollbar-gutter:stable] flex-col overflow-y-auto border-l bg-card shadow-xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-card px-4 py-3">
        <h2 className="m-0 text-[15px] font-semibold">Settings</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
          <X />
        </Button>
      </div>
      <div className="grid content-start gap-4 p-4">
        {p.update && (
          <SettingsGroup title="Updates" accent={p.update.release !== null && p.update.install === null}>
            <UpdateRow update={p.update} />
          </SettingsGroup>
        )}
        <SettingsGroup title="View">
          <Row label="Show settled threads" htmlFor="settled">
            <Switch id="settled" checked={p.settled} onCheckedChange={p.setSettled} />
          </Row>
          <Row label="Show status text in rows" htmlFor="status-text">
            <Switch id="status-text" checked={p.statusText} onCheckedChange={p.setStatusText} />
          </Row>
          <Row label="Show key hints" htmlFor="key-hints">
            <Switch id="key-hints" checked={p.keyHints} onCheckedChange={p.setKeyHints} />
          </Row>
          <Row
            label={
              <span>
                Enter in Find (<Kbd>{FIND_KEY}</Kbd>) shows the thread in the tree
              </span>
            }
            htmlFor="find-enter-shows"
          >
            <Switch id="find-enter-shows" checked={p.findEnterShows} onCheckedChange={p.setFindEnterShows} />
          </Row>
          <Row label="Show project names in rows" htmlFor="project-names">
            <Switch id="project-names" checked={p.projectNames} onCheckedChange={p.setProjectNames} />
          </Row>
          <Row label="Show project color on rows" htmlFor="project-edges">
            <Switch id="project-edges" checked={p.projectEdges} onCheckedChange={p.setProjectEdges} />
          </Row>
          <Row label="Drag-and-drop order">
            <Button variant="outline" size="sm" disabled={!p.canReset} onClick={p.resetOrder}>
              Reset
            </Button>
          </Row>
          <Row label="Theme">
            <ThemeToggle theme={p.theme} setTheme={p.setTheme} />
          </Row>
        </SettingsGroup>
        <GroupingSection rules={p.rules} setRules={p.setRules} />
        <SettingsGroup title="Setup">
          <Fold label="T3 token" value={token} tone={token === "Connected" ? "ok" : "warn"} defaultOpen={p.tokenOpen}>
            <div className="grid gap-2">
              <p className={cn(HINT, "m-0")}>
                The app reads your threads from T3 with this token. Run this command in a terminal. It issues a token
                and copies it to the clipboard. Then paste it below. Paste a new one at any time to replace it.
              </p>
              <div className="flex items-start gap-1">
                <code className="flex-1 rounded-[6px] bg-muted p-2 text-xs break-all select-all">{TOKEN_CMD}</code>
                <CopyPrompt prompt={TOKEN_CMD} label="Copy command" />
              </div>
              <TokenForm />
              {p.workflowScan && (
                <p className={cn(HINT, "m-0")}>
                  Row menus show no workflows: the app cannot read the workflow files ({p.workflowScan}).
                  {SCOPE_ERROR.test(p.workflowScan) && " Give the token the filesystem:read scope."}
                </p>
              )}
            </div>
          </Fold>
          <Fold
            label="Linear links"
            value={linearFoldValue(p.linear, p.linearKey)}
            tone={p.linearKey === "ok" ? "ok" : "warn"}
            defaultOpen={p.linearOpen}
          >
            <div className="grid gap-3">
              <LinearForm linear={p.linear} setLinear={p.setLinear} />
              <LinearKeyForm />
            </div>
          </Fold>
          <CatchUpFold
            clis={p.clis}
            pick={p.pick}
            on={p.catchUpOn}
            setPick={p.setPick}
            setOn={p.setCatchUp}
            openLocal={() => setLocalOpen(true)}
          />
          <Fold label="Local model" value={localText} tone={localTone} open={localOpen} onOpenChange={setLocalOpen}>
            {local && (
              <LocalModelForm
                config={local.config}
                t3cli={p.t3cli}
                onSaved={(l) => {
                  setLocal(l);
                  p.reloadModels();
                }}
              />
            )}
          </Fold>
          <Fold
            label="Watched labels"
            value={p.labels.length ? p.labels.join(", ") : "None"}
            tone={p.labels.length ? "ok" : "none"}
          >
            <LabelsForm labels={p.labels} setLabels={p.setLabels} />
          </Fold>
          <Fold label="Status icons" value={<span className="sr-only">Legend</span>} tone="info">
            <Legend />
          </Fold>
          <Row label="Keys">
            <Button variant="outline" size="sm" onClick={p.openKeys}>
              Show all keys <Kbd size="sm">?</Kbd>
            </Button>
          </Row>
        </SettingsGroup>
        <WorkflowSettings
          workflows={p.workflows}
          workflowsEnabled={p.workflowsEnabled}
          install={p.workflowsInstall}
          scanError={p.workflowScan}
          scopeHint={
            p.workflowScan && SCOPE_ERROR.test(p.workflowScan) ? " Give the token the filesystem:read scope." : ""
          }
          t3cli={p.t3cli}
        />
      </div>
    </aside>
  );
}

/** A failure text that names a missing scope or authorization. */
const SCOPE_ERROR = /scope|authoriz|forbidden|permission/i;

const SKIP: Codec<Skip[]> = { parse: parseSkip, format: (v) => JSON.stringify(v) };

/** Saves the settings with `PUT /model-pick`. Gives the saved Catch-up switch, or `null` when the server did not save them. */
const putPick = (body: { pick?: ModelPick; catchUp?: boolean }) =>
  fetch("/model-pick", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(
    (res) => (res.ok ? (res.json() as Promise<{ catchUp: boolean }>).then((s) => s.catchUp) : null),
    () => null,
  );

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const until = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });

const Details = createContext<{ open: Set<string>; toggle: (id: string) => void; show: (id: string) => void }>({
  open: new Set(),
  toggle: () => {},
  show: () => {},
});
/** The workspace root of the project block that holds the row. */
const RowProject = createContext<string | undefined>(undefined);
/** The ids of the nodes that the view matches. Undefined: every node matches. */
const Matched = createContext<ReadonlySet<string> | undefined>(undefined);
/** The threads of `b` that the view matches. */
const matchedThreads = (b: Group, m: ReadonlySet<string> | undefined) => allThreads(b).filter((t) => !m || m.has(t.id));
/** Whether rows show the project name next to its icon. */
const ProjectNames = createContext(true);
/** Whether flat, PR stack and Settled rows show the project-color edge. */
const ProjectEdges = createContext(true);
/** The section path that holds the row. Null outside one. */
const Section = createContext<SectionPath | null>(null);
/** The subsections of the tree by node id, empty with no Subgroup by, and the fold of one: its key and its header stop. */
const Subs = createContext({ subs: new Map<string, Sub[]>(), toggle: (_key: string, _stop: string) => {} });
/** The part that a subsection adds to the list keys and ids of the rows inside it. Empty outside one. */
const At = createContext("");
const Linear = createContext<Tree["linear"]>(null);
/** The fold state of the tree, for a Map group deep in a row. */
const Folds = createContext<Fold>({ closed: new Set(), toggle: () => {}, fold: () => {} });
/** The label names that rows show as pills, in pill order. */
const Watched = createContext<string[]>([]);
/** The rendered ids of each list, by list key. */
const Lists = createContext(new Map<string, string[]>());
/** No subsections. */
const NO_SUBS = new Map<string, Sub[]>();
/** No list, so no row is sortable. */
const NO_LISTS = new Map<string, string[]>();

/** One pill for the row's Watched labels: the first name's initials on its color, "+N" for the other names. */
function LabelPill({ t }: { t: ThreadNode }) {
  const pill = labelPill(t, useContext(Watched));
  if (!pill) return null;
  const { label, more, tip } = pill;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant={label.color ? "outline" : "secondary"}
          size="chip"
          className={cn("min-w-0 gap-0.5 rounded-full px-1 py-0", label.color && "border-transparent")}
          style={label.color ? { background: `#${label.color}`, color: ink(label.color) } : undefined}
          tabIndex={0}
          role="img"
          aria-label={tip}
        >
          <Tag className="size-3" />
          <span className="truncate">{initials(label.name)}</span>
          {more > 0 && <span className="flex-none opacity-70">{`+${more}`}</span>}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

const Mark = ({ title, children }: { title: string; children: ReactNode }) => (
  <span title={title} className="flex [&>svg]:size-3">
    {children}
  </span>
);

type RefFn = (el: Element | null) => void;
type Sort = { id: string; list: string; index: number; name: string };

/** A unit gets sort props only when its list has two or more units and it is in the list. */
const sortOf = (lists: Map<string, string[]>, list: string, id: string, name: string): Sort | undefined => {
  const part = pinnedList(list);
  const own = indexIn(lists.get(part), id) >= 0 ? part : list;
  const ids = lists.get(own);
  const index = indexIn(ids, id);
  return ids && ids.length > 1 && index >= 0 ? { id, list: own, index, name } : undefined;
};

/**
 * The index in its list of the sortable `id` of list `group` after the drag so far. The drag plugin numbers only
 * the mounted rows, so the position among them maps to the list through the neighbours.
 */
const dropAt = (id: string, group: string, manager: DragDropManager, lists: Map<string, string[]>): number => {
  const local = [...manager.registry.droppables]
    .flatMap((d) => (isSortable(d) && String(d.sortable.group) === group ? [d] : []))
    .toSorted((a, b) => a.sortable.index - b.sortable.index)
    .map((d) => String(d.id));
  return dropIndex(lists.get(group) ?? [], local, id);
};

type Detector = NonNullable<Parameters<typeof useSortable>[0]["collisionDetector"]>;
/** How far, in px, the leading edge of the dragged row must enter a row before that row moves. */
const SWAP_AT = 12;

/**
 * A row moves as soon as the leading edge of the dragged row enters it by `SWAP_AT` (or half its height),
 * so a tall row moves as early as a short one. A row behind the dragged center never collides, so a swap
 * does not bounce back.
 */
const leadingEdge: Detector = ({ dragOperation, droppable }) => {
  const dir = dragOperation.position.direction;
  const drag = dragOperation.shape?.current.boundingRectangle;
  const rect = droppable.shape?.boundingRectangle;
  if (!drag || !rect || (dir !== "down" && dir !== "up")) return null;
  const mid = drag.top + drag.height / 2;
  const enter = Math.min(SWAP_AT, rect.height / 2);
  const depth = dir === "down" ? drag.bottom - (rect.top + enter) : rect.bottom - enter - drag.top;
  const ahead = dir === "down" ? rect.top + rect.height / 2 > mid : rect.top + rect.height / 2 < mid;
  if (!ahead || depth < 0) return null;
  return {
    id: droppable.id,
    value: 1 / (1 + depth),
    type: CollisionType.Collision,
    priority: CollisionPriority.Normal,
  };
};

function SortHook({ sort, children }: { sort: Sort; children: (ref: RefFn, handleRef: RefFn) => ReactNode }) {
  const motion = useMotion();
  const { ref, handleRef } = useSortable({
    id: sort.id,
    index: sort.index,
    group: sort.list,
    type: sort.list,
    accept: sort.list,
    data: { name: sort.name },
    collisionDetector: leadingEdge,
  });
  const both = useCallback<RefFn>(
    (el) => {
      ref(el);
      motion(el);
    },
    [ref, motion],
  );
  return children(both, handleRef);
}

function MotionHook({ children }: { children: (ref: RefFn) => ReactNode }) {
  return children(useMotion());
}

/** Renders `children` with the sort refs of `sort`, or with only the motion ref when `sort` is unset. */
const Sortable = ({ sort, children }: { sort?: Sort; children: (ref: RefFn, handleRef?: RefFn) => ReactNode }) =>
  sort ? <SortHook sort={sort}>{children}</SortHook> : <MotionHook>{children}</MotionHook>;

const DragHandle = ({ handleRef, name }: { handleRef?: RefFn; name: string }) =>
  handleRef && (
    <Button
      ref={handleRef}
      variant="quiet"
      size="icon"
      aria-label={`Move ${name}`}
      className={cn(
        ROW_BUTTON,
        "absolute top-1/2 left-0 z-10 w-3 -translate-x-1/2 -translate-y-1/2 pointer-coarse:relative pointer-coarse:inset-auto pointer-coarse:translate-none",
        "pointer-fine:border pointer-fine:bg-card pointer-fine:shadow-sm",
        "cursor-grab opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
      )}
    >
      <GripVertical className="size-3" />
    </Button>
  );

const commentsLabel = (n: number) => `${n} unanswered review comment${n === 1 ? "" : "s"}`;

/** The page-colored ring cuts the pip from the chip border. */
function CommentPip({ n, comments }: { n: number; comments: OpenComments }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`#${n}: ${commentsLabel(comments.count)}`}
          className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-status-needs-input ring-2 ring-background transition-[box-shadow,scale] duration-200 outline-none group-hover/row:scale-150 group-hover/row:not-focus-visible:ring-0 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        />
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-left">
        <div className="font-medium">
          #{n} · {commentsLabel(comments.count)}
        </div>
        <div className="opacity-80">
          {comments.by.map((b) => (b.count > 1 ? `${b.name} ×${b.count}` : b.name)).join(", ")}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/** A bolt on the top-left corner of its `relative` parent. It takes no room, so the parent never shifts. */
const AutoMergeMark = ({ className = "-top-1.5 -left-1.5" }: { className?: string }) => (
  <span className={cn("pointer-events-none absolute", className)} aria-hidden>
    <Zap className="size-3 fill-none [stroke-width:1.75] text-amber-500 [filter:drop-shadow(0_0_1px_var(--background))_drop-shadow(0_0_1px_var(--background))]" />
  </span>
);

/** `className` goes on the wrapper, so a hidden chip hides its pip and mark too. `project` as in `PrTarget`. */
const PrChip = ({ p, project, className }: { p: PrNode; project?: string; className?: string }) => (
  <PrTarget p={p} project={project} className={cn("relative inline-flex", className)}>
    <PrBadge p={p} />
    {p.comments && <CommentPip n={p.n} comments={p.comments} />}
    {p.autoMerge && <AutoMergeMark />}
  </PrTarget>
);

/** A right-click in it opens the Chip menu of the PR. `project` is the path of the T3 project, for Start workflow. */
function PrTarget({ p, project, ...props }: { p: PrNode; project?: string } & ComponentProps<"span">) {
  const menu = useContext(PointerMenu);
  return <span {...props} onContextMenu={(e) => menu.open(e, prMenu(p, project))} />;
}

function PrBadge({ p }: { p: PrNode }) {
  return (
    <Badge
      variant="quiet"
      size="chip"
      className={cn(
        "font-mono focus-visible:ring-0",
        p.draft && "border-dashed",
        "duration-300 motion-reduce:transition-none",
        p.state === "merged" && "text-pr-merged",
        p.state === "open" && !p.draft && "border-status-working-fg text-status-working-fg",
      )}
      asChild
    >
      <a
        href={p.url}
        target="_blank"
        rel="noreferrer"
        title={`${p.state}${p.draft ? " · draft" : ""}${p.autoMerge ? " · auto-merge on" : ""}`}
      >
        <Swap k={`${p.state}|${p.draft}`}>
          <span className={cn(p.state === "closed" && "line-through")}>#{p.n}</span>
        </Swap>
        <Swap k={p.checks ?? ""}>
          {p.checks === "passing" && (
            <Mark title="Checks passing">
              <span className="size-1.5 rounded-full bg-status-done" />
            </Mark>
          )}
          {p.checks === "failing" && (
            <Mark title="Checks failing">
              <span className="size-1.5 rounded-full bg-status-failed" />
            </Mark>
          )}
          {p.checks === "pending" && (
            <Mark title="Checks pending">
              <span className="size-1.5 rounded-full border border-status-needs-input" />
            </Mark>
          )}
        </Swap>
        <Swap k={p.review ?? ""}>
          {p.review === "approved" && (
            <Mark title="Approved">
              <Check className="text-status-done" />
            </Mark>
          )}
          {p.review === "changes-requested" && (
            <Mark title="Changes requested">
              <X className="text-status-failed" />
            </Mark>
          )}
        </Swap>
        <Swap k={p.conflicting ? "1" : ""}>
          {p.conflicting && (
            <Mark title="Merge conflict">
              <TriangleAlert className="text-status-needs-input" />
            </Mark>
          )}
        </Swap>
      </a>
    </Badge>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 min-w-0 break-words">{children}</dd>
    </>
  );
}

const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono">{children}</span>;

/** `age` is the full time of the row age. `project` as in `PrTarget`. */
function DetailBlock({ t, age, project }: { t: ThreadNode; age?: string; project?: string }) {
  const now = useNow();
  const d = t.detail;
  const lastRun = lastRunOf(t);
  const limit = [d.limitResetAt && `resets ${hhmm(d.limitResetAt)}`, d.autoResume && "auto-resume"]
    .filter(Boolean)
    .join(" · ");
  const tags = [d.tags.join(", "), d.pinned && "Pinned in T3"].filter(Boolean).join(" · ");
  const last = useLastMessage(t.id, t.updatedAt);
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 py-1 pl-[156px] text-xs max-narrow:pl-7">
      <Line label="Status">{statusTip(t, now)}</Line>
      {d.request && <Line label="Request">{d.request}</Line>}
      {d.error && (
        <Line label="Error">
          {[[d.error.class, d.error.code].filter(Boolean).join(" · "), d.error.text].filter(Boolean).join(" ")}
        </Line>
      )}
      {last && (
        <Line label="Last message">
          <LastMessage text={last} />
        </Line>
      )}
      {limit && <Line label="Limit">{limit}</Line>}
      {d.stopRequested && <Line label="Run">Stop requested</Line>}
      {(d.model || d.planMode) && (
        <Line label="Model">
          {d.model && <Mono>{d.model}</Mono>}
          {d.model && d.planMode && " · "}
          {d.planMode && "plan mode"}
        </Line>
      )}
      {d.branch && (
        <Line label="Group">
          <Mono>{d.branch}</Mono>
        </Line>
      )}
      {d.worktreePath && (
        <Line label="Worktree">
          <Mono>{d.worktreePath}</Mono>
        </Line>
      )}
      {d.launchedBy && (
        <Line label="Launched by">
          <a className="hover:underline" href={d.launchedBy.href}>
            {d.launchedBy.title}
          </a>
        </Line>
      )}
      {d.origin && <Line label="Origin">{d.origin}</Line>}
      {d.startedBy && <Line label="Started by">{d.startedBy}</Line>}
      {age && <Line label="Age">{age}</Line>}
      <Line label="Updated">{ago(t.updatedAt, now)}</Line>
      {lastRun > -Infinity && <Line label="Last run">{agoAt(lastRun, now)}</Line>}
      {d.createdAt && <Line label="Created">{ago(d.createdAt, now)}</Line>}
      {d.goal && (
        <Line label="Goal">
          {d.goal.objective} · {d.goal.status}
        </Line>
      )}
      {tags && <Line label="Tags">{tags}</Line>}
      {t.prs.map((p, i) => (
        <Line key={p.n} label={i === 0 ? "PRs" : ""}>
          <PrTarget p={p} project={project}>
            <a className="font-mono hover:underline" href={p.url} target="_blank" rel="noreferrer">
              #{p.n}
            </a>{" "}
            {[
              p.title,
              p.draft ? `${p.state} (draft)` : p.state,
              p.checks && `checks ${p.checks}`,
              p.review,
              p.additions !== null && p.deletions !== null && `+${p.additions} -${p.deletions}`,
              p.changedFiles !== null && `${p.changedFiles} ${p.changedFiles === 1 ? "file" : "files"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </PrTarget>
        </Line>
      ))}
    </dl>
  );
}

/** The status icon. With status text hidden, a fixed width keeps every row aligned and the Wait sits under the icon. */
function StatusCell({ t }: { t: ThreadNode }) {
  const now = useNow();
  const time = needsYou(t.status) && t.since ? ago(t.since, now) : null;
  return (
    <span className="flex flex-none flex-col items-center justify-center gap-px in-data-[status-text=off]:w-[30px] max-slim:w-[30px]">
      <StatusIcon t={t} now={now} />
      {time && (
        <span
          className={cn(
            STATUS[t.status].shape,
            "hidden font-mono text-[10px] leading-[11px] font-semibold whitespace-nowrap tabular-nums in-data-[status-text=off]:inline max-slim:inline",
          )}
        >
          {time}
        </span>
      )}
    </span>
  );
}

/** The phrase beside the icon on rows that wait on the user, with the Wait; failed rows show the phrase only. Hidden by the status text setting. */
function PhraseCell({ t }: { t: ThreadNode }) {
  const now = useNow();
  if (!isIn(CATCH_UP, t.status)) return null;
  return (
    <span
      className={cn(
        STATUS[t.status].shape,
        "flex-none text-[12px] font-medium whitespace-nowrap in-data-[status-text=off]:hidden max-slim:hidden",
      )}
    >
      {t.phrase}
      {needsYou(t.status) && t.since && <span className="font-mono tabular-nums"> {ago(t.since, now)}</span>}
    </span>
  );
}

/**
 * `inStack`: the row sits on a stack rail, which holds no drag handles and shows the stack itself.
 * `project` adds the Project column and project edge of the flat list, `corners` holds the classes of the row edge, `review` the eye.
 */
const ThreadRow = memo(function ThreadRow({
  t,
  chip,
  block,
  sort,
  inStack,
  project,
  corners,
  review,
  nested,
  end,
  fold,
  handle,
  pin,
  graph,
  summary,
  stackNumber,
  stackPrs,
}: {
  t: ThreadNode;
  /** The stack number of the joined stack that starts at this row, with the PRs it covers. */
  stackNumber?: number;
  stackPrs?: PrNode[];
  /** The node whose block gives the row time. Defaults to the row. */
  block?: ThreadNode;
  chip?: string;
  sort?: Sort;
  /** Replaces the details fold. A Map group puts its member count here. */
  end?: ReactNode;
  /** The fold of a Lineage root row, shown after the handle. */
  fold?: ReactNode;
  /** Replaces the drag handle: the Map group owns the drag. */
  handle?: ReactNode;
  /** Replaces the row's own pin: the Lineage group head owns it. False for none. */
  pin?: { id: string; group?: boolean } | false;
  /** The PR graph scope of a group head. */
  graph?: string | null;
  /** The closed-group summary, shown first in the row end. */
  summary?: ReactNode;
  inStack?: boolean;
  /** The row sits on a run rail: no drag handle, but the stack badge stays. */
  nested?: boolean;
  project?: Group;
  corners?: string;
  review?: boolean;
}) {
  const runs = railRuns(t.children);
  const matched = useContext(Matched);
  const time = blockTime(block ?? t, matched);
  const { open, toggle, show } = useContext(Details);
  const section = useContext(Section);
  const projectNames = useContext(ProjectNames);
  const edge = useContext(ProjectEdges) ? project : undefined;
  const dim = (matched !== undefined && !matched.has(t.id)) || (section !== null && isContext(t, section));
  const linear = useContext(Linear);
  const sendTo = useContext(SendTo);
  const pointerMenu = useContext(PointerMenu);
  const rowProject = useContext(RowProject);
  const projectPath = project?.path ?? rowProject;
  const chipHref = chip ? linearHref(chip, linear) : null;
  const pulse = useChanges(t.status);
  const pinsCtx = useContext(Pins);
  const myPin = pin === undefined ? rowPin("thread", pinIdOf(t), inStack || nested) : pin || undefined;
  const noPrLabel = t.stack ? `PR stack · ${t.stack.total} PRs · no PR from this thread` : undefined;
  const render = (ref: RefFn, handleRef?: RefFn) => (
    <Collapsible asChild open={!end && open.has(t.id)} onOpenChange={() => toggle(t.id)}>
      <li
        ref={ref}
        className={cn("my-px", edge && "border-l-[3px] pl-1", corners)}
        data-vt={vtName("t", t.id)}
        style={{ borderLeftColor: edge && projectHex(edge.label) }}
      >
        <div
          className="thread-row group/row flex min-h-9 min-w-0 items-center gap-x-2 rounded-[8px] px-2 py-1 text-[13px] leading-5 max-phone:flex-wrap"
          data-status={t.status}
          data-thread={t.id}
          data-settled={t.settled ? "" : undefined}
        >
          {handle ?? (!inStack && !nested && <DragHandle handleRef={handleRef} name={t.title || t.id} />)}
          {fold}
          <StatusCell t={t} />
          <PhraseCell t={t} />
          <span
            aria-hidden
            data-hint="row"
            className="key-hint -top-3 right-8 items-center gap-2 rounded-md border bg-popover px-1.5 py-0.5 text-[11px] text-muted-foreground shadow-sm"
          >
            <span className="flex items-center gap-1">
              <Kbd>o</Kbd> {fold ? "Fold" : "Details"}
            </span>
            {sendTo && sendTo.t3cli?.available !== false && (
              <span className="flex items-center gap-1">
                <Kbd>s</Kbd> Send
              </span>
            )}
            <span className="flex items-center gap-1">
              <Kbd>e</Kbd> {t.settled ? "Unsettle" : "Settle"}
            </span>
            {myPin && pinsCtx && (
              <span className="flex items-center gap-1">
                <Kbd>p</Kbd> Pin
              </span>
            )}
            {graph && (
              <span className="flex items-center gap-1">
                <Kbd>g</Kbd> Graph
              </span>
            )}
            <span className="flex items-center gap-1">
              <Kbd>m</Kbd> Menu
            </span>
          </span>
          {pulse > 0 && <span key={pulse} aria-hidden className={cn("row-pulse", STATUS[t.status].shape)} />}
          {project && <ProjectColumn b={project} />}
          {chip && (
            <Badge
              variant="quiet"
              size="chip"
              className={cn("flex-none font-mono", chipHref && "hover:underline")}
              asChild={!!chipHref}
              onContextMenu={(e) => pointerMenu.open(e, issueMenu(chip, chipHref))}
            >
              {chipHref ? (
                <a href={chipHref} target="_blank" rel="noreferrer" title="Open in Linear">
                  {chip}
                </a>
              ) : (
                chip
              )}
            </Badge>
          )}
          {t.t3Project && (
            <Badge
              variant="quiet"
              size="chip"
              className={cn("flex-none max-narrow:border-transparent", !projectNames && "border-transparent")}
              title={projectNames ? t.t3Project.label : undefined}
            >
              <ProjectTip name={t.t3Project.label} id={t.t3Project.id} />
              {projectNames && <span className="max-narrow:hidden">{t.t3Project.label}</span>}
            </Badge>
          )}
          {review && <Eye className="size-3.5 flex-none text-review" aria-label="Review" />}
          <span className="flex min-w-0 flex-1 items-start gap-1.5 max-phone:order-last max-phone:basis-full max-phone:pl-5">
            {myPin && <PinnedMark id={myPin.id} className={ROW_BUTTON} />}
            <CatchUpTitle t={t}>
              <a
                className={cn(
                  "min-w-0 flex-1 break-words hover:underline",
                  t.status === "your-turn" ? "font-[650]" : "font-medium",
                  (t.status === "snoozed" || t.settled || dim) && "text-muted-foreground",
                  "min-phone:max-narrow:truncate",
                )}
                title={t.title || undefined}
                href={t.href}
                data-stop={t.id}
              >
                {(chip ? stripKey(t.title, chip) : t.title) || t.id}
              </a>
            </CatchUpTitle>
          </span>
          <span className="ml-auto flex flex-none items-center gap-1.5">
            {summary}
            {t.input && (
              <Badge variant="quiet" size="chip">
                Input
              </Badge>
            )}
            {t.snoozedUntil && (
              <Badge variant="quiet" size="chip">
                until {until(t.snoozedUntil)}
              </Badge>
            )}
            {t.settled && !t.held && (
              <Badge variant="quiet" size="chip">
                Settled
              </Badge>
            )}
            {t.stack &&
              !inStack &&
              (t.stack.pos ? (
                <Badge variant="quiet" size="chip" className="chip-stack" title="PR stack">
                  <Layers />
                  {`${t.stack.pos}/${t.stack.total}`}
                </Badge>
              ) : (
                <Badge variant="quiet" size="chip" className="chip-stack" title={noPrLabel}>
                  <Layers role="img" aria-label={noPrLabel} />
                </Badge>
              ))}
            {stackNumber && (
              <StackNumber
                number={stackNumber}
                prs={stackPrs ?? []}
                className="max-narrow:hidden pointer-coarse:[&>button]:min-h-0"
              />
            )}
            {t.branch && <BranchChip b={t.branch} />}
            <LabelPill t={t} />
            {t.prs.slice(0, 2).map((p, i) => (
              <PrChip key={p.n} p={p} project={projectPath} className={cn(i > 0 && "max-slim:hidden")} />
            ))}
            {t.prs.length > 1 && (
              <Button
                variant="quiet"
                size="chip"
                className={cn(ROW_BUTTON, "w-auto", t.prs.length === 2 && "hidden max-slim:inline-flex")}
                title={`Show all ${t.prs.length} pull requests`}
                onClick={() => show(t.id)}
              >
                <span className="max-slim:hidden">+{t.prs.length - 2}</span>
                <span className="hidden max-slim:inline">+{t.prs.length - 1}</span>
              </Button>
            )}
            {time.by && <RowAge t={t} time={time} />}
            <ThreadMenu t={t} projectPath={projectPath} className={ROW_BUTTON} pin={myPin} graph={graph} />
            {end ?? (
              <CollapsibleTrigger asChild>
                <Button variant="quiet" size="icon" className={ROW_BUTTON} aria-label="Details" data-fold>
                  <Chevron open={open.has(t.id)} />
                </Button>
              </CollapsibleTrigger>
            )}
          </span>
        </div>
        <CollapsibleContent>
          <DetailBlock t={t} age={time.by ? ageTip(t, time) : undefined} project={projectPath} />
        </CollapsibleContent>
        {t.children.length > 0 && (
          <ul className="m-0 ml-[13px] list-none p-0 max-narrow:ml-[9px]">
            <Presence items={runs} keyOf={(e) => e[0].id}>
              {(e) => (
                <li className="relative list-none pl-2 max-narrow:pl-1.5">
                  <RailLine last={e === runs.at(-1)} tone="muted" />
                  <ul className="m-0 flex list-none flex-col p-0">
                    {e.length > 1 ? (
                      <MapRail run={railGroups(t.id, e)} />
                    ) : (
                      <NodeRow t={e[0]} inStack={inStack} pin={false} />
                    )}
                  </ul>
                </li>
              )}
            </Presence>
          </ul>
        )}
      </li>
    </Collapsible>
  );
  return <Sortable sort={sort}>{render}</Sortable>;
}, sameProps);

/** The chip of a thread in a virtual or joined stack: its place in the branch and the PR the branch forks from. */
function BranchChip({ b }: { b: NonNullable<ThreadNode["branch"]> }) {
  const virtual = b.kind === "virtual";
  const place = b.pos === null ? "" : `${b.pos}/${b.total}`;
  return (
    <Badge
      variant="quiet"
      size="chip"
      className={cn("font-mono", virtual && "border-dashed")}
      title={
        b.number
          ? `Joined stack ${b.number}${place && ` · ${b.pos} of ${b.total}`}, on #${b.parent}`
          : `${virtual ? "Virtual" : "Joined"} stack${place && ` ${b.pos} of ${b.total}`}, on #${b.parent}`
      }
    >
      {`${virtual ? "⑂" : "⧉"}${place && ` ${place}`} on #${b.parent}`}
    </Badge>
  );
}

/** The PR stack rail of consecutive members in a Map group: it folds through its dots and piles, with no drag. */
function MapRail({ run }: { run: Group[] }) {
  const { closed, toggle, fold } = useContext(Folds);
  return <StackRail run={run} flat closed={closed} toggle={toggle} fold={fold} />;
}

/** A Map group renders as a map rail, a run node as a run row, any other node as a thread row. */
const NodeRow = memo(function NodeRow(p: ComponentProps<typeof ThreadRow>) {
  const section = useContext(Section);
  const { closed, toggle } = useContext(Folds);
  const { t, sort, inStack, nested, project, corners } = p;
  const edge = useContext(ProjectEdges) ? project : undefined;
  const matched = useContext(Matched);
  if (t.map)
    return (
      <Sortable sort={sort}>
        {(ref, handleRef) => (
          <MapGroup
            t={t}
            chip={p.chip}
            tip={headerTip(blockTime(t, matched))}
            project={project}
            open={!closed.has(t.id)}
            toggle={() => toggle(t.id)}
            section={section}
            Row={NodeRow}
            Rail={MapRail}
            liRef={ref}
            liClass={cn(edge && "border-l-[3px] pl-1", corners)}
            /** A map thread row names its own transition; two elements with one name abort it. */
            liVt={t.map!.header ? vtName("t", t.id) : undefined}
            liStyle={{ borderLeftColor: edge && projectHex(edge.label) }}
            handle={!inStack && !nested && <DragHandle handleRef={handleRef} name={t.map!.name} />}
            pin={p.pin === undefined ? rowPin("lineage", pinIdOf(t), inStack || nested) : p.pin}
          />
        )}
      </Sortable>
    );
  if (!t.run) return <ThreadRow {...p} />;
  return (
    <Sortable sort={sort}>
      {(ref, handleRef) => (
        <RunRow
          t={t}
          at={blockTime(t, matched).at}
          dim={matched !== undefined && !matched.has(t.id)}
          Row={NodeRow}
          liRef={ref}
          liClass={cn(edge && "border-l-[3px] pl-1", corners)}
          liVt={vtName("t", t.id)}
          liStyle={{ borderLeftColor: edge && projectHex(edge.label) }}
          handle={!inStack && !nested && <DragHandle handleRef={handleRef} name={t.title || t.id} />}
          pin={p.pin === undefined ? rowPin("run", pinIdOf(t), inStack || nested) : p.pin}
        />
      )}
    </Sortable>
  );
}, sameProps);

/** The project icon, with the name as a tooltip while rows hide project names. */
const ProjectTip = ({ name, id }: { name: string; id?: string }) =>
  useContext(ProjectNames) ? (
    <ProjectIcon name={name} id={id} />
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="flex flex-none" role="img" aria-label={name}>
          <ProjectIcon name={name} id={id} />
        </span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );

/** The project icon and name of a flat row. Phone widths show the icon only. */
const ProjectColumn = ({ b }: { b: Group }) => {
  const names = useContext(ProjectNames);
  return (
    <span
      className={cn("flex min-w-0 flex-none items-center gap-1.5", names && "max-w-32")}
      title={names ? (b.repo ?? b.label) : undefined}
    >
      <ProjectTip name={b.label} id={groupProject(b)?.id} />
      {names && <span className="truncate text-xs text-muted-foreground max-narrow:hidden">{b.label}</span>}
    </span>
  );
};

/** One status icon for each thread of a closed branch, in tree order. */
const Icons = ({ threads }: { threads: ThreadNode[] }) => (
  <span className="relative z-10 inline-flex flex-wrap items-center gap-[3px]">
    {threads.map((t) => (
      <StatusIcon key={t.id} t={t} />
    ))}
  </span>
);

/** A status icon and a number for each status group of a closed branch. */
function Counts({ groups }: { groups: ReturnType<typeof closedCounts> }) {
  const tip = groups.map((g) => `${g.n} ${g.label}`).join(", ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={tip}
          className="relative z-10 inline-flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums"
        >
          {groups.map((g) => (
            <span key={g.label} className="inline-flex items-center gap-0.5">
              <LegendIcon status={g.status} phrase="" />
              {g.n}
            </span>
          ))}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tip}</TooltipContent>
    </Tooltip>
  );
}

/** Counts for large closed groups, or one icon per thread for smaller groups. */
function ClosedSummary({ b }: { b: Group }) {
  const threads = matchedThreads(b, useContext(Matched));
  const counts = closedCounts(threads);
  return counts.length > 0 ? <Counts groups={counts} /> : <Icons threads={threads} />;
}

type Fold = { closed: Set<string>; toggle: (id: string) => void; fold: (ids: string[], shut: boolean) => void };

/** Closes all `inner` ids, or opens them when one is closed. Hidden with no `inner` ids. */
function FoldAll({ inner, closed, fold }: { inner: string[] } & Omit<Fold, "toggle">) {
  if (inner.length === 0) return null;
  const shut = inner.every((id) => !closed.has(id));
  const label = `${shut ? "Collapse" : "Expand"} all`;
  return (
    <Button variant="quiet" size="icon-sm" aria-label={label} title={label} onClick={() => fold(inner, shut)}>
      <MorphIcon icon={shut ? ChevronsDownUp : ChevronsUpDown} size={16} reducedMotion="user" />
    </Button>
  );
}

/** The Row menu item of `FoldAll`, for a group row with `inner` ids and `self` as its own id. */
function FoldAllItem({ inner, self, closed, fold }: { inner: string[]; self: string } & Omit<Fold, "toggle">) {
  const all = [self, ...inner];
  const shut = all.every((id) => !closed.has(id));
  return (
    <MenuItem
      icon={<MorphIcon icon={shut ? ChevronsDownUp : ChevronsUpDown} size={16} reducedMotion="user" />}
      label={`${shut ? "Collapse" : "Expand"} all`}
      onPick={() => fold(shut ? inner : all, shut)}
    />
  );
}

/** The Row menu items of a Linear page. */
function LinearItems({ href }: { href: string }) {
  const { copy } = useContext(PointerMenu);
  return (
    <>
      <MenuItem
        icon={<ExternalLink />}
        label="Open in Linear"
        onPick={() => window.open(href, "_blank", "noopener,noreferrer")}
      />
      <MenuItem icon={<Link2 />} label="Copy link" onPick={() => copy(href, "link")} />
    </>
  );
}

/** The look of a section or subsection fold header. */
const SUB_HEADER =
  "flex h-7 w-full items-center gap-2 rounded-[8px] px-2 text-xs font-semibold text-muted-foreground select-none hover:bg-accent pointer-coarse:min-h-11";

/** The subsections of a node: per value, a fold header and the node with only the units of that value. */
function Subsections({ b, closed, toggle, fold }: { b: Group } & Fold) {
  const { subs, toggle: toggleSub } = useContext(Subs);
  return subs.get(b.id)?.map((sub) => {
    const stop = `sub:${b.id}/${sub.key}`;
    return (
      <Collapsible key={sub.key} asChild open={sub.open} onOpenChange={() => toggleSub(sub.key, stop)}>
        <li className="my-px">
          <CollapsibleTrigger data-stop={stop} className={SUB_HEADER}>
            <Chevron open={sub.open} />
            {sub.label}
            <span className="font-normal tabular-nums">{sub.count}</span>
            {!sub.open && <FoldMarks asks={sub.asks} busy={sub.busy} turns={sub.turns} />}
          </CollapsibleTrigger>
          <CollapsibleContent asChild>
            <ul className="m-0 list-none pl-2.5 max-narrow:pl-1">
              <At value={sub.at}>
                <Section value={sub.of}>
                  <Groups b={sub.b} closed={closed} toggle={toggle} fold={fold} />
                </Section>
              </At>
            </ul>
          </CollapsibleContent>
        </li>
      </Collapsible>
    );
  });
}

/** The subgroups of a branch: a PR stack run shows as a rail, any other group as a row. A node with subsections shows them instead. */
function Groups({ b, closed, toggle, fold }: { b: Group } & Fold) {
  const lists = useContext(Lists);
  const at = useContext(At);
  const { subs } = useContext(Subs);
  if (!at && subs.has(b.id)) return <Subsections b={b} closed={closed} toggle={toggle} fold={fold} />;
  return (
    <Presence items={stackRuns(b.groups)} keyOf={(run) => (run[0].stack ? `rail:${run[0].id}` : run[0].id)}>
      {(run) => {
        const sort = sortOf(
          lists,
          groupsKey(b.id) + at,
          runUnitId(b.id, run) + at,
          run[0].stack
            ? `PR stack of ${run[0].label}`
            : run[0].kind === "loose"
              ? run[0].threads[0].title || run[0].threads[0].id
              : run[0].label,
        );
        return run[0].stack ? (
          <StackRail run={run} closed={closed} toggle={toggle} fold={fold} sort={sort} pinId={runUnitId(b.id, run)} />
        ) : (
          <GroupRow b={run[0]} closed={closed} toggle={toggle} fold={fold} sort={sort} />
        );
      }}
    </Presence>
  );
}

const GroupRow = memo(function GroupRow({ b, closed, toggle, fold, sort }: { b: Group; sort?: Sort } & Fold) {
  const open = !closed.has(b.id);
  const inner = foldIds(b);
  const one = folded(b);
  const lists = useContext(Lists);
  const at = useContext(At);
  const matched = useContext(Matched);
  const tip = b.linear ? undefined : headerTip(groupTime([b], matched));
  if (one) return <NodeRow t={one} chip={one.key ?? undefined} sort={sort} />;
  const render = (ref: RefFn, handleRef?: RefFn) => (
    <Collapsible asChild open={open} onOpenChange={() => toggle(b.id)}>
      <li ref={ref} className="my-px">
        <div
          className="group/row relative flex h-7 min-w-0 items-center gap-2 rounded-[8px] px-2 hover:bg-accent max-narrow:h-auto max-narrow:min-h-7 max-narrow:flex-wrap pointer-coarse:h-auto"
          title={tip}
          data-waiting={!open && waits(b) ? "" : undefined}
        >
          <DragHandle handleRef={handleRef} name={b.label} />
          <CollapsibleTrigger
            data-stop={b.id}
            className="flex min-w-0 items-center gap-2 select-none after:absolute after:inset-0 pointer-coarse:min-h-11"
          >
            <Chevron open={open} />
            {b.kind === "review" && <Eye className="size-3.5 flex-none text-review" aria-hidden />}
            <span
              className={cn(
                "truncate text-xs font-semibold",
                b.kind === "review" ? "text-review" : "text-muted-foreground",
              )}
            >
              {b.label}
            </span>
            <HeadNote parts={[!open && closedText(allThreads(b)), tip]} />
          </CollapsibleTrigger>
          <PinnedMark id={b.id} className={ROW_BUTTON} />
          {b.linear && (
            <span className="flex-none text-[11px] font-normal text-muted-foreground tabular-nums">
              {b.linear.date && `${shortDate(b.linear.date)} · `}
              {matchedThreads(b, matched).length}
            </span>
          )}
          {!open && <ClosedSummary b={b} />}
          <span className="relative z-10 ml-auto flex flex-none items-center gap-1.5">
            <RowMenu
              stop={b.id}
              className={ROW_BUTTON}
              pin={rowPin(b.kind === "milestone" ? "milestone" : "header", b.id)}
            >
              {inner.length > 0 && <FoldAllItem inner={inner} self={b.id} closed={closed} fold={fold} />}
            </RowMenu>
            <span className={END_SLOT} />
          </span>
        </div>
        <CollapsibleContent asChild>
          <ul className={cn("m-0 list-none", b.kind === "review" ? "pl-6" : "pl-2.5 max-narrow:pl-1")}>
            <Groups b={b} closed={closed} toggle={toggle} fold={fold} />
            <Presence items={b.threads} keyOf={(t) => t.id}>
              {(t) => (
                <NodeRow
                  t={t}
                  chip={t.key ?? undefined}
                  sort={sortOf(lists, threadsKey(b.id) + at, threadUnitId(t) + at, t.title || t.id)}
                />
              )}
            </Presence>
          </ul>
        </CollapsibleContent>
      </li>
    </Collapsible>
  );
  return <Sortable sort={sort}>{render}</Sortable>;
}, sameProps);

/** A node on the rail line at `y` px, with line segments above and below it. A node with no `n` is hollow. */
function RailNode({
  y,
  color,
  above,
  below,
  n,
  merged,
  bare,
  held,
  onClick,
  label,
  title,
}: {
  y: number;
  color: string;
  above: boolean;
  below: boolean;
  n?: number;
  /** An unnumbered stop whose PR is merged: a filled merge-colored dot. */
  merged?: boolean;
  /** Line segments only, with no dot. */
  bare?: boolean;
  /** A held row: `faded` dims the dot; `ring` draws a dashed hollow ring with no number. */
  held?: "faded" | "ring";
  /** Makes the dot a button named `label`. The line segments stay inert. */
  onClick?: () => void;
  label?: string;
  /** The tooltip of the dot button. */
  title?: string;
}) {
  const line = `color-mix(in oklch, ${color} 45%, transparent)`;
  const spot = n && held !== "ring" ? "left-px size-[18px]" : "left-1 size-3";
  const dotProps = {
    className: cn(
      "absolute flex -translate-y-1/2 items-center justify-center rounded-full text-[9px] font-bold text-background",
      spot,
      held === "ring"
        ? "border-2 border-dashed border-muted-foreground bg-card"
        : n
          ? ""
          : merged
            ? "bg-pr-merged"
            : "border-2 border-muted-foreground bg-card",
      held === "faded" && "opacity-50",
      onClick &&
        "pointer-events-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    ),
    style: { top: y, background: n && held !== "ring" ? color : undefined },
  };
  return (
    <span className="pointer-events-none absolute inset-y-0 left-0 w-5">
      {above && (
        <span aria-hidden className="absolute left-[9px] w-0.5" style={{ top: 0, height: y, background: line }} />
      )}
      {below && (
        <span aria-hidden className="absolute bottom-0 left-[9px] w-0.5" style={{ top: y, background: line }} />
      )}
      {!bare && held === "faded" && (
        <span aria-hidden className={cn("absolute -translate-y-1/2 rounded-full bg-card", spot)} style={{ top: y }} />
      )}
      {!bare &&
        (onClick ? (
          <button type="button" aria-label={label} title={title} onClick={onClick} {...dotProps}>
            {held !== "ring" && n}
          </button>
        ) : (
          <span aria-hidden {...dotProps}>
            {held !== "ring" && n}
          </span>
        ))}
    </span>
  );
}

/** Up to 4 overlapping dots, one per PR in `tones`, and a caption with the count. */
function PileButton({
  tones,
  caption,
  label,
  expanded,
  merged,
  rail,
  onClick,
  tally,
}: {
  tones: string[];
  caption: string;
  /** The branch tally after the caption. */
  tally?: ReactNode;
  label: string;
  expanded?: boolean;
  merged?: boolean;
  /** In a rail body: the dots stack on the rail line, inside the gutter. */
  rail?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full text-muted-foreground hover:text-foreground pointer-coarse:min-h-11",
        rail && "relative -ml-6 self-stretch pl-6",
      )}
      aria-label={label}
      aria-expanded={expanded}
      onClick={onClick}
    >
      <span
        aria-hidden
        className={cn("inline-flex items-center", rail && "absolute top-1/2 left-1 -translate-y-1/2 flex-col")}
      >
        {tones.slice(0, 4).map((tone, i) => (
          <span
            key={i}
            className={cn(
              "size-3 rounded-full border-2 border-card",
              rail ? "-mt-1.5 first:mt-0" : "-ml-1.5 first:ml-0",
            )}
            style={{ background: tone }}
          />
        ))}
      </span>
      <span
        className={cn(
          "rounded-full border px-1.5 text-[10px] font-semibold",
          merged ? "border-pr-merged/50 text-pr-merged" : "border-border",
        )}
      >
        {caption}
        {tally}
      </span>
    </button>
  );
}

/** The count of virtual (`⑂`) and joined (`⧉`) stack PRs under a stop. Nothing when there are none. */
function Tally({ tally }: { tally?: { v: number; g: number } }) {
  if (!tally) return null;
  const { v, g } = tally;
  return (
    <span
      className="ml-1 border-l pl-1 text-muted-foreground"
      title={[v > 0 && `${v} virtual stack PRs`, g > 0 && `${g} joined stack PRs`].filter(Boolean).join(", ")}
    >
      {v > 0 && `⑂${v}`}
      {v > 0 && g > 0 && " "}
      {g > 0 && `⧉${g}`}
    </span>
  );
}

const branchX = (col: number) => col * 20 + 9;
const branchBorder = (dotted: boolean, c: string) => `2px ${dotted ? "dotted" : "solid"} ${c}`;

/** The lines of a branch row, in a gutter of 20 px per column: lines passing by, the elbow of a chain start, and the node column. */
function BranchLines({ l, color, y }: { l: RailLines; color: string; y: number }) {
  const tone = `color-mix(in oklch, ${color} 45%, transparent)`;
  const muted = "color-mix(in oklch, var(--muted-foreground) 45%, transparent)";
  const seg = (top: number, height: number | string, col: number, dotted: boolean, c = tone) => ({
    position: "absolute" as const,
    left: branchX(col),
    top,
    height,
    width: 0,
    borderLeft: branchBorder(dotted, c),
  });
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {l.through.map((t) => (
        <span key={t.col} style={seg(0, "100%", t.col, t.dotted, muted)} />
      ))}
      {l.elbow && (
        <span
          style={{
            position: "absolute",
            left: branchX(l.depth - 1),
            top: 0,
            width: 18,
            height: y,
            borderLeft: branchBorder(l.elbow.dotted, tone),
            borderBottom: branchBorder(l.elbow.dotted, tone),
            borderBottomLeftRadius: 10,
          }}
        />
      )}
      {l.above && <span style={seg(0, y, l.depth, l.aboveDotted)} />}
      {l.below && <span style={seg(y, `calc(100% - ${y}px)`, l.depth, l.belowDotted)} />}
    </span>
  );
}

/** A rail body item. It clips its dots and lines while its row grows in or collapses out. */
function RailLi({ className, ...props }: ComponentProps<"li">) {
  const motion = useMotion();
  return <li ref={motion} className={cn(className, usePhase() && "overflow-clip")} {...props} />;
}

/** The rows of a rail that count: held rows count for nothing. */
const counted = (rs: { t: ThreadNode }[]) => rs.filter((r) => !r.t.held).length;

/** Stops shown by header width. `show` is the class of a stop first shown at that tier; `only` shows its `+M` pill at that tier alone. */
const STOP_TIERS = [
  { cap: 2, show: "inline-flex", only: "inline-flex @min-phone/rail:hidden" },
  {
    cap: 4,
    show: "hidden @min-phone/rail:inline-flex",
    only: "hidden @min-phone/rail:inline-flex @min-narrow/rail:hidden",
  },
  {
    cap: 6,
    show: "hidden @min-narrow/rail:inline-flex",
    only: "hidden @min-narrow/rail:inline-flex @min-wide/rail:hidden",
  },
  { cap: 8, show: "hidden @min-wide/rail:inline-flex", only: "hidden @min-wide/rail:inline-flex" },
];

/** The number chip of a stack: copies the number. Its Chip menu and Auto-merge mark cover `prs`. */
function StackNumber({ number, prs, className }: { number: number; prs: PrNode[]; className?: string }) {
  const pointerMenu = useContext(PointerMenu);
  const lastCopy = useRef(0);
  const autoMerge = prs.flatMap((p) => (p.autoMerge ? [p.n] : []));
  const copy = () => {
    if (Date.now() - lastCopy.current < 1000) return;
    lastCopy.current = Date.now();
    pointerMenu.copy(String(number), `stack #${number}`);
  };
  return (
    <span className={cn("relative inline-flex", className)}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-full border px-2 py-px font-mono text-[11px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
        title={
          autoMerge.length > 0
            ? `Copy stack number · auto-merge on for ${autoMerge.map((n) => `#${n}`).join(", ")}`
            : "Copy stack number"
        }
        onClick={copy}
        onContextMenu={(e) => pointerMenu.open(e, stackMenu(number, prs))}
      >
        <Layers className="size-3" aria-hidden />
        {number}
      </button>
      {autoMerge.length > 0 && <AutoMergeMark className="-top-[3px] -left-[3px]" />}
    </span>
  );
}

/**
 * One PR stack. The header is a line of stops from the base to the top PR; the body lists the
 * threads on a numbered line, one number per PR. Both are colored by PR state.
 */
const railKey = (it: RailItem) => (it.kind === "pile" ? it.rows[0].t.id : it.row.t.id);

const StackRail = memo(function StackRail({
  run,
  closed,
  toggle,
  fold,
  sort,
  flat,
  project,
  className,
  pinId,
}: { run: Group[]; sort?: Sort; flat?: boolean; project?: Group; className?: string; pinId?: string } & Fold) {
  const { id, total, base, number, chain: numberChain } = run[0].stack!;
  const pointerMenu = useContext(PointerMenu);
  const open = !closed.has(`rail:${id}`);
  const { stops, rows: allRows } = railRows(run);
  const section = useContext(Section);
  const [showOther, setShowOther] = useState(false);
  const foldable = section ? allRows.filter((r) => folds(r.t, section)) : [];
  /** With no counted row to fold, nothing hides: held rows stay on the rail. */
  const hidden = counted(foldable) > 0 ? foldable : [];
  const hiddenCount = counted(hidden);
  const rows = showOther ? allRows : allRows.filter((r) => !hidden.includes(r));
  const numbered = stops.filter((s) => s.n).length;
  const partial = numbered < total;
  const mergedOpen = !closed.has(`merged:${id}`);
  const mergedRows = rows.filter(isMergedRow);
  const prCount = total + mergedRows.length;
  const mergedTally = stops
    .filter(isMergedStop)
    .reduce((a, s) => ({ v: a.v + (s.tally?.v ?? 0), g: a.g + (s.tally?.g ?? 0) }), { v: 0, g: 0 });
  const openStops = stops.filter((s) => !isMergedStop(s));
  const closedChains = new Set(
    rows.flatMap((r) => (r.t.branch && closed.has(`branch:${id}:${r.t.branch.chain}`) ? [r.t.branch.chain] : [])),
  );
  const view = railView(rows, { open, mergedOpen, closedChains });
  const layout = railLines(view);
  /** An item that leaves keeps its last lines while it collapses. */
  const lastLines = useRef(new Map<string, RailLines>());
  /* oxlint-disable-next-line react/refs -- a render-time cache that Presence reads for a leaving item */
  view.forEach((it, i) => lastLines.current.set(railKey(it), layout[i]));
  const showAll = () => fold([`rail:${id}`, `merged:${id}`], false);
  const tip = headerTip(groupTime(run, useContext(Matched)));
  const rowProject = useContext(RowProject);
  const projectPath = project?.path ?? rowProject;
  const edge = useContext(ProjectEdges) ? project : undefined;
  const stopPrs = stops.flatMap((s) => s.p ?? []);
  const numberPrs = numberChain === undefined ? stopPrs : chainPrs(allRows, numberChain);
  const numbers = numberRows(view);
  const start = stackPoint(stopPrs);
  const fit = useFit(start);
  const render = (ref: RefFn, handleRef?: RefFn) => (
    <Collapsible asChild open={open} onOpenChange={() => toggle(`rail:${id}`)}>
      <li
        ref={ref}
        className={cn(
          "relative my-1 rounded-[10px] border border-dashed border-border",
          edge && "border-l-[3px]",
          className,
        )}
        data-vt={vtName("s", run[0].id)}
        style={{
          borderLeftColor: edge && projectHex(edge.label),
          borderLeftStyle: edge && "solid",
        }}
      >
        <div
          className="group/row @container/rail relative flex min-h-7 flex-wrap items-center gap-2 rounded-[10px] px-2 text-xs"
          title={tip}
          data-waiting={!open && run.some(waits) ? "" : undefined}
        >
          <DragHandle handleRef={handleRef} name={`PR stack of ${run[0].label}`} />
          {flat ? (
            <span
              className="flex items-center text-muted-foreground"
              title={`PR stack · ${prCount} PRs`}
              data-stop={`rail:${id}`}
              /* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the flat rail has no fold, but it stays a key stop for p and m */
              tabIndex={0}
            >
              <Layers className="size-3.5" aria-label={`PR stack · ${prCount} PRs`} />
            </span>
          ) : (
            <CollapsibleTrigger
              data-stop={`rail:${id}`}
              className="flex items-center gap-1 text-muted-foreground select-none after:absolute after:inset-0 pointer-coarse:min-h-11"
              aria-label={[`PR stack · ${prCount} PRs`, tip].filter(Boolean).join(", ")}
              title={`PR stack · ${prCount} PRs`}
            >
              <Chevron open={open} />
              <Layers className="size-3.5" aria-hidden />
            </CollapsibleTrigger>
          )}
          {pinId && <PinnedMark id={pinId} className={ROW_BUTTON} />}
          {project && <ProjectColumn b={project} />}
          <span className="relative z-10 inline-flex flex-wrap items-center gap-y-1">
            {base && (
              <code className="rounded-[5px] bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                {base}
              </code>
            )}
            {mergedRows.length > 0 && (
              <PileButton
                merged
                tones={mergedRows.map(() => "var(--pr-merged)")}
                caption={[counted(mergedRows) || null, "merged"].filter(Boolean).join(" ")}
                tally={mergedTally.v + mergedTally.g > 0 ? <Tally tally={mergedTally} /> : undefined}
                label={`${open && mergedOpen ? "Hide" : "Show"} ${counted(mergedRows)} merged PRs`}
                expanded={open && mergedOpen}
                onClick={open ? () => toggle(`merged:${id}`) : showAll}
              />
            )}
            {openStops.slice(0, STOP_TIERS[STOP_TIERS.length - 1].cap).map(({ id: stopId, label, p, n, tally }, i) => (
              <span key={stopId} className={cn("items-center", STOP_TIERS.find((tier) => tier.cap > i)!.show)}>
                {(i > 0 || base || mergedRows.length > 0) && (
                  <span className="h-0.5 w-2" style={{ background: prTone(p) }} />
                )}
                <a
                  href={p?.url}
                  target="_blank"
                  rel="noreferrer"
                  title={n ? `${n} of ${total} · ${label}` : label}
                  className={cn(
                    "relative z-10 inline-flex items-center gap-1 rounded-full border bg-card px-1.5 py-px font-mono text-[11px] hover:underline",
                    p?.draft && "border-dashed",
                  )}
                  style={{ borderColor: prTone(p) }}
                  onContextMenu={(e) => p && pointerMenu.open(e, prMenu(p, projectPath))}
                >
                  <span className="size-1.5 rounded-full" style={{ background: prTone(p) }} />
                  {stopLabel(n, p?.n)}
                  <Tally tally={tally} />
                </a>
              </span>
            ))}
            {STOP_TIERS.map(({ cap, only }) => {
              const unseen = partial ? total - numbered : 0;
              const more = Math.max(0, openStops.length - cap) + unseen;
              if (more === 0) return null;
              const title = [
                ...openStops.slice(cap).map((s) => s.label),
                ...(unseen > 0 ? [`${unseen} PRs of this stack are not shown`] : []),
              ].join("\n");
              return (
                <span key={cap} className={cn("items-center", only)}>
                  <span className="h-0.5 w-2 bg-muted-foreground/40" />
                  <span
                    className="rounded-full border border-dashed border-muted-foreground/50 px-1.5 py-px font-mono text-[11px] text-muted-foreground"
                    title={title}
                  >
                    +{more}
                  </span>
                </span>
              );
            })}
          </span>
          <span className="relative z-10 ml-auto flex items-center gap-2">
            {hiddenCount > 0 && (
              <button
                type="button"
                className="rounded-full border border-dashed px-2 py-px text-[11px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
                aria-expanded={showOther}
                onClick={() => setShowOther(!showOther)}
              >
                {showOther ? "Hide " : "+"}
                {hiddenCount} other {hiddenCount === 1 ? "thread" : "threads"}
              </button>
            )}
            {number && <StackNumber number={number} prs={numberPrs} />}
            <span className="flex flex-none items-center gap-1.5">
              <RowMenu stop={`rail:${id}`} className={ROW_BUTTON} pin={rowPin("rail", pinId)}>
                {/** RowMenu counts its children, and StartItem renders null when no workflow fits. */}
                {start && fit.length > 0 && <StartItem point={start} project={projectPath} />}
              </RowMenu>
              <span className={END_SLOT} />
            </span>
          </span>
        </div>
        {view.length > 0 && (
          <ul className="m-0 list-none p-0 pb-1 pl-1 max-narrow:pl-0">
            <Presence items={view} keyOf={railKey}>
              {(item) => {
                const l = layout[view.indexOf(item)] ?? lastLines.current.get(railKey(item))!;
                const line = { y: 18, above: l.above, below: l.below };
                if (item.kind === "pile") {
                  const merged = item.what === "merged";
                  const count = counted(item.rows);
                  const first = item.rows[0].t.branch;
                  const chainKey = `branch:${id}:${first?.chain}`;
                  const indented = l.depth > 0;
                  return (
                    <RailLi
                      className={cn("relative flex min-h-9 items-center gap-1.5", !indented && "pl-6 max-narrow:pl-5")}
                      style={indented ? { paddingLeft: 24 + l.depth * 20 } : undefined}
                    >
                      {indented ? (
                        <BranchLines l={l} color={prTone(item.rows[0].t.prs[0])} y={18} />
                      ) : (
                        <RailNode {...line} color="var(--muted-foreground)" bare />
                      )}
                      <PileButton
                        rail
                        merged={merged}
                        tones={item.rows.map((r) => (merged ? "var(--pr-merged)" : prTone(r.stop.p)))}
                        caption={
                          item.what === "branch"
                            ? branchCaption(item.rows)
                            : [counted(item.rows) || null, item.what].filter(Boolean).join(" ")
                        }
                        label={
                          item.what === "branch"
                            ? `Show ${count} branch PRs on #${first!.parent}`
                            : `Show ${count} ${merged ? "merged" : "more"} PRs`
                        }
                        onClick={item.what === "branch" ? () => toggle(chainKey) : showAll}
                      />
                      <FoldMarks {...activity(item.rows.flatMap((r) => flatThreads(r.t)))} />
                    </RailLi>
                  );
                }
                const r = item.row;
                if (l.depth > 0) {
                  const { chain } = r.t.branch!;
                  const mates = chainRows(rows, chain);
                  const collapse = `Collapse ${sharedKey(mates) ?? "branch"}`;
                  return (
                    <RailLi className="relative" style={{ paddingLeft: 24 + l.depth * 20 }}>
                      <BranchLines l={l} color={prTone(r.t.prs[0])} y={18} />
                      <span className="absolute inset-y-0" style={{ left: l.depth * 20 }}>
                        <RailNode
                          y={18}
                          above={false}
                          below={false}
                          color={prTone(r.t.prs[0])}
                          n={r.t.branch?.pos ?? r.n}
                          held={r.t.held && "ring"}
                          {...(mates.length > 1 && {
                            onClick: () => toggle(`branch:${id}:${chain}`),
                            label: collapse,
                            title: collapse,
                          })}
                        />
                      </span>
                      <ul className="m-0 list-none p-0">
                        <ThreadRow
                          t={r.t}
                          chip={r.chip}
                          inStack
                          stackNumber={numbers.has(r.t.id) ? r.t.branch!.number : undefined}
                          stackPrs={numbers.has(r.t.id) ? chainPrs(allRows, chain) : undefined}
                        />
                      </ul>
                    </RailLi>
                  );
                }
                return (
                  <RailLi className="relative pl-6 max-narrow:pl-5">
                    <RailNode
                      {...line}
                      color={prTone(r.stop.p)}
                      n={r.n}
                      merged={isMergedRow(r)}
                      held={r.t.held && "faded"}
                      {...(isMergedRow(r)
                        ? { onClick: () => toggle(`merged:${id}`), label: "Collapse merged PRs" }
                        : {
                            onClick: () => toggle(`rail:${id}`),
                            label: open ? "Collapse PR stack" : "Expand PR stack",
                          })}
                    />
                    <ul className="m-0 list-none p-0">
                      <ThreadRow t={r.t} chip={r.chip} inStack />
                    </ul>
                  </RailLi>
                );
              }}
            </Presence>
          </ul>
        )}
      </li>
    </Collapsible>
  );
  return <Sortable sort={sort}>{render}</Sortable>;
}, sameProps);

/** A flat-list item: a section header, a thread row or a PR stack. */
const FlatRow = memo(function FlatRow({
  i,
  corners,
  section,
  closed,
  toggle,
  fold,
  toggleSection,
}: {
  i: FlatItem;
  /** The classes of the row edge: rounded where the project edge ends. */
  corners: string;
  section: SectionPath | null;
  toggleSection: (key: string) => void;
} & Fold) {
  const lists = useContext(Lists);
  /** The section list that holds the unit, or the whole flat list when ungrouped. */
  const list = listOf(lists, i.id);
  if (i.kind === "thread")
    return (
      <Section value={section}>
        <NodeRow
          t={i.t}
          chip={i.t.key ?? undefined}
          project={i.project.kind === "project" ? i.project : undefined}
          corners={corners}
          review={i.review}
          sort={sortOf(lists, list, i.id, i.t.title || i.t.id)}
        />
      </Section>
    );
  if (i.kind === "stack")
    return (
      <Section value={section}>
        <StackRail
          run={i.run}
          project={i.project.kind === "project" ? i.project : undefined}
          flat
          closed={closed}
          toggle={toggle}
          fold={fold}
          sort={sortOf(lists, list, i.id, `PR stack of ${i.run[0].label}`)}
          pinId={i.unit}
        />
      </Section>
    );
  return (
    <MotionHook>
      {(ref) => (
        <li ref={ref} data-vt={vtName("sec", i.key)}>
          <button
            type="button"
            aria-expanded={i.open}
            data-stop={`sec:${i.key}`}
            onClick={() => toggleSection(i.key)}
            className={cn(SUB_HEADER, i.of.length > 1 && "pl-6")}
          >
            <Chevron open={i.open} />
            {i.label}
            <span className="font-normal tabular-nums">{i.count}</span>
            {!i.open && <FoldMarks asks={i.asks} busy={i.busy} turns={i.turns} />}
          </button>
        </li>
      )}
    </MotionHook>
  );
}, sameProps);

/** What the flat list gives to `reveal`: scroll so that the unit that holds a thread is mounted and centered. */
type FlatWindow = { revealThread: (threadId: string, at?: string) => void };

/** The spacer for the unmounted rows of the flat list. It is a sibling of the rows, so native scroll anchoring holds. */
const Gap = ({ height }: { height: number }) => <li aria-hidden data-window-gap style={{ height }} />;

/** The flat list of `items`: only the rows near the viewport, and the focused and revealed ones, are mounted. */
function WindowedFlat({
  items,
  list,
  scroller,
  ref,
  children,
}: {
  items: FlatItem[];
  list: HTMLElement | null;
  scroller: RefObject<HTMLElement | null>;
  ref: Ref<FlatWindow>;
  children: (item: FlatItem) => ReactNode;
}) {
  const entries = usePresence(items, (i) => i.id);
  const { render, gaps, scrollTo } = useWindow({ scroller, list, keys: entries.map((e) => e.key) });
  useImperativeHandle(
    ref,
    () => ({
      revealThread: (threadId, at) => {
        const unit = flatItemOf(items, threadId, at);
        if (unit) scrollTo(unit);
      },
    }),
    [items, scrollTo],
  );
  return (
    <>
      {render.map(({ index, key }, k) => (
        <Fragment key={key}>
          {gaps[k] > 0 && <Gap height={gaps[k]} />}
          <PhaseContext value={entries[index].phase}>{children(entries[index].item)}</PhaseContext>
        </Fragment>
      ))}
      {gaps[render.length] > 0 && <Gap height={gaps[render.length]} />}
    </>
  );
}

/** A project as one block of the shared list: a one-line header, then its groups. */
const ProjectBlock = memo(function ProjectBlock({ b, closed, toggle, fold }: { b: Group } & Fold) {
  const open = !closed.has(b.id);
  const inner = foldIds(b);
  const lists = useContext(Lists);
  const matched = useContext(Matched);
  const reviewsTip = b.kind === "review" ? headerTip(groupTime([b], matched)) : undefined;
  const fallback = b.kind === "review" || b.kind === "no-project";
  const color = fallback || b.kind === "loose" ? "var(--border)" : projectHex(b.label);
  if (b.kind === "loose") {
    const one = folded(b);
    const sort = sortOf(lists, PROJECTS, b.id, one ? one.title || one.id : `PR stack of ${b.groups[0].label}`);
    return (
      <li className="border-l-[3px] px-1 py-1" style={{ borderLeftColor: color }}>
        <ul className="m-0 list-none p-0">
          {one ? (
            <NodeRow t={one} chip={one.key ?? undefined} sort={sort} />
          ) : (
            <StackRail run={b.groups} closed={closed} toggle={toggle} fold={fold} sort={sort} pinId={b.id} />
          )}
        </ul>
      </li>
    );
  }
  const render = (ref: RefFn, handleRef?: RefFn) => (
    <li ref={ref} className="border-l-[3px] not-last:border-b" style={{ borderLeftColor: color }}>
      <Collapsible asChild open={open} onOpenChange={() => toggle(b.id)}>
        <div>
          <div
            className="group/row sticky top-0 z-20 flex h-8 min-w-0 items-center gap-1.5 bg-card pr-3 pl-2 pointer-coarse:h-auto pointer-coarse:min-h-8"
            title={reviewsTip}
            data-waiting={!open && waits(b) ? "" : undefined}
          >
            <DragHandle handleRef={handleRef} name={b.label} />
            <CollapsibleTrigger
              data-stop={b.id}
              className="flex min-w-0 items-center gap-1.5 select-none after:absolute after:inset-0"
            >
              <Chevron open={open} />
              {b.kind === "review" && <Eye className="size-3.5 flex-none text-review" aria-hidden />}
              {!fallback && <ProjectIcon name={b.label} id={groupProject(b)?.id} />}
              <span className="min-w-0 truncate text-[13px] font-semibold" title={b.repo ?? b.label}>
                {b.label}
              </span>
              <HeadNote parts={[b.repo !== b.label && b.repo, !open && closedText(allThreads(b)), reviewsTip]} />
            </CollapsibleTrigger>
            {b.linear?.url && (
              <a
                href={b.linear.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${b.label} in Linear`}
                title="Open in Linear"
                className={OPEN_LINK}
              >
                <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
            <PinnedMark id={b.id} className={ROW_BUTTON} />
            {b.linear && (
              <span className="flex-none text-[11px] font-normal text-muted-foreground tabular-nums">
                {matchedThreads(b, matched).length}
              </span>
            )}
            {!open && <ClosedSummary b={b} />}
            <span className="relative z-10 ml-auto flex flex-none items-center gap-1.5">
              <RowMenu stop={b.id} className={ROW_BUTTON} pin={rowPin("header", b.id)}>
                {inner.length > 0 && <FoldAllItem inner={inner} self={b.id} closed={closed} fold={fold} />}
                {b.linear?.url && <LinearItems href={b.linear.url} />}
              </RowMenu>
              <span className={END_SLOT} />
            </span>
          </div>
          <div className="min-w-0 px-1 pb-1">
            <CollapsibleContent asChild>
              <ul className="m-0 list-none p-0">
                <Groups b={b} closed={closed} toggle={toggle} fold={fold} />
              </ul>
            </CollapsibleContent>
          </div>
        </div>
      </Collapsible>
    </li>
  );
  return (
    <RowProject value={b.path}>
      <Sortable sort={sortOf(lists, PROJECTS, b.id, b.label)}>{render}</Sortable>
    </RowProject>
  );
}, sameProps);

/** The page keys as one bar over the page while the user holds the hold key. */
const HoldLegend = () => (
  <div
    aria-hidden
    data-hint="legend"
    className="key-hint right-4 bottom-4 left-4 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-popover/95 px-3 py-2 text-[11px] text-muted-foreground shadow-md backdrop-blur"
  >
    {PAGE_KEYS.map(([keys, action]) => (
      <span key={action} className="flex items-center gap-1">
        <Kbd>{keys}</Kbd> {action}
      </span>
    ))}
  </div>
);

/** The meaning of each status icon. */
const Legend = () => (
  <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 text-xs">
    {LEGEND.map(([status, phrase, meaning]) => (
      <Fragment key={phrase}>
        <dt className="flex items-center gap-1.5 font-medium text-foreground">
          <LegendIcon status={status} phrase={phrase} />
          {phrase}
        </dt>
        <dd className="m-0 text-muted-foreground">{meaning}</dd>
      </Fragment>
    ))}
  </dl>
);

/** Set while a drag runs. */
const drag = { on: false };

/** Counts the started transitions, so the end of an older one does not clear the names of a newer one. */
let transitions = 0;

/**
 * Runs a push's `change` as a View Transition, so the rows slide. Only the rows that change place, enter or leave get a
 * name, and only during the transition. Runs `change` at once when a transition cannot or must not play.
 */
const transition = (change: () => void, diff: OrderDiff) => {
  const skip = vtSkip(diff);
  if (
    !skip ||
    !document.startViewTransition ||
    drag.on ||
    document.hidden ||
    /** A transition freezes the page as a snapshot, so an open popover, menu or dialog would stop responding. */
    document.querySelector("[data-radix-popper-content-wrapper], [role=dialog], [role=alertdialog]") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return change();
  clearNames(document);
  nameRows(document, skip);
  const id = ++transitions;
  const done = () => id === transitions && clearNames(document);
  const started = document.startViewTransition(() => {
    flushSync(change);
    nameRows(document, skip);
  });
  /** A skipped transition rejects ready; nothing needs to handle it. */
  started.ready.catch(() => {});
  started.finished.then(done, done);
};

const ResetButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button variant="outline" size="sm" onClick={onClick}>
    {label}
  </Button>
);

/** The empty main list. "match": the view matches no thread, and a button opens "All". "none": the tree has no thread. */
const EmptyList = ({
  kind,
  view,
  showAll,
  clearFilter,
}: {
  kind: "match" | "none";
  view: string;
  showAll?: () => void;
  clearFilter?: () => void;
}) => (
  <IconState
    icon={<Inbox className="size-6" aria-hidden />}
    action={
      kind === "match" && (showAll || clearFilter) ? (
        <div className="flex gap-2">
          {clearFilter && <ResetButton label="Clear filter" onClick={clearFilter} />}
          {showAll && <ResetButton label="Show all threads" onClick={showAll} />}
        </div>
      ) : undefined
    }
    className="min-h-[60vh] flex-1 justify-center"
  >
    <span className="font-medium text-foreground">
      {kind === "match" ? `No threads match ${view}` : "No active threads"}
    </span>
    {kind === "none" && <span>Threads you start in T3 show here</span>}
  </IconState>
);

type SettledItem = { project: Group; t: ThreadNode };
type SettledPage = { items: SettledItem[]; next: string | null; total: number };
const SETTLED_PAGE = 50;

/**
 * The settled threads, newest settle first, loaded a page at a time as the sentinel nears the view.
 * A new `signature` refetches the loaded rows in one request.
 */
function SettledList({ signature, scrollRoot }: { signature: string; scrollRoot: RefObject<HTMLDivElement | null> }) {
  const [items, setItems] = useState<SettledItem[]>([]);
  /** Undefined until the first page lands; null on the last page. */
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  /** Tags each request; a response that is not the latest is dropped. */
  const seq = useRef(0);
  const loaded = useRef(0);
  const sentinel = useRef<HTMLLIElement>(null);
  const fetchInto = useCallback((url: string, mode: "append" | "replace") => {
    const id = ++seq.current;
    setLoading(true);
    fetch(url)
      .then((r) => r.json() as Promise<SettledPage>)
      .then(
        (p) => {
          if (id !== seq.current) return;
          setItems((cur) =>
            mode === "replace" ? p.items : [...cur, ...p.items.filter((i) => !cur.some((c) => c.t.id === i.t.id))],
          );
          setNext(p.next);
          setTotal(p.total);
          setLoading(false);
        },
        () => {
          if (id !== seq.current) return;
          if (mode === "append") setNext(undefined);
          setLoading(false);
        },
      );
  }, []);
  useEffect(() => {
    loaded.current = items.length;
  });
  useEffect(() => {
    fetchInto(`/settled?limit=${Math.max(SETTLED_PAGE, loaded.current)}`, "replace");
    /* oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new signature is the trigger, though the body does not read it */
  }, [signature, fetchInto]);
  /** Each change of `next` or `loading` makes a new observer, which reports at once, so a sentinel still in view loads the next page. */
  useEffect(() => {
    if (typeof next !== "string" || loading || !sentinel.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) fetchInto(`/settled?after=${encodeURIComponent(next)}&limit=${SETTLED_PAGE}`, "append");
      },
      { root: scrollRoot.current, rootMargin: "600px" },
    );
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [next, loading, fetchInto, scrollRoot]);
  return (
    <Card className="mt-3 gap-0 overflow-clip rounded-[12px] px-2 py-0 shadow-none">
      <h2 className="flex h-7 items-center gap-2 px-2 text-xs font-semibold text-muted-foreground">
        Settled
        <span className="font-normal tabular-nums">{total}</span>
      </h2>
      {next !== undefined && total === 0 && (
        <p className="px-2 pb-2 text-sm text-muted-foreground">No settled threads.</p>
      )}
      <ul aria-busy={loading} className="m-0 list-none p-1">
        {items.map(({ project, t }) => (
          <ThreadRow key={t.id} t={t} chip={t.key ?? undefined} project={project} />
        ))}
        {typeof next === "string" && <li ref={sentinel} aria-hidden className="h-px" />}
        {loading &&
          [0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="my-px">
              <Skeleton className="h-9 rounded-[8px] motion-reduce:animate-none" />
            </li>
          ))}
      </ul>
    </Card>
  );
}

migrateView({ load, save, forget });
migrateDisplay({ load, save, forget });

const liveTree = treeStore();

function App() {
  const tree = useTree(liveTree);
  /** Set while the stream is down: the time of the last push, null before the first. */
  const [lost, setLost] = useState<{ last: string | null } | null>(null);
  const reconnect = useRef(() => {});
  const [settled, setSettled] = usePref(SETTLED_KEY, flag(false));
  const [rules, setRules] = usePref(RULES_KEY, ruleList());
  const rulesQuery = rulesParam(rules);
  const [projectNames, setProjectNames] = usePref(PROJECT_NAMES_KEY, flag(true));
  const [projectEdges, setProjectEdges] = usePref(PROJECT_EDGES_KEY, flag(true));
  const [statusText, setStatusText] = usePref(STATUS_TEXT_KEY, flag(true));
  const [keyHints, setKeyHints] = usePref(KEY_HINTS_KEY, flag(true));
  const [findEnterShows, setFindEnterShows] = usePref(FIND_ENTER_SHOWS_KEY, flag(false));
  const [viewPref, setViewPref] = usePref(VIEW_KEY, activeView());
  /** `null` until the first load of the saved views succeeds. */
  const [savedViews, setSaved] = useState<SavedView[] | null>(null);
  const savedRef = useRef(savedViews);
  useEffect(() => {
    savedRef.current = savedViews;
  });
  const views = useMemo(() => [...BUILT_IN_VIEWS, ...(savedViews ?? [])], [savedViews]);
  const viewShown = shownView(viewPref, savedViews);
  if (savedViews && viewShown.pref !== viewPref) setViewPref(viewShown.pref);
  const { view: currentView, conditions } = useMemo(() => resolveView(viewShown.pref, views), [viewShown.pref, views]);
  const [viewToast, setViewToast] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  const toastSeq = useRef(0);
  const say = useCallback(
    (text: string, undo?: () => void) => setViewToast({ id: ++toastSeq.current, text, undo }),
    [],
  );
  const onSent = (delivery: Delivery) => {
    if (delivery === "answered") say("Your message answered the question.");
  };
  const [nameDialog, setNameDialog] = useState<{ rename?: View } | null>(null);
  const [viewList, setViewList] = useState(false);
  /** The Filter menu is open, and the item that takes focus. */
  const [filterOpen, setFilterOpen] = useState<{ at: "search" | "display" } | null>(null);
  const [displayOpen, setDisplayOpen] = useState(false);
  /** A failed first load tries again every 5 s: until a load works, no view can be written or edited. */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let told = false;
    const tryLoad = () =>
      void fetchViews().then((list) => {
        if (list) return setSaved(list);
        if (!told) say("Saved views did not load. Trying again…");
        told = true;
        timer = setTimeout(tryLoad, 5000);
      });
    tryLoad();
    return () => clearTimeout(timer);
  }, [say]);
  const [theme, setTheme] = usePref(THEME_KEY, oneOf(THEMES, "system"));
  const [sortBy, setSortBy] = usePref(SORT_KEY, oneOf<SortBy>(["manual", "updated"], "manual"));
  const [groupChoice, setGroupChoice] = usePref(
    GROUP_BY_KEY,
    oneOf<GroupChoice>(["none", "t3", "linear", ...GROUP_FACETS], "none"),
  );
  const [savedSubgroup, setSavedSubgroup] = usePref(
    SUBGROUP_BY_KEY,
    oneOf<SubgroupBy>(["off", ...GROUP_FACETS], "off"),
  );
  const now = useNow();
  const [shown, setShown] = useState(() => new Set<string>());
  const [closed, setClosed] = usePref(CLOSED_KEY, idSet());
  const [pins, setPins] = usePref(PINS_KEY, idSet());
  const [shutSections, setShutSections] = usePref(
    SECTIONS_KEY,
    idSet(["status:idle", "status:snoozed", "status:done"]),
  );
  const [clis, setClis] = useState<Offered | null>(null);
  const [cli, setCli] = useState<ModelPick | null | undefined>(undefined);
  const [catchUpOn, setCatchUpOn] = useState<boolean>();
  const [t3cli, setT3cli] = useState<CliStatus | null>(null);
  const [sendTo, setSendTo] = useState({ id: "", open: false });
  /** The scope id of the open PR graph: `all`, `project:<id>`, `map:<key>` or `lineage:<id>`. */
  const [graphScope, setGraphScope] = useState<string | null>(null);
  /** The thread of the group head that opened the PR graph, whose card takes focus. */
  const [graphFrom, setGraphFrom] = useState<string | null>(null);
  const openGraphFrom = useCallback((scope: string, from?: string) => {
    setGraphFrom(from ?? null);
    setGraphScope(scope);
  }, []);
  const [wfStart, setWfStart] = useState<{ req: StartRequest | null; open: boolean }>({ req: null, open: false });
  const [wfStarted, setWfStarted] = useState<{ name: string; runId: string } | null>(null);
  const [orders, setOrders] = useState(() => parseOrders(load(ORDER_KEY)));
  const [linearOrders, setLinearOrders] = useState(() => parseOrders(load(ORDER_LINEAR_KEY)));
  const [skip, setSkip] = usePref(SKIP_KEY, SKIP);
  const [doneOpen, setDoneOpen] = useState(false);
  const [undoIds, setUndoIds] = useState<string[] | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  /** The key list, and the place it opened in. */
  const [keyList, setKeyList] = useState<{ open: boolean; here: KeyPlace }>({ open: false, here: "page" });
  const [triage, setTriage] = useState(false);
  const triageRef = useRef(triage);
  /** The page setting wins over the server's `.env` config. */
  const [linearSet, setLinearSet] = useState<Tree["linear"]>(() => {
    try {
      const v = JSON.parse(load(LINEAR_KEY) ?? "null") as { workspace?: string; teams?: string } | null;
      return v && parseLinear(v.workspace, v.teams);
    } catch {
      return null;
    }
  });
  const linear = linearSet ?? tree?.linear ?? null;
  const [labels, setLabelsState] = useState(() => parseLabels(load(LABELS_KEY) ?? ""));
  const labelsParam = labels.join(",");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [tokenOpen, setTokenOpen] = useState(false);
  const [linearOpen, setLinearOpen] = useState(false);
  /** A tree for T3 project and Linear project, the flat list for None and the facets. */
  const isTree = groupChoice === "t3" || groupChoice === "linear";
  const layout: Layout = isTree ? "tree" : "flat";
  const subgroupBy = subgroupOf(groupChoice, savedSubgroup);
  const groupBy: GroupBy = isTree ? "none" : groupChoice;
  /** Latches on the first open of the Filter menu, so the Linear project values load once for the page load. */
  const [menuOpened, setMenuOpened] = useState(false);
  /** Linear grouping is on unless the server holds no key; the T3 tree shows then, and the saved choice stays. */
  const { data: linearData, tree: linearOn } = linearParams({
    group: groupChoice,
    conditions,
    linearKey: tree?.linearKey,
    menuOpened,
  });
  const update = useUpdate();
  const openSettings = useCallback(() => {
    setTokenOpen(false);
    setLinearOpen(false);
    setSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    setLinearOpen(false);
  }, []);
  const setLinear = (workspace: string, teams: string) => {
    const next = parseLinear(workspace, teams);
    setLinearSet(next);
    if (next) save(LINEAR_KEY, JSON.stringify({ workspace: next.workspace, teams: next.teams.join(",") }));
    else forget(LINEAR_KEY);
  };
  const setLabels = (s: string) => {
    const next = parseLabels(s);
    setLabelsState(next);
    if (next.length) save(LABELS_KEY, next.join(","));
    else forget(LABELS_KEY);
  };
  const [freeze, setFreeze] = useState<Freeze>();
  const runs = tree?.runs ?? [];
  const queue = openNextQueue(tree?.projects ?? [], runs);
  const target = nextTarget(queue, seen);
  const openQueued = (t: ThreadNode | RunItem) => {
    setSeen(remember(queue, seen, t));
    /** The desktop window hands a new-window open to the system browser. */
    if (isRun(t)) window.open(t.href, "_blank", "noopener");
    else location.assign(t.href);
  };
  const openNext = () => target && openQueued(target);
  const openNextRef = useRef(openNext);
  const openThread = (id: string) => {
    const t = queue.find((q) => q.id === id);
    if (t) openQueued(t);
  };
  const openThreadRef = useRef(openThread);
  const settingsOpenRef = useRef(settingsOpen);
  useEffect(() => {
    openNextRef.current = openNext;
    openThreadRef.current = openThread;
    settingsOpenRef.current = settingsOpen;
    triageRef.current = triage;
  });

  useDesktopSync({ tree, queue, target, linear, catchUpOn, openNext, openThread, openSettings });

  useEffect(() => {
    const n = tree ? needsYouThreads(tree.projects, tree.runs ?? []).length : 0;
    document.title = tabTitle(n);
    iconLink.href = favicon(appIcon, n);
  }, [tree]);

  const loadModels = useCallback(() => {
    fetch("/models")
      .then((r) => r.json() as Promise<Offered>)
      .then(setClis, () => setClis([]));
  }, []);
  /** The pick lives in the server file. A pick that an older page saved in `localStorage` moves there once. */
  useEffect(() => {
    fetch("/model-pick")
      .then((r) => r.json() as Promise<{ pick: ModelPick | null; catchUp: boolean }>)
      .then(
        async (saved) => {
          const old = load(CLI_KEY) as ModelPick | null;
          const savedCatchUp = !saved.pick && old ? await putPick({ pick: old }) : saved.catchUp;
          if (savedCatchUp !== null) forget(CLI_KEY);
          setCli(saved.pick ?? old ?? null);
          setCatchUpOn(savedCatchUp ?? saved.catchUp);
        },
        () => setCatchUpOn(false),
      );
  }, []);
  useEffect(() => {
    loadModels();
    fetch("/t3/cli")
      .then((r) => r.json() as Promise<CliStatus>)
      .then(setT3cli, () => setT3cli(null));
  }, [loadModels]);

  useKeyHints(keyHints);

  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    apply();
    if (theme !== "system") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  const listRef = useRef<HTMLDivElement>(null);
  /** The `<ul>` of the rows, which the flat list windows. */
  const [flatList, setFlatList] = useState<HTMLUListElement | null>(null);
  const flatWindow = useRef<FlatWindow | null>(null);
  useOpenerFocus(listRef);
  useScrollHold(listRef);
  /** The stop under the mouse, which the row keys act on until focus moves. */
  const [hover] = useState(() => hoverTarget<Element>((el, on) => el.toggleAttribute("data-key-target", on)));
  /** The thread or header stop that has focus, and its index in the stop list. */
  const last = useRef<{ id: string; index: number } | null>(null);
  /** Moves focus to the header of fold `id` when focus is inside the fold, before the fold closes. True when it moved. */
  const holdFocus = useCallback((id: string) => {
    const root = listRef.current;
    const active = document.activeElement;
    const header = root?.querySelector<HTMLElement>(`[data-stop="${CSS.escape(id)}"]`);
    if (!root || !header || !active || active === header) return false;
    let inside = !!header.closest("[data-slot=collapsible]")?.contains(active);
    if (id.startsWith("sec:")) {
      /** Rows under a subsection of the section count as inside it. */
      const next = [...root.querySelectorAll('[data-stop^="sec:"]')].find(
        (h) =>
          header.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING &&
          !h.getAttribute("data-stop")!.startsWith(`${id}/`),
      );
      inside =
        !!(header.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        !(next && next.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
    }
    if (inside) header.focus({ preventScroll: true });
    return inside;
  }, []);
  /** The folds as of the last render, for the callbacks that must stay the same function. */
  const foldRef = useRef({ closed, shutSections });
  useEffect(() => {
    foldRef.current = { closed, shutSections };
  });
  const toggle = useCallback(
    (id: string) => {
      if (!foldRef.current.closed.has(id)) holdFocus(id);
      setClosed((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      });
    },
    [holdFocus, setClosed],
  );
  const toggleSection = useCallback(
    (key: string, stop = `sec:${key}`) => {
      if (!foldRef.current.shutSections.has(key)) {
        /** One value key shuts the subsection of every node, so focus leaves each header that it closes. */
        if (stop.startsWith("sub:")) {
          for (const h of listRef.current?.querySelectorAll<HTMLElement>('[data-stop^="sub:"]') ?? [])
            if (h.dataset.stop!.endsWith(`/${key}`) && holdFocus(h.dataset.stop!)) break;
        } else holdFocus(stop);
      }
      setShutSections((prev) => {
        const n = new Set(prev);
        if (n.has(key)) n.delete(key);
        else n.add(key);
        return n;
      });
    },
    [holdFocus, setShutSections],
  );
  const fold = useCallback(
    (ids: string[], shut: boolean) => {
      if (shut) for (const id of ids) if (holdFocus(id)) break;
      const change = (prev: Set<string>, keys: string[]) => {
        const n = new Set(prev);
        for (const key of keys) {
          if (shut) n.add(key);
          else n.delete(key);
        }
        return n;
      };
      setClosed((prev) => change(prev, ids));
    },
    [holdFocus, setClosed],
  );
  const foldApi = useMemo(() => ({ closed, toggle, fold }), [closed, toggle, fold]);

  const toggleDetails = useCallback(
    (id: string) =>
      setShown((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    [],
  );
  const showDetails = useCallback((id: string) => setShown((s) => new Set(s).add(id)), []);
  const details = useMemo(
    () => ({ open: shown, toggle: toggleDetails, show: showDetails }),
    [shown, toggleDetails, showDetails],
  );
  const togglePin = useCallback(
    (id: string) =>
      setPins((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [setPins],
  );
  const pinApi = useMemo(() => ({ pins, toggle: togglePin }), [pins, togglePin]);
  const sendToApi = useMemo(() => ({ t3cli, open: (id: string) => setSendTo({ id, open: true }) }), [t3cli]);
  const workflows = tree?.workflows;
  const workflowStarter = useMemo(
    () => ({ workflows: workflows ?? [], t3cli, open: (req: StartRequest) => setWfStart({ req, open: true }) }),
    [workflows, t3cli],
  );
  const pick = effectivePick(clis, cli);
  const pickCli = (c: ModelPick) => (
    setCli(c),
    void putPick({ pick: c }).then((on) => on !== null && setCatchUpOn(on))
  );
  const setCatchUp = (on: boolean) => {
    const body = switchBody(on, cli, pick, clis ?? []);
    if (body.pick) setCli(body.pick);
    void putPick(body).then((saved) => saved !== null && setCatchUpOn(saved));
  };
  const live = new Map((tree?.projects ?? []).flatMap(allThreads).map((t) => [t.id, t]));
  /** Threads and run items, for Triage. Skip and Send use `live`, which holds threads only. */
  const triageLive = new Map<string, ThreadNode | RunItem>([...live, ...runs.map((r) => [r.id, r] as const)]);
  const keptSkip = tree ? pruneSkip(skip, live, tree.conn) : skip;
  if (keptSkip !== skip) setSkip(keptSkip);
  const lookDone = looksDone(tree?.projects ?? [], { skip, now });
  const lookDoneButton = <LooksDoneButton count={lookDone.length} onOpen={() => setDoneOpen(true)} />;
  /** Opens the folds on the way to the row of thread `id`, stores them, then scrolls to the row and flashes it. */
  const reveal = (id: string): Promise<boolean> => {
    const keys =
      layout === "tree" ? [] : sectionHolding(flatten(view.projects), groupBy, subgroupBy, view.matched, labels, id);
    flushSync(() => {
      if (layout === "tree") {
        fold(pathFolds(full.projects, id), false);
        const sub = view.subs ? subHolding(view.subs, id) : null;
        if (sub && shutSections.has(sub)) toggleSection(sub);
      } else {
        fold(pathFolds(full.projects, id, false), false);
        for (const key of keys) if (shutSections.has(key)) toggleSection(key);
      }
    });
    if (layout === "flat")
      return new Promise((done) =>
        requestAnimationFrame(() => {
          flatWindow.current?.revealThread(id, keys.at(-1));
          /** The next frame mounts the row, the one after measures it, and the third finds it for `revealRow`. */
          requestAnimationFrame(() => requestAnimationFrame(() => done(revealRow(id))));
        }),
      );
    return new Promise((done) => requestAnimationFrame(() => done(revealRow(id))));
  };
  const counts = countHeader(tree?.projects ?? [], runs);
  const needsTip = needsYouTip(counts);
  const connecting = !tree || tree.conn === "connecting";
  const cfg: Cfg = {
    orders: isLinear(tree?.projects ?? []) ? linearOrders : orders,
    conditions,
    shutSections,
    sortBy,
    layout,
    groupBy,
    subgroupBy,
    labels,
    pins,
    freeze,
  };
  const { full, view } = liveTree.view(cfg);
  const subsApi = { subs: view.subs ?? NO_SUBS, toggle: toggleSection };
  const modified = viewShown.pref.tweaks.length > 0;
  const clearTweaks = () => setViewPref({ id: currentView.id, tweaks: [] });
  const isSavedView = BUILT_IN_VIEWS.every((w) => w.id !== currentView.id);
  /** Replaces the saved list. Nothing is written before the first load, so a partial list never replaces the stored one. */
  const writeViews = async (next: SavedView[], after?: () => void) => {
    /** The latest list, not the one of the render that made this callback. */
    const prev = savedRef.current;
    if (!prev) return;
    setSaved(next);
    const r = await postViews(next);
    if (r.ok) after?.();
    else {
      setSaved(prev);
      say(`Could not save views: ${r.err.error}`);
    }
    const fresh = await fetchViews();
    if (fresh) setSaved(fresh);
  };
  const openView = (id: string) => setViewPref({ id, tweaks: [] });
  const saveCurrent = () =>
    void writeViews(saveView(savedViews ?? [], currentView.id, conditions), () => openView(currentView.id));
  const saveAsNew = (name: string) => {
    const r = addView(savedViews ?? [], name, conditions);
    void writeViews(r.views, () => openView(r.id));
  };
  const deleteView = (id: string) => {
    const { views: next, removed } = removeView(savedViews ?? [], id);
    const wasActive = currentView.id === id;
    if (wasActive) setViewPref(ALL);
    void writeViews(next);
    say(
      `Deleted “${removed.view.name}” ·`,
      /** The toast closes at once, so a second click cannot restore the view twice. */
      () => {
        setViewToast(null);
        void writeViews(restoreView(savedRef.current ?? [], removed), () => wasActive && openView(id));
      },
    );
  };
  const filter: FilterModel = {
    active: viewShown.pref,
    view: currentView,
    conditions,
    projects: full.projects,
    labels,
    rules,
    linearKey: tree?.linearKey,
    edit: (facet, c, keys) => {
      if (!viewShown.pending) setViewPref(setCondition(viewShown.pref, currentView, facet, c, keys));
    },
    opened: () => setMenuOpened(true),
  };
  /** The Find list is built while Find is open. The closing dialog keeps the last one. */
  const [found, setFound] = useState<{
    all: Group[];
    shown: Group[];
    list: ReturnType<typeof hits>;
    inView: Set<string>;
  }>();
  if (findOpen && (found?.all !== full.projects || found.shown !== view.projects))
    setFound({
      all: full.projects,
      shown: view.projects,
      list: hits(full.projects),
      inView: new Set(view.projects.flatMap(allThreads).map((t) => t.id)),
    });
  const facts = useMemo(() => flatFacts(view.flat ?? []), [view.flat]);
  const latest = useRef({
    full,
    view,
    projects: tree?.projects ?? [],
    connecting,
    t3cli,
    looksDone: lookDone.length,
    live,
    views,
    viewId: currentView.id,
    canSave: modified && !!savedViews,
    isSaved: isSavedView,
    openView,
    saveCurrent,
  });
  useEffect(() => {
    latest.current = {
      full,
      view,
      projects: tree?.projects ?? [],
      connecting,
      t3cli,
      looksDone: lookDone.length,
      live,
      views,
      viewId: currentView.id,
      canSave: modified && !!savedViews,
      isSaved: isSavedView,
      openView,
      saveCurrent,
    };
  });
  /** A thread that left the Settled list: revealed and focused once its row is in the tree. */
  const pendingReveal = useRef<string | null>(null);
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  const stableReveal = useCallback((id: string) => revealRef.current(id), []);
  const [settles] = useState(() => {
    const show = () => {
      const id = pendingReveal.current;
      if (!id || !latest.current.live.has(id)) return;
      pendingReveal.current = null;
      requestAnimationFrame(
        () =>
          void revealRef
            .current(id)
            .then(
              (ok) =>
                ok &&
                listRef.current
                  ?.querySelector<HTMLElement>(`[data-stop="${CSS.escape(id)}"]`)
                  ?.focus({ preventScroll: true }),
            ),
      );
    };
    return {
      settled: (id: string) => setUndoIds((u) => (u?.includes(id) ? u : [...(u ?? []), id])),
      unsettled: (id: string) => {
        pendingReveal.current = id;
        show();
      },
      show,
    };
  });
  useEffect(() => {
    if (tree) settles.show();
  }, [tree, settles]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      const field = !!el?.closest("input, textarea, [contenteditable]:not([contenteditable=false])");
      const picked = hover.target(document.activeElement, field);
      /** A hovered row that left or went inert gives no target. */
      const active = picked?.isConnected && !picked.closest("[inert]") ? picked : document.activeElement;
      const focusStop: KeyContext["stop"] = active?.matches("[data-stop]")
        ? active.closest(".thread-row")
          ? "thread"
          : "header"
        : null;
      const overlay: KeyContext["overlay"] = document.querySelector("[data-key-list]")
        ? "keys"
        : document.querySelector("[data-find]")
          ? "find"
          : document.querySelector("[data-pr-graph]")
            ? "graph"
            : document.querySelector("[role=dialog]:not([data-triage-drawer]), [role=alertdialog]")
              ? "dialog"
              : document.querySelector("[role=menu], [role=listbox]")
                ? "menu"
                : null;
      const action = pageKey(e, {
        stop: focusStop,
        mac: MAC,
        toast: !!document.querySelector("[data-undo-settle]"),
        /** The empty Find input is no field for `?`: a query never starts with it. */
        field: field && !(e.key === "?" && el instanceof HTMLInputElement && !el.value && el.closest("[data-find]")),
        panel: settingsOpenRef.current,
        overlay,
        modified: latest.current.canSave,
      });
      /** Cmd+S and Cmd+Shift+S keep the browser default in Triage, because they never reach a branch below. */
      if (action === null || (triageRef.current && action !== "find" && action !== "undo" && action !== "keys")) return;
      if (action === "keys") {
        e.preventDefault();
        setKeyList((k) =>
          overlay === "keys"
            ? { ...k, open: false }
            : { open: true, here: keyPlace({ overlay, triage: triageRef.current, stop: focusStop }) },
        );
      } else if (action === "find") {
        e.preventDefault();
        setFindOpen((o) => !o);
      } else if (action === "undo") {
        e.preventDefault();
        document.querySelector<HTMLElement>("[data-undo-settle]")?.click();
      } else if (action === "settings") {
        e.preventDefault();
        if (settingsOpenRef.current) closeSettings();
        else openSettings();
      } else if (action === "looksDone") {
        if (latest.current.looksDone > 0) setDoneOpen(true);
      } else if (action === "settle") {
        const row = active?.closest<HTMLElement>(".thread-row");
        const id = row?.dataset.thread;
        if (!id) return;
        const unsettle = row.hasAttribute("data-settled");
        void postSettle(id, !unsettle).then((r) => r.ok && (unsettle ? settles.unsettled(id) : settles.settled(id)));
      } else if (action === "next") openNextRef.current();
      else if (action === "triage") setTriage(true);
      else if (action === "down" || action === "up") {
        const root = listRef.current;
        if (!root) return;
        const stops = stopsIn(root);
        const at = active instanceof HTMLElement ? stops.indexOf(active) : -1;
        const box = root.getBoundingClientRect();
        const to =
          at < 0
            ? stops.find((s) => {
                const r = s.getBoundingClientRect();
                return r.bottom > box.top && r.top < box.bottom;
              })
            : stops[nextStop(stops.length, at, action === "down" ? 1 : -1) ?? -1];
        if (!to) return;
        e.preventDefault();
        to.focus({ preventScroll: true });
        to.scrollIntoView({ block: "nearest" });
      } else if (action === "toggle" || action === "expand" || action === "collapse") {
        const btn = active instanceof HTMLElement ? foldTarget(active) : null;
        if (btn && foldClicks(action, btn.getAttribute("aria-expanded") === "true")) btn.click();
      } else if (action === "pin") {
        const stop = active instanceof HTMLElement ? active.dataset.stop : undefined;
        if (stop) pinStop(rowStop(stop));
      } else if (action === "graph" || action === "menu") {
        const stop = active instanceof HTMLElement ? rowStop(active.dataset.stop ?? "") : undefined;
        if (!stop) return;
        if (action === "menu") openMenu(stop);
        else graphStop(stop);
      } else if (action === "views" || action === "filter" || action === "display") {
        e.preventDefault();
        if (action === "views") setViewList(true);
        else if (action === "filter") setFilterOpen({ at: "search" });
        else if (matchMedia("(width < 35rem)").matches) setFilterOpen({ at: "display" });
        else setDisplayOpen(true);
      } else if (action === "prevView" || action === "nextView" || action === "pickView") {
        e.preventDefault();
        const l = latest.current;
        const step = action === "nextView" ? 1 : -1;
        const to =
          action === "pickView"
            ? l.views[Number(e.key) - 1]
            : l.views[(l.views.findIndex((v) => v.id === l.viewId) + step + l.views.length) % l.views.length];
        if (to && to.id !== l.viewId) l.openView(to.id);
      } else if (action === "save" || action === "saveAs") {
        e.preventDefault();
        if (action === "save" && latest.current.isSaved) latest.current.saveCurrent();
        else setNameDialog({});
      } else if (action === "graphAll") {
        setGraphScope("all");
      } else if (action === "send") {
        const id = active?.closest<HTMLElement>(".thread-row")?.dataset.thread;
        if (id && latest.current.t3cli?.available !== false) setSendTo({ id, open: true });
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [listRef, openSettings, closeSettings, settles, hover]);
  useEffect(() => {
    const root = listRef.current;
    if (!root) return;
    /** What had focus when focus left the list. Focus that comes back to it is a restore, which keeps the hover target. */
    let away: EventTarget | null = null;
    const onIn = (e: FocusEvent) => {
      const t = e.target;
      if (!(t instanceof Node && root.contains(t))) away ??= e.relatedTarget;
      else {
        if (t !== away) hover.clear();
        away = null;
      }
      last.current =
        t instanceof HTMLElement && t.matches("[data-stop]")
          ? { id: t.dataset.stop!, index: stopsIn(root).indexOf(t) }
          : null;
    };
    const clear = () => (last.current = null);
    let lastXY = "";
    /** Hovers the main stop of the row under the mouse. A scroll under a still mouse keeps the target. */
    const onMove = (e: PointerEvent) => {
      const xy = `${e.clientX},${e.clientY}`;
      if (e.pointerType === "touch" || xy === lastXY) return;
      lastXY = xy;
      if (triageRef.current || settingsOpenRef.current) return hover.clear();
      const t = e.target instanceof Element ? e.target : null;
      const row = t?.closest(".thread-row, .map-head");
      hover.hover(
        (row
          ? (row.querySelector("[data-stop]:not([data-fold])") ?? row.querySelector("[data-stop]"))
          : t?.closest("[data-stop]")) ?? null,
      );
    };
    /** An overlay that opens under a still mouse also fires a leave; only a leave out of the list box clears. */
    const unhover = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom) hover.clear();
    };
    const onTab = (e: KeyboardEvent) => e.key === "Tab" && hover.clear();
    /** Keeps focus on the same stop, or on the stop at its old index when it left, as the tree updates. */
    const mo = new MutationObserver(() => {
      const l = last.current;
      if (!l) return;
      const stops = stopsIn(root);
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.matches("[data-stop]")) {
        /** A leaving row is inert and out of the stops; it keeps its old index. */
        const at = stops.indexOf(active);
        if (at >= 0) l.index = at;
      } else if (active === document.body) {
        const i = refocusIndex(
          stops.map((s) => s.dataset.stop!),
          l,
        );
        if (i < 0) last.current = null;
        else stops[i].focus({ preventScroll: true });
      }
    });
    mo.observe(root, { childList: true, subtree: true, attributeFilter: ["inert"] });
    document.addEventListener("focusin", onIn);
    document.addEventListener("pointerdown", clear, true);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", unhover);
    document.addEventListener("keydown", onTab, true);
    return () => {
      document.removeEventListener("keydown", onTab, true);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", unhover);
      hover.clear();
      mo.disconnect();
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("pointerdown", clear, true);
    };
  }, [listRef, last, hover]);
  useEffect(() => {
    const events = liveTree.connect({
      url: `/events?rules=${encodeURIComponent(rulesQuery)}${labelsParam ? `&labels=${encodeURIComponent(labelsParam)}` : ""}${linearData ? "&linear=1" : ""}${linearOn ? "&tree=linear" : ""}`,
      transition,
      onState: (s, at) => setLost(s === "live" ? null : { last: at }),
    });
    reconnect.current = events.reconnect;
    return () => events.close();
  }, [rulesQuery, labelsParam, linearData, linearOn]);

  const projects = connecting ? undefined : view.projects;

  const plugins = useCallback((defaults: typeof defaultPreset.plugins) => {
    /** The name and the "position i of n" text of a sortable `source`; n is the rendered list size. */
    const spot = (source: Draggable | null, manager: DragDropManager) => {
      if (!isSortable(source)) return undefined;
      const n = latest.current.view.lists.get(String(source.sortable.group))?.length ?? 0;
      return {
        name: String(source.data.name),
        at: `position ${dropAt(String(source.id), String(source.sortable.group), manager, latest.current.view.lists) + 1} of ${n}`,
      };
    };
    return [
      ...defaults.filter((p) => p !== Accessibility),
      Accessibility.configure({
        announcements: {
          dragstart: ({ operation }: DragStartEvent, manager: DragDropManager) => {
            const s = spot(operation.source, manager);
            return s && `Picked up ${s.name}. ${s.at}.`;
          },
          dragover: ({ operation }: DragOverEvent, manager: DragDropManager) => {
            const s = spot(operation.source, manager);
            return s && `${s.name} is at ${s.at}.`;
          },
          dragend: ({ operation, canceled }: DragEndEvent, manager: DragDropManager) => {
            const s = spot(operation.source, manager);
            if (!s || canceled) return s && `Move canceled. ${s.name} is back at ${s.at}.`;
            return `${s.name} dropped at ${s.at}.`;
          },
        },
      }),
    ];
  }, []);
  /** A list key or id without its subsection part, when the tree has subsections. */
  const base = (s: string) => (latest.current.view.subs ? unAt(s) : s);
  const dragStart = ({ operation: { source } }: DragStartEvent) => {
    if (!isSortable(source)) return;
    drag.on = true;
    const list = base(String(source.sortable.group));
    const ids = latest.current.view.lists.get(list);
    const units = latest.current.view.units.get(list);
    if (list.startsWith(FLAT)) {
      const { lists } = latest.current.view;
      setFreeze({
        list: FLAT,
        ids: [...(lists.get(pinnedList(FLAT)) ?? []), ...(lists.get(FLAT) ?? [])],
        units: new Map(),
      });
    } else if (ids && units) setFreeze({ list, ids, units });
  };
  const dragEnd = ({ operation: { source }, canceled }: DragEndEvent, manager: DragDropManager) => {
    drag.on = false;
    setFreeze(undefined);
    if (canceled || !isSortable(source)) return;
    const list = String(source.sortable.group);
    const store = list.startsWith(FLAT) ? FLAT : baseList(base(list));
    const all = latest.current.full.lists.get(store);
    const visible = latest.current.view.lists.get(list);
    if (!all || !visible) return;
    /** A section list holds item ids; the stored order holds unit ids. */
    const unitOf = new Map(
      (latest.current.view.flat ?? []).flatMap((i) => (i.kind === "section" ? [] : [[i.id, i.unit] as const])),
    );
    const moved = reorder(
      all,
      visible.map((id) => unitOf.get(id) ?? base(id)),
      source.sortable.initialIndex,
      dropAt(String(source.id), String(source.sortable.group), manager, latest.current.view.lists),
    );
    const lists = latest.current.full.lists;
    const [setStore, storeKey] = isLinear(latest.current.full.projects)
      ? ([setLinearOrders, ORDER_LINEAR_KEY] as const)
      : ([setOrders, ORDER_KEY] as const);
    setStore((prev) => {
      const next = prune({ ...prev, [store]: moved }, lists);
      save(storeKey, JSON.stringify(next));
      return next;
    });
  };
  const resetOrder = () => {
    setOrders({});
    setLinearOrders({});
    forget(ORDER_KEY);
    forget(ORDER_LINEAR_KEY);
  };

  const resetDisplay = () => {
    setGroupChoice("none");
    setSavedSubgroup("off");
    setSortBy("manual");
  };
  const pickGroupBy = (g: GroupChoice) => {
    setGroupChoice(g);
    if (g === "none" || g === savedSubgroup) setSavedSubgroup("off");
  };
  const inner =
    layout === "flat" ? flatFoldIds(projects ?? []) : (projects?.flatMap((p) => [p.id, ...foldIds(p)]) ?? []);
  const tabCount = tree ? needsYouThreads(tree.projects, runs).length : 0;
  /** Changes on a user switch or with the first frame of a new stream, so the rows of that render show at once. */
  const quiet = [layout, groupBy, subgroupBy, sortBy, JSON.stringify(viewShown.pref), liveTree.streams()].join("|");
  const lastQuiet = useRef({ quiet, ready: !connecting });
  /** A new quiet key over a list that showed before paints the list dimmed, then fades it back in. */
  useLayoutEffect(() => {
    const prev = lastQuiet.current;
    lastQuiet.current = { quiet, ready: !connecting };
    if (prev.quiet === quiet || !prev.ready || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    listRef.current?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  }, [quiet, connecting]);

  return (
    /** A tooltip covers the row above, so a hoverable one stays open while the pointer moves up. */
    <TooltipProvider disableHoverableContent>
      <title>{tabTitle(tabCount)}</title>
      <link rel="icon" type="image/svg+xml" href={favicon(appIcon, tabCount)} />
      <header className="mb-3.5 flex flex-none flex-wrap items-center gap-x-4 gap-y-3 text-muted-foreground max-compact:gap-x-2">
        <h1 className="m-0 flex text-[15px] font-semibold text-foreground">
          <span className="max-narrow:hidden">Thread tree</span>
          <img
            src={`data:image/svg+xml,${encodeURIComponent(appIcon)}`}
            alt="Thread tree"
            title="Thread tree"
            className="hidden size-6 max-narrow:block"
          />
        </h1>
        <ViewBar
          views={views}
          active={currentView.id}
          modified={modified}
          needs={{ count: counts.needYou, tip: needsTip }}
          pick={(id) => id !== currentView.id && openView(id)}
          rename={(w) => setNameDialog({ rename: w })}
          remove={deleteView}
          listOpen={viewList}
          setListOpen={setViewList}
        >
          <DisplayPopover
            open={displayOpen}
            onOpenChange={setDisplayOpen}
            group={groupChoice}
            setGroup={pickGroupBy}
            subgroup={subgroupBy}
            setSubgroup={setSavedSubgroup}
            sortBy={sortBy}
            setSortBy={setSortBy}
            reset={resetDisplay}
            linearKey={tree?.linearKey}
            hasLabels={labels.length > 0}
          >
            <FilterMenu
              m={filter}
              open={!!filterOpen}
              onOpenChange={(o) => setFilterOpen(o ? { at: "search" } : null)}
              at={filterOpen?.at ?? "search"}
              openDisplay={() => setDisplayOpen(true)}
            />
          </DisplayPopover>
          {projects && <FoldAll inner={inner} closed={closed} fold={fold} />}
          <TriageButton count={queue.length} open={triage} toggle={() => setTriage((o) => !o)} />
          {lookDoneButton}
        </ViewBar>
        <div className="ml-auto flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="PR graph"
                aria-keyshortcuts="Shift+G"
                onClick={() => setGraphScope("all")}
              >
                <GitBranch />
                <Hint surface="header" className="-top-2 -right-2">
                  G
                </Hint>
              </Button>
            </TooltipTrigger>
            <TooltipContent>PR graph (G)</TooltipContent>
          </Tooltip>
          <SettingsButton
            buttonRef={settingsButtonRef}
            update={update}
            open={settingsOpen}
            toggle={() => {
              setTokenOpen(false);
              setLinearOpen(false);
              setSettingsOpen((o) => !o);
            }}
          />
        </div>
      </header>
      <ChipRow
        m={filter}
        actions={
          <>
            <Button size="xs" variant="ghost" onClick={clearTweaks}>
              Discard
            </Button>
            <Button
              size="xs"
              variant={isSavedView ? "outline" : "default"}
              disabled={!savedViews}
              aria-keyshortcuts={MAC ? "Meta+Shift+S" : "Control+Shift+S"}
              onClick={() => setNameDialog({})}
            >
              Save as new…
              <Hint surface="header" className="-top-2 -right-2">
                {SAVE_AS_KEY}
              </Hint>
            </Button>
            {isSavedView && (
              <Button
                size="xs"
                disabled={!savedViews}
                aria-keyshortcuts={MAC ? "Meta+S" : "Control+S"}
                onClick={saveCurrent}
              >
                Save
                <Hint surface="header" className="-top-2 -right-2">
                  {SAVE_KEY}
                </Hint>
              </Button>
            )}
          </>
        }
      />
      <div
        ref={listRef}
        data-list-scroller=""
        className={cn("scroll-hold min-h-0 flex-1 overflow-y-auto", projects?.length === 0 && "flex flex-col")}
      >
        <Reveal value={stableReveal}>
          <Settles value={settles}>
            {lost && (
              <Alert className="mb-3 border-l-[3px] border-l-status-needs-input">
                <AlertDescription className="flex flex-wrap items-center gap-x-2">
                  Live updates stopped: the rows can be out of date. Reconnecting… Last update{" "}
                  {lost.last ? hhmm(lost.last) : "never"}.
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => reconnect.current()}>
                    Reconnect now
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {tree?.conn === "down" && (
              <Alert className="mb-3 border-l-[3px] border-l-status-needs-input">
                <AlertDescription>
                  T3 not running: last update {tree.lastUpdate ? hhmm(tree.lastUpdate) : "never"}
                </AlertDescription>
              </Alert>
            )}
            {(tree?.conn === "no-token" || tree?.conn === "unauthorized") && (
              <Alert className="mb-3 border-l-[3px] border-l-status-needs-input">
                <AlertDescription className="flex flex-wrap items-center gap-x-2">
                  {tree.conn === "no-token" ? "No T3 token is set." : "T3 rejected the token."}
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => {
                      setTokenOpen(true);
                      setSettingsOpen(true);
                    }}
                  >
                    Set the token
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {linearData && tree?.linearKey === "rejected" && (
              <Alert className="mb-3 border-l-[3px] border-l-status-needs-input">
                <AlertDescription className="flex flex-wrap items-center gap-x-2">
                  Linear rejected the API key.
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => {
                      setLinearOpen(true);
                      setSettingsOpen(true);
                    }}
                  >
                    Set the key
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            <DragDropProvider plugins={plugins} onDragStart={dragStart} onDragEnd={dragEnd}>
              {triage && (
                <TriageCard
                  queue={queue}
                  live={triageLive}
                  now={now}
                  t3cli={t3cli}
                  close={() => setTriage(false)}
                  endExtra={lookDoneButton}
                  onSent={onSent}
                />
              )}
              <Details value={details}>
                <Matched value={view.matched}>
                  <ProjectNames value={projectNames}>
                    <ProjectEdges value={projectEdges}>
                      <Linear value={linear}>
                        <Watched value={labels}>
                          <QuietContext value={quiet}>
                            <Lists value={sortBy === "updated" ? NO_LISTS : view.lists}>
                              <div
                                className={cn(
                                  !connecting && tree.conn !== "up" && "grayscale",
                                  projects?.length === 0 && "flex flex-1 flex-col",
                                )}
                                data-conn={!connecting && tree.conn !== "up" ? "down" : undefined}
                                data-status-text={statusText ? undefined : "off"}
                                onContextMenu={rowContextMenu}
                              >
                                {projects?.length === 0 && (
                                  <EmptyList
                                    kind={full.projects.length > 0 ? "match" : "none"}
                                    view={currentView.name}
                                    showAll={currentView.id === "all" ? undefined : () => setViewPref(ALL)}
                                    clearFilter={modified ? clearTweaks : undefined}
                                  />
                                )}
                                {projects && projects.length > 0 ? (
                                  <Card className="gap-0 overflow-clip rounded-[12px] px-2 py-0 shadow-none">
                                    <ul
                                      ref={setFlatList}
                                      className={cn("m-0 list-none p-0", layout === "flat" && "p-1")}
                                    >
                                      <SendTo value={sendToApi}>
                                        <OpenGraph value={openGraphFrom}>
                                          <WorkflowStarter value={workflowStarter}>
                                            <Folds value={foldApi}>
                                              <Subs value={subsApi}>
                                                <Pins value={pinApi}>
                                                  <PointerMenus>
                                                    {layout === "flat" ? (
                                                      <WindowedFlat
                                                        key="flat"
                                                        items={view.flat ?? []}
                                                        list={flatList}
                                                        scroller={listRef}
                                                        ref={flatWindow}
                                                      >
                                                        {(i) => (
                                                          <FlatRow
                                                            i={i}
                                                            corners={facts.get(i.id)?.corners ?? ""}
                                                            section={facts.get(i.id)?.section ?? null}
                                                            closed={closed}
                                                            toggle={toggle}
                                                            fold={fold}
                                                            toggleSection={toggleSection}
                                                          />
                                                        )}
                                                      </WindowedFlat>
                                                    ) : (
                                                      <Presence key="tree" items={projects} keyOf={(p) => p.id}>
                                                        {(p) => (
                                                          <ProjectBlock
                                                            b={p}
                                                            closed={closed}
                                                            toggle={toggle}
                                                            fold={fold}
                                                          />
                                                        )}
                                                      </Presence>
                                                    )}
                                                  </PointerMenus>
                                                </Pins>
                                              </Subs>
                                            </Folds>
                                          </WorkflowStarter>
                                        </OpenGraph>
                                      </SendTo>
                                    </ul>
                                  </Card>
                                ) : projects === undefined ? (
                                  <>
                                    <p className="mb-2 text-sm text-muted-foreground" role="status">
                                      Connecting to T3…
                                    </p>
                                    <Card
                                      className="gap-0 rounded-[12px] py-0 shadow-none"
                                      aria-busy="true"
                                      aria-label="Loading threads"
                                    >
                                      <CardContent className="flex flex-col gap-0.5 p-1.5">
                                        {[0, 1, 2].map((i) => (
                                          <Skeleton key={i} className="h-9 rounded-[8px] motion-reduce:animate-none" />
                                        ))}
                                      </CardContent>
                                    </Card>
                                  </>
                                ) : null}
                                {settled && projects && (
                                  <SendTo value={sendToApi}>
                                    <WorkflowStarter value={workflowStarter}>
                                      <PointerMenus>
                                        <SettledList signature={tree?.settled ?? ""} scrollRoot={listRef} />
                                      </PointerMenus>
                                    </WorkflowStarter>
                                  </SendTo>
                                )}
                              </div>
                            </Lists>
                          </QuietContext>
                        </Watched>
                      </Linear>
                    </ProjectEdges>
                  </ProjectNames>
                </Matched>
              </Details>
            </DragDropProvider>
          </Settles>
        </Reveal>
      </div>
      {settingsOpen && (
        <SettingsPanel
          close={closeSettings}
          buttonRef={settingsButtonRef}
          linear={linear}
          setLinear={setLinear}
          labels={labels}
          setLabels={setLabels}
          settled={settled}
          setSettled={setSettled}
          rules={rules}
          setRules={setRules}
          statusText={statusText}
          setStatusText={setStatusText}
          keyHints={keyHints}
          setKeyHints={setKeyHints}
          findEnterShows={findEnterShows}
          setFindEnterShows={setFindEnterShows}
          projectNames={projectNames}
          setProjectNames={setProjectNames}
          projectEdges={projectEdges}
          setProjectEdges={setProjectEdges}
          canReset={Object.keys(orders).length + Object.keys(linearOrders).length > 0}
          resetOrder={resetOrder}
          theme={theme}
          setTheme={setTheme}
          update={update}
          conn={tree?.conn}
          linearKey={tree?.linearKey}
          workflowScan={tree?.workflowScan}
          workflows={tree?.workflows}
          workflowsEnabled={tree?.workflowsEnabled}
          workflowsInstall={tree?.workflowsInstall}
          tokenOpen={tokenOpen}
          linearOpen={linearOpen}
          reloadModels={loadModels}
          clis={clis}
          t3cli={t3cli}
          pick={pick}
          catchUpOn={catchUpOn}
          setPick={pickCli}
          setCatchUp={setCatchUp}
          openKeys={() => setKeyList({ open: true, here: "page" })}
        />
      )}
      <FindDialog
        open={findOpen}
        setOpen={setFindOpen}
        list={found?.list ?? []}
        canShow={(id) => found?.inView.has(id) ?? false}
        enterShows={findEnterShows}
        reveal={stableReveal}
        now={now}
        workflows={tree?.workflows ?? null}
        workflowsEnabled={tree?.workflowsEnabled ?? null}
        install={tree?.workflowsInstall ?? null}
        start={(workflow) => workflowStarter.open({ workflow, point: { kind: "none" } })}
        openGraph={() => setGraphScope("all")}
      />
      <WorkflowStarter value={workflowStarter}>
        <LooksDoneDialog
          open={doneOpen}
          items={lookDone}
          onOpenChange={setDoneOpen}
          onDone={(settledIds, skipped) => {
            setSkip((s) => [...s.filter((e) => !skipped.some((k) => k.id === e.id)), ...skipped]);
            if (settledIds.length > 0) setUndoIds((u) => [...(u ?? []), ...settledIds]);
          }}
        />
      </WorkflowStarter>
      <StartDialog
        req={wfStart.req}
        open={wfStart.open}
        onOpenChange={(open) => setWfStart((s) => ({ ...s, open }))}
        onStarted={(name, runId) => setWfStarted({ name, runId })}
      />
      {wfStarted && (
        <StartedToast
          key={wfStarted.runId}
          {...wfStarted}
          origin={tree?.t3Origin ?? null}
          reveal={stableReveal}
          onClose={() => setWfStarted(null)}
        />
      )}
      <RestartToast install={tree?.workflowsInstall} />
      {undoIds && (
        <UndoToast
          key={undoIds.join()}
          ids={undoIds}
          onUndone={(ids) => settles.unsettled(ids.at(-1)!)}
          onClose={() => setUndoIds(null)}
        />
      )}
      {viewToast && <ViewToast key={viewToast.id} {...viewToast} onClose={() => setViewToast(null)} />}
      {nameDialog && (
        <NameDialog
          key={nameDialog.rename?.id ?? "new"}
          open
          title={nameDialog.rename ? "Rename view" : "Save as new view"}
          initial={nameDialog.rename?.name ?? ""}
          views={views}
          selfId={nameDialog.rename?.id}
          onClose={() => setNameDialog(null)}
          onDone={(name) => {
            const { rename } = nameDialog;
            if (rename) void writeViews(renameView(savedViews ?? [], rename.id, name));
            else saveAsNew(name);
          }}
        />
      )}
      {graphScope && (
        <WorkflowStarter value={workflowStarter}>
          <PrGraphDialog
            projects={tree?.projects ?? []}
            orders={orders}
            pins={pins}
            scope={graphScope}
            from={graphFrom}
            setScope={setGraphScope}
            onOpenChange={() => {
              setGraphScope(null);
              setGraphFrom(null);
            }}
          />
        </WorkflowStarter>
      )}
      <SendDialog
        fixed
        open={sendTo.open}
        threadIds={[sendTo.id]}
        live={live}
        message=""
        onOpenChange={(open) => setSendTo((s) => ({ ...s, open }))}
        onSent={onSent}
      />
      <KeyListDialog
        open={keyList.open}
        here={keyList.here}
        onOpenChange={(open) => setKeyList((k) => ({ ...k, open }))}
      />
      {!triage && !findOpen && !settingsOpen && <HoldLegend />}
    </TooltipProvider>
  );
}

/** Dev only: the production define folds this to null, so the bundle drops the overlay and its config. */
const DevOverlay = process.env.NODE_ENV === "production" ? null : lazy(() => import("./dev-overlay.tsx"));

/** Hot reload re-runs this module; reuse the root so two roots never share one container. */
const container = document.getElementById("root")!;
const root = import.meta.hot ? (import.meta.hot.data.root ??= createRoot(container)) : createRoot(container);
watchErrors();

const NO_ICONS = {};

/** Gives the project icons of the live tree to the whole page. */
function TreeIcons({ children }: { children: ReactNode }) {
  return <ProjectIcons value={useTree(liveTree)?.projectIcons ?? NO_ICONS}>{children}</ProjectIcons>;
}

root.render(
  <CrashBoundary>
    <TreeIcons>
      <App />
    </TreeIcons>
    <PrototypeSwitcher />
    {DevOverlay && (
      <Suspense fallback={null}>
        <DevOverlay />
      </Suspense>
    )}
  </CrashBoundary>,
);
