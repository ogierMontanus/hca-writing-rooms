import { expect, test, type Page } from "@playwright/test";

const problems = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = []; problems.set(page, list);
  page.on("pageerror", (e) => list.push(e.message)); page.on("console", (m) => { if (m.type() === "error") list.push(m.text()); });
});
test.afterEach(({ page }) => { expect(problems.get(page)).toEqual([]); });

const ready = (page: Page) => page.evaluate(() => (window as any).room.ready);
const enter = async (page: Page, id: string, query = "") => { await page.goto(`/${query}#${id}`); await ready(page); };
const act = (page: Page, name: string) => page.locator(`[data-action="${name}"]`).first();
const stage = (page: Page) => page.locator(".mv-stage").first();
const place = (page: Page) => page.evaluate(() => (window as any).room.scene.camera.position.toArray() as number[]);
const rest = (page: Page) => page.waitForFunction(() => (window as any).room.scene.resting, null, { timeout: 20_000 });
const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);
/** Where a point of the room is on the screen. */
const onScreen = (page: Page, p: number[]) => page.evaluate(([x, y, z]) => {
  const { camera, canvas } = (window as any).room.scene, r = canvas.getBoundingClientRect(); camera.updateMatrixWorld();
  const q = camera.position.clone().set(x, y, z).project(camera); return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
}, p);
const overlay = (page: Page) => page.locator(".rv-overlay");

for (const id of ["rolighed", "nyhavn"]) {
  test(`${id}: click the floor, go to the desk, open and close the manuscript`, async ({ page }) => {
    await enter(page, id);
    // The free piece of floor nearest the visitor that can be seen; hovering marks it
    const from = await place(page), spots = await page.evaluate(() => { const s = (window as any).room.scene, [x, , z] = s.camera.position.toArray(), out: number[][] = []; for (let d = 1.8; d < 4; d += .2) for (const e of [0, .3, -.3, .6, -.6]) if (s.ground.free([x + e, z - d])) out.push([x + e, 0, z - d]); return out; });
    let spot: number[] | null = null, at = { x: 0, y: 0 };
    for (const p of spots) { at = await onScreen(page, p); await page.mouse.move(at.x, at.y); if (await page.evaluate(() => (window as any).room.scene.marker.visible)) { spot = p; break; } }
    expect(spot).not.toBeNull(); await page.mouse.click(at.x, at.y); await rest(page);
    expect(far(await place(page), spot!)).toBeLessThan(.15); expect(far(await place(page), from)).toBeGreaterThan(1);
    await act(page, "desk").click(); await rest(page);
    await expect(page.locator(".mv-tip").first()).toHaveText("Klik på manuskriptet for at åbne det.");
    const ms = await page.evaluate(() => (window as any).room.scene.def.manuscript.at), m = await onScreen(page, ms);
    await page.mouse.click(m.x, m.y);
    await expect(overlay(page)).toBeVisible(); await page.evaluate(() => (window as any).room.manuscript.ready);
    await page.keyboard.press("Escape"); await expect(overlay(page)).toBeHidden();
    // Back in the same place, and the keyboard works at once
    await expect(stage(page)).toBeFocused(); await page.keyboard.press("Enter"); await expect(overlay(page)).toBeVisible();
  });
  test(`${id}: everything can be visited, and nobody ends up inside the furniture`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await enter(page, id);
    const wrong = await page.evaluate(async () => {
      const v = (window as any).room, s = v.scene, bad: string[] = [], start = s.camera.position.clone();
      if (!s.ground.free([start.x, start.z])) bad.push("start");
      for (const name of s.room.things.keys()) {
        s.jump(s.def.start); v.visit(name); while (!s.resting) await new Promise(requestAnimationFrame);
        const p = s.camera.position; if (!s.ground.free([p.x, p.z], .17)) bad.push(`${name}: stands inside something`);
        const box = s.room.things.get(name).group; let shown = false; s.camera.updateMatrixWorld();
        box.updateWorldMatrix(true, true); box.traverse((o: any) => { if (o.isMesh) { const q = o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere), c = q.center.clone().applyMatrix4(o.matrixWorld).project(s.camera); if (Math.abs(c.x) < 1 && Math.abs(c.y) < 1 && c.z < 1) shown = true; } });
        if (!shown) bad.push(`${name}: not in view`);
      }
      return bad;
    });
    expect(wrong).toEqual([]);
  });
  test(`${id}: walking by keyboard stops at walls and furniture`, async ({ page }) => {
    await enter(page, id); await stage(page).focus(); const from = await place(page);
    await page.keyboard.down("ArrowUp"); await expect.poll(async () => far(await place(page), from)).toBeGreaterThan(.5);
    await page.waitForTimeout(2500); await page.keyboard.up("ArrowUp");
    const ok = await page.evaluate(() => { const s = (window as any).room.scene, p = s.camera.position; return s.ground.free([p.x, p.z]) && s.resting; }); expect(ok).toBe(true);
    const here = await place(page); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(200); expect(far(await place(page), here)).toBe(0);
  });
}

test("a thing in the list is explained, and certainty is shown in colour", async ({ page }) => {
  await enter(page, "rolighed"); await act(page, "thing:inkset").click(); await rest(page);
  const card = page.locator(".rv-card"); await expect(card).toContainText("Blækhus og stålpen"); await expect(card).toContainText("Tilføjet"); await expect(card).toContainText("HCA/XIII-25");
  const legend = page.locator(".rv-legend"); await expect(legend).toBeHidden(); const plain = await page.evaluate(() => (window as any).room.scene.picture());
  await act(page, "evidence").click(); await expect(legend).toBeVisible(); await expect(act(page, "evidence")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => (window as any).room.scene.picture())).not.toBe(plain);
  await act(page, "evidence").click(); await expect(legend).toBeHidden(); expect(await page.evaluate(() => (window as any).room.scene.picture())).toBe(plain);
});
test("the language follows from the entrance to the room, the manuscript and back", async ({ page }) => {
  await page.goto("/"); await expect(page.locator("h1")).toHaveText("H.C. Andersens skrivesteder");
  await act(page, "language").click(); await expect(page.locator("h1")).toHaveText("Hans Christian Andersen's writing rooms");
  await page.locator('a[href="#nyhavn"]').click(); await expect(page).toHaveURL(/#nyhavn$/); await ready(page);
  await expect(act(page, "desk")).toHaveText("Go to the desk"); await act(page, "open").click();
  await page.evaluate(() => (window as any).room.manuscript.ready); await expect(overlay(page)).toContainText("Leaf 1");
  await overlay(page).locator('[data-action="language"]').click(); await page.keyboard.press("Escape");
  await expect(overlay(page)).toBeHidden(); await expect(act(page, "desk")).toHaveText("Gå til skrivebordet");
  await act(page, "all").click(); await expect(page.locator("h1")).toHaveText("H.C. Andersens skrivesteder"); await expect(page.locator(".home-rooms li")).toHaveCount(2);
});
test("the entrance shows its pictures and leads to the manuscript alone", async ({ page }) => {
  await page.goto("/?lang=en"); await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0) && document.images.length)).toBe(2);
  await page.locator(".home-ms a").click(); await expect(page).toHaveURL(/manuscript\.html\?lang=en/); await page.evaluate(() => (window as any).viewer.ready); await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
