/** PROTOTYPE (ticket 005): frames of a branch fold and unfold. `bun scripts/proto-anim.ts <outdir>` with the demo on 4791. */
import { chromium } from "playwright-core";

const out = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1100, height: 1400 },
  colorScheme: "dark",
  recordVideo: { dir: out, size: { width: 1100, height: 1400 } },
});
const page = await context.newPage();
await page.goto("http://127.0.0.1:4791/?variant=A");
await page.waitForTimeout(1500);
const rail0 = page.locator('li:has(> div > [data-stop^="rail:"])').filter({ hasText: process.argv[3] ?? "#91" }).first();
await rail0.scrollIntoViewIfNeeded();
console.log(JSON.stringify(await rail0.boundingBox()));
await page.waitForTimeout(500);
const rail = page.locator('li:has(> div > [data-stop^="rail:"])').filter({ hasText: process.argv[3] ?? "#91" }).first();
const steps =
  process.argv[3] === "#87"
    ? ([["fold", "Collapse PR stack"], ["open", /^Show \d+ more PRs/], ["mfold", /merged PRs/], ["mopen", /merged PRs/]] as const)
    : ([["fold", "Collapse branch"], ["open", /branch PRs on/]] as const);
for (const [step, name] of steps) {
  await rail.getByRole("button", { name }).first().click();
  await page.waitForTimeout(800);
}
await rail.scrollIntoViewIfNeeded();
console.log(JSON.stringify(await rail.boundingBox()));
await context.close();
console.log(await page.video()?.path());
await browser.close();
