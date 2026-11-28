/** PROTOTYPE, throw away. Screenshots each `⋯` menu variant on the demo. Args: base URL, output folder. */
import { chromium, type Locator, type Page } from "playwright-core";

const [base = "http://127.0.0.1:4860", out = "."] = process.argv.slice(2);

const ROWS: Record<string, (p: Page) => Locator> = {
  thread: (p) => p.locator(".thread-row").filter({ has: p.locator('a[href*="github.com"]') }).first(),
  "lineage-root": (p) => p.locator(".thread-row").filter({ has: p.locator('[aria-label="Fold group"]') }).first(),
  "map-header": (p) => p.locator(".map-head").first(),
  "group-row": (p) =>
    p.locator("div.group\\/row.h-7").filter({ has: p.locator('a[aria-label$=" in Linear"]') }).first(),
  "project-header": (p) => p.locator("div.group\\/row").filter({ has: p.locator("[data-stop]") }).first(),
  "stack-rail": (p) => p.locator("div.group\\/row.rounded-\\[10px\\]").filter({ has: p.locator("code") }).first(),
  "run-row": (p) => p.locator(".thread-row").filter({ has: p.locator('a[aria-label="Open run in T3"]') }).first(),
};

async function shot(page: Page, row: Locator, file: string, sub = false) {
  await row.scrollIntoViewIfNeeded();
  const btn = row.getByRole("button", { name: "Row actions" }).first();
  if ((await btn.count()) > 0 && (await btn.isEnabled())) {
    await btn.click();
    await page.waitForTimeout(250);
    if (sub) {
      const wf = page.getByRole("menuitem", { name: /Start workflow/ }).or(page.getByRole("button", { name: "Start workflow" })).first();
      await wf.click();
      await page.waitForTimeout(250);
    }
  }
  const boxes = [await row.boundingBox()];
  for (const m of await page.locator("[data-radix-popper-content-wrapper]").all()) boxes.push(await m.boundingBox());
  const b = boxes.filter((x) => x !== null);
  const x = Math.max(0, Math.min(...b.map((r) => r.x)) - 12);
  const y = Math.max(0, Math.min(...b.map((r) => r.y)) - 12);
  const w = Math.max(...b.map((r) => r.x + r.width)) + 12 - x;
  const h = Math.max(...b.map((r) => r.y + r.height)) + 12 - y;
  await page.screenshot({ path: `${out}/${file}.png`, clip: { x, y, width: w, height: h } });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
}

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
for (const v of ["A", "B", "C"]) {
  await page.goto(`${base}/?variant=${v}`);
  await page.waitForSelector(".thread-row");
  for (const [name, find] of Object.entries(ROWS)) {
    if (name === "run-row" || name === "map-header") continue;
    await shot(page, find(page), `row-menu-${v}-${name}`);
  }
  if (v !== "C") await shot(page, ROWS.thread(page), `row-menu-${v}-thread-workflow`, true);
  await page.goto(`${base}/?variant=${v}&cli=off`);
  await page.waitForSelector(".thread-row");
  await shot(page, ROWS.thread(page), `row-menu-${v}-thread-no-cli`);
}
for (const empty of ["", "&empty=show"]) {
  await page.goto(`${base}/?variant=B${empty}`);
  await page.waitForSelector(".thread-row");
  const tag = empty ? "show" : "hide";
  await shot(page, ROWS["run-row"](page), `row-menu-empty-${tag}-run-row`);
  await shot(page, ROWS["map-header"](page), `row-menu-empty-${tag}-map-header`);
}
await browser.close();
