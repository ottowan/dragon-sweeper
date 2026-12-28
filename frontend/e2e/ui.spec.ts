import { expect, test, type Page } from "@playwright/test";

const url = process.env.GAME_URL ?? "http://localhost:8089";
const skipGuide = (p: Page) => p.addInitScript(() => localStorage.setItem("dragonGuide", "1"));
const wide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const [w, h] of [[320, 640], [390, 760], [1280, 800]])
  test(`home and table fit ${w}x${h}`, async ({ page }) => {
    await skipGuide(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(url);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "บอท 5 ตัว" }).click();
    await page.getByRole("button", { name: "เล่นกับบอทเลย" }).click();
    await expect(page.locator(".board .tile")).toHaveCount(81);
    await expect(page.locator(".nest")).toHaveCount(6);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    if (w >= 390) {
      const box = (await page.locator(".yours").boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(h);
    }
  });

for (const bots of [1, 2, 3, 4, 5])
  test(`a short phone shows every button with ${bots} bots`, async ({ page }) => {
    await skipGuide(page);
    await page.setViewportSize({ width: 390, height: 760 });
    await page.goto(url);
    await page.getByRole("button", { name: `บอท ${bots} ตัว` }).click();
    await page.getByRole("button", { name: "เล่นกับบอทเลย" }).click();
    const box = (await page.locator(".yours").boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(760);
  });

test("the guide opens on the first visit only", async ({ page }) => {
  await page.goto(url);
  await expect(page.getByRole("dialog", { name: "วิธีเล่น" })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "ถัดไป" }).click();
  await page.getByRole("button", { name: "เข้าใจแล้ว" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "เล่นกับบอทเลย" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("friends share a room, take turns, and a reload keeps the seat", async ({ browser }) => {
  test.setTimeout(60000);
  const a = await (await browser.newContext()).newPage(),
    b = await (await browser.newContext()).newPage();
  for (const p of [a, b]) {
    await skipGuide(p);
    await p.goto(url);
  }
  await a.getByLabel("ชื่อของคุณ").fill("แอน");
  await a.getByRole("button", { name: "สร้างห้องชวนเพื่อน" }).click();
  const code = (await a.locator(".code").getAttribute("aria-label"))!.split(" ").pop()!;
  await b.getByLabel("ชื่อของคุณ").fill("บอล");
  await b.getByLabel("รหัสห้อง").fill(code.toLowerCase());
  await b.getByRole("button", { name: "เข้าห้อง" }).click();
  await expect(b.getByText("แอน", { exact: false })).toBeVisible();
  await a.getByRole("button", { name: "+ เพิ่มบอท" }).click();
  await expect(b.locator(".seats li")).toHaveCount(3);
  await a.getByRole("button", { name: /เอาบอท/ }).click();
  await expect(a.getByRole("button", { name: "รอเพื่อนกดพร้อม" })).toBeDisabled();
  await b.getByRole("button", { name: "พร้อมเล่น" }).click();
  await a.getByRole("button", { name: "เริ่มเกม" }).click();
  const mine = async (p: Page) => (await p.locator(".banner.mine").count()) > 0;
  await expect.poll(async () => (await mine(a)) || (await mine(b)), { timeout: 8000 }).toBe(true);
  const first = (await mine(a)) ? a : b,
    second = first === a ? b : a;
  // Out of turn, a tap does nothing.
  const closed = await second.locator("button.tile").count();
  await second.locator("button.tile").first().click();
  await first.waitForTimeout(400);
  expect(await second.locator("button.tile").count()).toBe(closed);
  await first.locator("button.tile").first().click();
  await expect(second.locator("button.tile")).toHaveCount(closed - 1);
  const keep = first.locator(".keep:enabled");
  await expect.poll(async () => (await keep.count()) > 0 || (await mine(second)), { timeout: 6000 }).toBe(true);
  if (await keep.count()) await keep.click();
  await expect(second.locator(".banner.mine")).toBeVisible({ timeout: 8000 });
  await second.reload();
  await expect(second.locator(".banner.mine")).toBeVisible({ timeout: 8000 });
  await second.getByRole("button", { name: "แซวเพื่อน" }).click();
  await second.getByRole("button", { name: "หัวเราะ" }).click();
  await expect(first.locator(".others .bubble")).toBeVisible();
});

test("a flagged tile is not opened by mistake", async ({ page }) => {
  await skipGuide(page);
  await page.goto(url);
  await page.getByRole("button", { name: "บอท 1 ตัว" }).click();
  await page.getByRole("button", { name: "เล่นกับบอทเลย" }).click();
  await page.getByRole("button", { name: "ปักธง" }).click();
  const tile = page.locator("button.tile").first();
  await tile.click();
  await expect(tile).toHaveAccessibleName(/ปักธง/);
  await page.getByRole("button", { name: "🚩 ปักธง" }).click();
  await expect(page.locator(".banner.mine")).toBeVisible({ timeout: 15000 });
  const n = await page.locator("button.tile").count();
  await tile.click();
  await page.waitForTimeout(400);
  expect(await page.locator("button.tile").count()).toBe(n);
});
