import { contextBridge, ipcRenderer } from "electron";

import type { UpNext, UpNextBridge } from "../shared/desktop.ts";

/** A focus request that comes before the page listens waits here. */
let onFocus: (() => void) | undefined;
let focusPending = false;
ipcRenderer.on("upNextFocus", () => {
  if (onFocus) onFocus();
  else focusPending = true;
});

contextBridge.exposeInMainWorld("upNextBridge", {
  logCrash: (crash) => ipcRenderer.send("logCrash", crash),
  showCrashLog: () => ipcRenderer.send("showCrashLog"),
  upNext: () => ipcRenderer.invoke("upNext"),
  onUpNext: (cb) => {
    const listener = (_event: unknown, list: UpNext) => cb(list);
    ipcRenderer.on("upNext", listener);
    return () => void ipcRenderer.removeListener("upNext", listener);
  },
  openNext: () => ipcRenderer.send("upNextOpenNext"),
  openThread: (id) => ipcRenderer.send("upNextOpenThread", id),
  openLinear: (url) => ipcRenderer.send("upNextOpenLinear", url),
  hide: () => ipcRenderer.send("upNextHide"),
  onFocus: (cb) => {
    onFocus = cb;
    if (focusPending) {
      focusPending = false;
      cb();
    }
    return () => void (onFocus = undefined);
  },
} satisfies UpNextBridge);
