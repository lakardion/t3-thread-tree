/**
 * The install of the repo workflows in the T3 workflows folder.
 * `bundle`: the link points into an app bundle. `kept` holds the user's own files and importer lines of the last
 * install. `updated` is the app version that a start updated the install to, else null.
 * `checkout`: the link points anywhere else. The app never changes it.
 * `unavailable`: the app cannot install.
 */
export type InstallState =
  | { kind: "none" }
  | { kind: "bundle"; count: number; kept: string[]; updated: string | null }
  | { kind: "checkout"; path: string }
  | { kind: "unavailable"; reason: "not-packaged" | "translocated" };
