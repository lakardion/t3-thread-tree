/** PROTOTYPE (ticket 005): screenshots of the branch rail per variant. `bun scripts/proto-shot.ts <outdir>` with the demo on 4791. */
import { chromium } from "playwright-core";

const out = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1100, height: 1400 }, colorScheme: "dark" });
for (const v of ["A", "B"]) {
  await page.goto(`http://127.0.0.1:4791/?variant=${v}`);
  await page.waitForTimeout(1500);
  const rails = page.locator('li:has(> div > [data-stop^="rail:"]), li:has(> div > button[data-stop^="rail:"])');
  await rails.filter({ hasText: "#87" }).first().screenshot({ path: `${out}/tree-${v}.png` });
  await rails.filter({ hasText: "DS-130" }).first().screenshot({ path: `${out}/lineage-${v}.png` });
  const tree = rails.filter({ hasText: "#87" }).first();
  await tree.getByRole("button", { name: "Collapse branch" }).nth(1).click();
  await page.waitForTimeout(400);
  await tree.screenshot({ path: `${out}/branch-folded-${v}.png` });
  await tree.getByRole("button", { name: /branch PRs on/ }).first().click();
  await page.waitForTimeout(300);
  await tree.getByRole("button", { name: /merged PRs/ }).first().click();
  await page.waitForTimeout(400);
  await tree.screenshot({ path: `${out}/merged-closed-${v}.png` });
  await tree.getByRole("button", { name: /merged PRs/ }).first().click();
  await tree.locator('[data-stop^="rail:"]').first().click();
  await page.waitForTimeout(400);
  await tree.screenshot({ path: `${out}/folded-${v}.png` });
  await tree.locator('[data-stop^="rail:"]').first().click();
  await page.getByRole("radio", { name: /Flat/ }).or(page.getByRole("button", { name: /^Flat/ })).first().click();
  await page.waitForTimeout(800);
  await rails.filter({ hasText: "#87" }).first().screenshot({ path: `${out}/flat-${v}.png` });
  await page.getByRole("radio", { name: /Tree/ }).or(page.getByRole("button", { name: /^Tree/ })).first().click();
}
await browser.close();
