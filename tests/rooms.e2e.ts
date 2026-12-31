import { expect, test, type Page } from "@playwright/test";
import { raw } from "./data";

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
  await act(page, "all").click(); await expect(page.locator(".home-rooms li")).toHaveCount(2); await expect(page.locator("h1")).toHaveText("H.C. Andersens skrivesteder");
});
test("the entrance shows its pictures and leads to the manuscript alone", async ({ page }) => {
  await page.goto("/?lang=en"); await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0) && document.images.length)).toBe(2);
  await page.locator('.ov-works a[data-work="iisjomfruen"]').click(); await expect(page).toHaveURL(/\?lang=en#vaerker\/iisjomfruen$/);
  await page.locator('.ov-ms a[href$="ms=iisjomfruen"]').click(); await expect(page).toHaveURL(/manuscript\.html\?lang=en/); await page.waitForFunction(() => (window as any).viewer); await page.evaluate(() => (window as any).viewer.ready); await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
test("the entrance lists each work with its title and number of manuscripts, nothing more", async ({ page }) => {
  await page.goto("/"); const works = page.locator(".ov-works li");
  await expect(works.filter({ hasText: "Kometen" })).toHaveText("Kometen4 manuskripter");
  await expect(works.filter({ hasText: "Psychen" })).toHaveText("Psychen2 manuskripter");   // the fair copy without a model counts too
  await expect(page.locator(".home-ms img, .home-ms .ov-ms")).toHaveCount(0);
  await page.locator(".ov-ways a", { hasText: "Efter samling" }).click(); await expect(page).toHaveURL(/#samlinger$/); await expect(page.locator("h1")).toHaveText("Manuskripterne efter samling");
});
test("a manuscript without a model points to the owner's rights and to EHDM", async ({ page }) => {
  await page.goto("/#vaerker/psychen"); const card = page.locator('.ov-ms[data-ms="psychen-renskrift"]');
  await expect(card).toContainText("Ingen 3D-model"); await expect(card).toContainText("rettighederne til det og til gengivelser af det ligger hos ejeren");
  await expect(card.locator("a")).toHaveCount(1);
  const link = card.locator("a"); await expect(link).toHaveAttribute("href", /^https:\/\/beta\.auh\.sdu\.dk\/opm\/psychen\//); await expect(link).toHaveAttribute("target", "_blank");
  await page.goto("/#samlinger/knuthenborg"); await expect(page.locator('[data-section="knuthenborg"] .ov-ms')).toHaveCount(1);
  await expect(page.locator('[data-section="knuthenborg"] h2')).toBeFocused();
});
test("a collection with more than five manuscripts can be narrowed down by work, kind and search", async ({ page }) => {
  await page.route("**/manuscripts/overview.json", async (r) => {
    const o = await (await r.fetch()).json(), col = o.manuscripts.filter((m: { collection: string }) => m.collection === "collin");
    o.manuscripts.push(...col.map((m: { id: string }) => ({ ...m, id: `${m.id}-kopi` }))); return r.fulfill({ json: o });
  });
  await page.goto("/#samlinger/collin"); const section = page.locator('[data-section="collin"]'), shown = section.locator(".ov-ms:visible");
  const all = await section.locator(".ov-ms").count(); expect(all).toBeGreaterThan(5);
  await expect(shown).toHaveCount(all); await expect(section.locator(".ov-status")).toHaveText(`Alle ${all} vises`);
  const work = section.locator('[data-filter="work"]').first();
  if (await work.evaluate((e) => e.tagName) === "SELECT") await work.selectOption("kometen"); else await section.locator('[data-filter="work"][data-value="kometen"]').click(); await expect(shown).toHaveCount(6);   // three manuscripts of Kometen in the collection, each twice
  await section.locator('[data-filter="kind"][data-value="renskrift"]').click(); await expect(shown).toHaveCount(2); await expect(section.locator(".ov-status")).toHaveText(`2 af ${all} vises`);
  await section.locator('[data-filter="q"]').fill("Psychen"); await expect(shown).toHaveCount(0); await expect(section.locator(".ov-none")).toBeVisible();
  await section.locator(".ov-none button").click(); await expect(shown).toHaveCount(all); await expect(section.locator('[data-filter="q"]')).toHaveValue("");
  await expect(page.locator('[data-section="nks"] .ov-filters')).toHaveCount(0);   // one manuscript: no menu
});

/** The list cut down to Iisjomfruen, so that a test decides for itself how many manuscripts there are. */
const onlyOne = (page: Page) => page.route("**/manuscripts/index.json", async (r) => r.fulfill({ json: (await (await r.fetch()).json()).filter((m: { id: string }) => m.id === "iisjomfruen") }));

/** Makes a second manuscript appear in the list: a copy of Iisjomfruen under another id and name, with its images. */
async function secondManuscript(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route("**/manuscripts/index.json", async (r) => {
    const list = (await (await r.fetch()).json()).filter((m: { id: string }) => m.id === "iisjomfruen"), copy = structuredClone(list[0]);
    copy.id = "proeve"; copy.name = { da: "Prøvemanuskript", en: "Test manuscript" }; copy.desk.label = { da: "Prøvemanuskript, blad 1", en: "Test manuscript, leaf 1" };
    return r.fulfill({ json: [...list, copy] });
  });
  await page.route("**/manuscripts/proeve/**", async (r) => {
    asked.push(r.request().url().split("/").pop()!);
    if (r.request().url().endsWith("manuscript.json")) return r.fulfill({ json: { ...raw(), id: "proeve", name: { da: "Prøvemanuskript", en: "Test manuscript" } } });
    return r.fulfill({ response: await r.fetch({ url: r.request().url().replace("/proeve/", "/iisjomfruen/") }) });
  });
  return asked;
}

test("every manuscript with a model can be opened from the overview by collection", async ({ page }) => {
  await page.goto("/#samlinger"); const links = page.locator(".ov-ms a[href*='ms=']");
  const ids = await page.evaluate(() => fetch("manuscripts/index.json").then((r) => r.json()).then((l: { id: string }[]) => l.map((m) => m.id)));
  await expect(links).toHaveCount(ids.length);
  await page.locator('.ov-ms a[href$="ms=kometen-kladde2"]').click(); await expect(page).toHaveURL(/manuscript\.html\?ms=kometen-kladde2$/);
  await page.waitForFunction(() => (window as any).viewer); await page.evaluate(() => (window as any).viewer.ready);
});
for (const id of ["rolighed", "nyhavn"]) {
  test(`${id}: another manuscript can be chosen at the desk`, async ({ page }) => {
    const asked = await secondManuscript(page); await page.emulateMedia({ reducedMotion: "reduce" }); await enter(page, id);
    const choose = page.locator('[data-action="choose"]'); await expect(choose.locator("option")).toHaveText(["Kladden til ”Iisjomfruen”", "Prøvemanuskript"]);
    await act(page, "desk").click(); await rest(page); await expect(page.locator(".mv-tip").first()).toContainText("vælg et andet");
    const parts = () => page.evaluate(() => { const g = (window as any).room.scene.room.group; let sheets = 0; g.traverse((o: any) => { if (o.isMesh && o.userData.thing === "manuscript") sheets++; }); return [g.children.length, sheets]; });
    const before = await parts(); expect(before[1]).toBe(2);
    await choose.selectOption("proeve"); await expect(page).toHaveURL(/\?ms=proeve#/); await expect(choose).toBeFocused();
    await expect.poll(() => asked.filter((f) => f.endsWith(".jpg")).sort()).toEqual(["A-front.jpg", "leaf1-front.jpg"]);
    await expect.poll(() => page.evaluate(() => (window as any).room.scene.room.things.get("manuscript").thing.label.da)).toBe("Prøvemanuskript, blad 1");
    expect(await parts()).toEqual(before);   // the first manuscript is gone from the desk, not lying under the new one
    await act(page, "thing:manuscript").click(); await expect(page.locator(".rv-card")).toContainText("lagt på bordet til modellen");
    await act(page, "open").click(); await page.evaluate(() => (window as any).room.manuscript.ready);
    expect(asked).toContain("manuscript.json"); await page.keyboard.press("Escape"); await expect(overlay(page)).toBeHidden();
    // The choice follows into the other room
    await act(page, "all").click(); await page.locator(`a[href="#${id === "rolighed" ? "nyhavn" : "rolighed"}"]`).click(); await ready(page);
    await expect(page.locator('[data-action="choose"]')).toHaveValue("proeve");
  });
}
test("with one manuscript there is nothing to choose", async ({ page }) => {
  await onlyOne(page); await enter(page, "rolighed"); await expect(act(page, "open")).toBeVisible(); await expect(page.locator('[data-action="choose"]')).toHaveCount(0);
});

/** Stands in for the museum's servers, so that the tests neither need nor load them. */
async function museum(page: Page, ok = true): Promise<string[]> {
  const asked: string[] = [], svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="teal"/></svg>';
  await page.route(/stmuseumwebdata|images\.obm\.dk/, (r) => { asked.push(r.request().url()); return r.fulfill(ok ? { contentType: "image/svg+xml", body: svg } : { status: 404, body: "" }); });
  return asked;
}
const gallery = (page: Page) => page.locator(".rv-gallery");

test("resting the pointer on a thing fills the box, and the box opens its photos", async ({ page }) => {
  const asked = await museum(page); await enter(page, "nyhavn"); await act(page, "desk").click(); await rest(page);
  const at = await page.evaluate(() => { const g = (window as any).room.scene.room.things.get("smaating").group, m = g.children[0]; m.geometry.computeBoundingSphere(); g.updateMatrixWorld(true); return m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld).toArray(); });
  const p = await onScreen(page, at); await page.mouse.move(p.x, p.y); const box = act(page, "photos");
  await expect(box).toContainText("Brillefoderal, forstørrelsesglas"); await expect(box).toContainText("Se 5 fotos");
  // Straight down to the box, across chair and floor: it still shows the same thing
  const b = (await box.boundingBox())!; await page.mouse.move(b.x + 80, b.y + 20, { steps: 12 }); await expect(box).toContainText("Brillefoderal");
  expect(asked).toEqual([]); await page.mouse.down(); await page.mouse.up();
  await expect(gallery(page).locator("figure")).toHaveCount(5); await expect(gallery(page)).toContainText("HCA/XIII-38-B"); expect(asked).toHaveLength(5);
  await expect(gallery(page).locator("a").first()).toHaveAttribute("href", "https://samlinger.museumodense.dk/HCA/XIII-90");
  await page.keyboard.press("Escape"); await expect(gallery(page)).toHaveCount(0); await expect(box).toBeFocused();
});
test("every photographed object is a thing in the room, and every numbered thing has a photo", async ({ page }) => {
  await enter(page, "nyhavn", "?lang=en");
  const wrong = await page.evaluate(() => { const v = (window as any).room; return [...v.scene.room.things.values()].filter(({ thing: t }: any) => {
    const no = [...(t.note?.da ?? "").matchAll(/\b((?:[XVI]+|A|19\d\d)[-\/][\dA-Z-]+)/g)].map((m: any) => m[1]), have = v.def.photos(t).map((p: any) => p.no ?? ""); return no.some((n) => !have.some((x: string) => x.startsWith(`HCA/${n}`)));
  }).map(({ thing: t }: any) => t.id); });
  expect(wrong).toEqual([]);
});
test("a photo that cannot be fetched is replaced by a message", async ({ page }) => {
  await museum(page, false); await enter(page, "nyhavn", "?lang=en"); await act(page, "thing:desk").click(); await act(page, "photos").click();
  await expect(gallery(page).getByRole("alert")).toHaveText("The picture could not be loaded."); await act(page, "close-gallery").click(); await expect(gallery(page)).toHaveCount(0);
  problems.set(page, problems.get(page)!.filter((m) => !m.includes("404")));
});
test("Rolighed is grey apart from what was added, and shows its source", async ({ page }) => {
  const asked = await museum(page); await enter(page, "rolighed");
  const colour = (view: string) => page.evaluate(async (view) => {
    const s = (window as any).room.scene; s.jump(s.def[view]); const i = new Image(); i.src = s.picture(); await i.decode();
    const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d")!; g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.max(d[k]!, d[k + 1]!, d[k + 2]!) - Math.min(d[k]!, d[k + 1]!, d[k + 2]!) > 6) n++; return n / (d.length / 4);
  }, view);
  expect(await colour("start")).toBeLessThan(.01); expect(await colour("desk")).toBeGreaterThan(.02);
  await act(page, "pictures").click(); await expect(gallery(page).locator("img")).toHaveCount(2); await expect(gallery(page)).toContainText("15. august 1875, s. 442");
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".rv-gallery img")].every((i) => i.naturalWidth > 1000))).toBe(true); expect(asked).toEqual([]);
});

test("the view over the Sound shows the poem", async ({ page }) => {
  await page.goto("/#rolighed");
  await page.waitForFunction(() => (window as any).room?.scene);
  await page.evaluate(() => (window as any).room.ready);
  await page.locator('[data-action="source"]').click();
  const c = (await page.locator("canvas").first().boundingBox())!;
  const [x, y] = await page.evaluate(() => { const s = (window as any).room.scene; s.camera.updateMatrixWorld(); const v = s.camera.position.clone().set(1.75, 1.45, -.6).project(s.camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; }) as [number, number];
  await page.mouse.click(c.x + x * c.width, c.y + y * c.height);
  const poem = page.locator("dialog.rv-poem");
  await expect(poem).toContainText("Mit Hjem i Hjemmet, hvor bag Hyldens Hang");
  await expect(poem.locator("p:not(.rv-credit)")).toHaveCount(6);
  await page.keyboard.press("Escape");
  await expect(poem).toHaveCount(0);
  await page.locator('[data-action="read"]').click();
  await expect(poem).toBeVisible();
});
