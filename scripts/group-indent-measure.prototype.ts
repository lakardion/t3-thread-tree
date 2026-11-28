/** PROTOTYPE, throwaway: px from the card's left edge to each sample row's title, per indent variant, at 480 px. */
import { chromium } from "playwright-core";
const BASE = `http://127.0.0.1:${process.argv[2] ?? 4851}`;
const ROWS: [string, string][] = [
  ["project row", "Move the project docs"],
  ["map member", "Sweep: fix the install"],
  ["stack member in a group", "cache-05"],
  ["map in a program", "Billing: add the invoice"],
];
const b = await chromium.launch({ channel: "chrome" });
for (const v of ["A", "B", "C"]) {
  const p = await (await b.newContext({ viewport: { width: 480, height: 4000 } })).newPage();
  await p.goto(`${BASE}/?variant=C&indent=${v}`);
  await p.getByText("Thread tree").first().waitFor();
  await p.waitForTimeout(400);
  await p.locator(".thread-row", { hasText: "Billing: add the invoice" }).first().getByRole("button", { name: "Details" }).click();
  await p.waitForTimeout(400);
  const out = await p.evaluate((rows) => {
    const card = document.querySelector(".thread-row")!.closest("ul")!.closest("[class*='rounded']")!.getBoundingClientRect().left;
    const find = (s: string) => [...document.querySelectorAll<HTMLElement>(".thread-row span, .thread-row a")].find((e) => e.childElementCount === 0 && e.textContent!.includes(s));
    const r = Object.fromEntries(rows.map(([k, s]) => [k, Math.round((find(s)?.getBoundingClientRect().left ?? NaN) - card)]));
    const dt = [...document.querySelectorAll("dt")].find((e) => e.closest("li")?.textContent?.includes("Billing: add the invoice"));
    r["details of map-in-program row"] = Math.round(dt!.getBoundingClientRect().left - card);
    return r;
  }, ROWS);
  console.log(v, JSON.stringify(out));
}
await b.close();
