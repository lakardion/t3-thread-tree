/**
 * PROTOTYPE, throwaway: screenshots the api-gateway group per indent and chain variant, width and theme.
 * Run `PORT=4851 bun run demo`, then `bun scripts/group-indent-sweep.prototype.ts <out-dir> [port]`.
 */
import { chromium } from "playwright-core";

const OUT = process.argv[2] ?? "sweep";
const BASE = `http://127.0.0.1:${process.argv[3] ?? 4851}`;
const WIDTHS = [480, 560, 640, 720];
/** [sheet name, query, layout] */
const SHEETS: [string, string, "tree" | "flat"][] = [
  ["indent-A", "indent=A&chain=wrap", "tree"],
  ["indent-B", "indent=B&chain=wrap", "tree"],
  ["indent-C", "indent=C&chain=wrap", "tree"],
  ["chain-line", "indent=B&chain=line", "tree"],
  ["chain-scroll", "indent=B&chain=scroll", "tree"],
  ["chain-short", "indent=B&chain=short", "tree"],
  ["flat-chain-wrap", "indent=B&chain=wrap", "flat"],
  ["flat-chain-line", "indent=B&chain=line", "flat"],
  ["flat-chain-scroll", "indent=B&chain=scroll", "flat"],
  ["flat-chain-short", "indent=B&chain=short", "flat"],
];

await fetch(`${BASE}/model-pick`, { method: "PUT", body: JSON.stringify({ pick: "claude" }) });
const browser = await chromium.launch({ channel: "chrome" });
for (const theme of ["light", "dark"])
  for (const [name, query, layout] of SHEETS) {
    const shots: string[] = [];
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 4000 } });
      await ctx.addInitScript((t) => localStorage.setItem("thread-tree:theme", t), theme);
      const page = await ctx.newPage();
      await page.goto(`${BASE}/?variant=C&${query}`);
      await page.getByText("Thread tree").first().waitFor();
      if (layout === "flat") await page.getByRole("radio", { name: "Flat" }).click();
      await page.setViewportSize({ width: w, height: 4000 });
      await page.waitForTimeout(300);
      if (layout === "tree")
        for (const c of ["Cache the search", "Billing: add the invoice"])
          await page.locator(".thread-row", { hasText: c }).first().getByRole("button", { name: "Details" }).click();
      await page.evaluate(() => document.querySelectorAll<HTMLElement>(".fixed.bottom-3, .fixed.bottom-12").forEach((e) => e.remove()));
      await page.waitForTimeout(400);
      const y = await page.getByText("Cache rollout dispatch").first().evaluate((e) => e.getBoundingClientRect().top - 40);
      shots.push((await page.screenshot({ clip: { x: 0, y, width: w, height: 1000 } })).toString("base64"));
      await ctx.close();
    }
    const ctx = await browser.newContext({ viewport: { width: 2500, height: 1100 } });
    const page = await ctx.newPage();
    await page.setContent(
      `<body style="margin:0;display:flex;gap:16px;align-items:flex-start;background:#888;padding:8px">${shots
        .map(
          (s, i) =>
            `<figure style="margin:0"><figcaption style="font:bold 20px system-ui">${name} · ${WIDTHS[i]}px</figcaption><img src="data:image/png;base64,${s}"></figure>`,
        )
        .join("")}</body>`,
    );
    await page.screenshot({ path: `${OUT}/${name}-${theme}.png`, fullPage: true });
    await ctx.close();
  }
await browser.close();
