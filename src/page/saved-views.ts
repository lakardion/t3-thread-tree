import { BUILT_IN_VIEW_IDS, type Condition, type SavedView, type View } from "../shared/views.ts";
import { ALL, type ActiveView } from "./active-view.ts";

/** Why `name` cannot be a view name, or null. `views` holds every view, built-ins included. `selfId` is the view that gets renamed. */
export function nameError(name: string, views: readonly View[], selfId?: string): string | null {
  const n = name.trim();
  if (!n) return "Name required";
  if (Array.from(n).length > 40) return "At most 40 characters";
  const taken = views.some((w) => w.id !== selfId && w.name.toLowerCase() === n.toLowerCase());
  return taken ? "A view has this name" : null;
}

export const saveView = (views: SavedView[], id: string, conditions: Condition[]): SavedView[] =>
  views.map((w) => (w.id === id ? { ...w, conditions } : w));

export function addView(views: SavedView[], name: string, conditions: Condition[]): { views: SavedView[]; id: string } {
  const id = crypto.randomUUID();
  return { views: [...views, { id, name: name.trim(), conditions }], id };
}

export const renameView = (views: SavedView[], id: string, name: string): SavedView[] =>
  views.map((w) => (w.id === id ? { ...w, name: name.trim() } : w));

export type Removed = { view: SavedView; index: number };

export function removeView(views: SavedView[], id: string): { views: SavedView[]; removed: Removed } {
  const index = views.findIndex((w) => w.id === id);
  return { views: views.filter((w) => w.id !== id), removed: { view: views[index], index } };
}

export const restoreView = (views: SavedView[], { view, index }: Removed): SavedView[] =>
  views.toSpliced(Math.min(index, views.length), 0, view);

/** The active view to show. A saved id waits for the first load and shows All. After the load, an id in no view becomes All. */
export function shownView(pref: ActiveView, saved: SavedView[] | null): { pref: ActiveView; pending: boolean } {
  if ((BUILT_IN_VIEW_IDS as readonly string[]).includes(pref.id)) return { pref, pending: false };
  if (!saved) return { pref: ALL, pending: true };
  return { pref: saved.some((w) => w.id === pref.id) ? pref : ALL, pending: false };
}
