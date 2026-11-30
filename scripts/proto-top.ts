/** PROTOTYPE (ticket 005): a screenshot of the top of the demo page. */
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1100, height: 1100 }, colorScheme: "dark" });
await page.goto("http://127.0.0.1:4791/?variant=A");
await page.waitForTimeout(1500);
await page.screenshot({ path: process.argv[2] });
await browser.close();
