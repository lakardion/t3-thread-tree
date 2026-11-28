/** PROTOTYPE, throwaway. Shoots the Triage card per variant, width, theme and card. Needs the demo on PORT. */
import { chromium } from "playwright-core";

const PORT = process.env.PORT ?? "4790";
const OUT = process.argv[2] ?? "shots";
const browser = await chromium.launch({ channel: "chrome" });
for (const v of (process.env.V ?? "A,B,C,D,E,F").split(","))
  for (const w of [480, 600, 720])
    for (const theme of ["light", "dark"])
      for (const card of ["short", "chips"]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1 });
        await ctx.addInitScript((t) => localStorage.setItem("thread-tree:theme", t), theme);
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${PORT}/?variant=${v}`);
        await page.waitForSelector(".thread-row");
        await page.keyboard.press("t");
        await page.waitForSelector("section[aria-label=Triage]", { state: "attached" });
        if (card === "chips")
          for (let i = 0; i < 30 && !(await page.getByText("At once or Only when picked").isVisible()); i++) {
            const strip = page.getByLabel("Show the card");
            if (await strip.isVisible()) await strip.click();
            await page.keyboard.press("j");
          }
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${OUT}/${v}-${w}-${theme}-${card}.png` });
        await ctx.close();
      }
await browser.close();
