import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const EVIDENCE_DIR = path.resolve(process.cwd(), "../../docs/evidence/coach");

test("Group B smoke: judge login, /skills, /coach calibration in Hindi and English", async ({ page }) => {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));

  await page.goto("/", { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "01-landing-hi.png"), fullPage: true });

  await page.getByRole("button", { name: /जज के रूप में आज़माएँ|Try as judge/ }).click();
  await page.waitForSelector('a[href="/skills"]', { timeout: 15_000 });
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "02-signed-in-hi.png"), fullPage: true });

  await page.click('a[href="/skills"]');
  await page.waitForSelector('a[href^="/coach/"]', { timeout: 15_000 });
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "03-skills-hi.png"), fullPage: true });

  await page.click('a[href^="/coach/"]');
  await page.waitForSelector("video", { timeout: 15_000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "04-coach-calibrate-hi.png"), fullPage: true });

  for (let i = 0; i < 3; i++) {
    const btn = page.getByRole("button", { name: /यह जगह पक्की करें|Confirm zone/ });
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(200);
    }
  }
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "05-coach-parts-hi.png"), fullPage: true });

  await page.getByRole("button", { name: /भाषा अंग्रेज़ी में बदलें|Switch language/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, "06-coach-parts-en.png"), fullPage: true });

  expect(errors).toEqual([]);
});
