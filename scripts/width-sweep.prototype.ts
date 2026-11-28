/**
 * PROTOTYPE, throwaway: screenshots the demo per row variant, width and theme, as one sheet per variant.
 * Run `PORT=4837 bun run demo`, then `bun scripts/width-sweep.prototype.ts <out-dir> [port]`.
 */
import { chromium } from "playwright-core";

const OUT = process.argv[2] ?? "sweep";
const BASE = `http://127.0.0.1:${process.argv[3] ?? 4837}`;
const WIDTHS = [480, 560, 640, 720];
const VARIANTS = ["A", "B", "C", "D"];

await fetch(`${BASE}/model-pick`, { method: "PUT", body: JSON.stringify({ pick: "claude" }) });
const browser = await chromium.launch({ channel: "chrome" });
for (const layout of ["tree", "flat"])
  for (const theme of ["light", "dark"])
    for (const v of VARIANTS) {
      const shots: string[] = [];
      for (const w of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 1100 } });
        await ctx.addInitScript((t) => localStorage.setItem("thread-tree:theme", t), theme);
        const page = await ctx.newPage();
        await page.goto(`${BASE}/?variant=${v}`);
        await page.getByText("Thread tree").first().waitFor();
        if (layout === "flat") await page.getByRole("radio", { name: "Flat" }).click();
        await page.setViewportSize({ width: w, height: 1100 });
        await page.waitForTimeout(400);
        shots.push((await page.screenshot()).toString("base64"));
        await ctx.close();
      }
      const ctx = await browser.newContext({ viewport: { width: 2500, height: 1200 } });
      const page = await ctx.newPage();
      await page.setContent(
        `<body style="margin:0;display:flex;gap:16px;align-items:flex-start;background:#888;padding:8px">${shots
          .map(
            (s, i) =>
              `<figure style="margin:0"><figcaption style="font:bold 20px system-ui">${v} · ${WIDTHS[i]}px</figcaption><img src="data:image/png;base64,${s}"></figure>`,
          )
          .join("")}</body>`,
      );
      await page.screenshot({ path: `${OUT}/${layout}-${theme}-${v}.png`, fullPage: true });
      await ctx.close();
    }
await browser.close();
