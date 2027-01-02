import { expect, test, type Page } from "@playwright/test";
import { withExtraPiece } from "./data";

const WORDS = {
  da: { recto: "Blad 1, forside", verso: "Blad 1, bagside", up: "løftet", down: "ligger på", A: "2. overklæbning på 1 recto", strip: "1. overklæbning på 1 recto (strimmel)", now: "Nu på blad 14 recto", liftOne: "Løft", lowerOne: "Læg ned", B: "Overklæbning på 1 verso", lift: "Løft overklæbning", lower: "Læg overklæbning ned" },
  en: { recto: "Leaf 1, front", verso: "Leaf 1, back", up: "lifted", down: "in place", A: "2nd section pasted over 1 recto", strip: "1st section pasted over 1 recto (strip)", now: "Now on leaf 14 recto", liftOne: "Lift", lowerOne: "Lower", B: "Section pasted over 1 verso", lift: "Lift pasted section", lower: "Lower pasted section" },
};
const problems = new WeakMap<Page, string[]>();

async function open(page: Page, query = ""): Promise<void> {
  const list: string[] = [];
  problems.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") list.push(m.text()); });
  await page.goto(`/manuscript.html${query}`);
  await page.waitForFunction(() => (window as any).viewer); await page.evaluate(() => (window as any).viewer.ready);
}
test.afterEach(async ({ page }) => { expect(problems.get(page) ?? []).toEqual([]); });

const status = (page: Page) => page.getByRole("status");
const stage = (page: Page) => page.locator(".mv-stage");
const act = (page: Page, name: string) => page.locator(`[data-action="${name}"]`);
const value = (page: Page, id: string) => page.evaluate((i) => (window as any).viewer.scene.state.get(i), id);
/** Screen position of a point in mm; x and y as in the data file, or on the left page with a negative x. */
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const { camera, canvas } = (window as any).viewer.scene, r = canvas.getBoundingClientRect();
  camera.updateMatrixWorld();
  const p = camera.position.clone().set(x, -y!, 1).project(camera);
  return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
}, [x, y]);
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, drop = true) {
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  if (drop) await page.mouse.up();
}

for (const lang of ["da", "en"] as const) {
  const w = WORDS[lang];
  test(`mouse, ${lang}: find, lift and turn`, async ({ page }) => {
    await open(page, `?lang=${lang}`);
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.down}. ${w.strip}: ${w.down}`);
    const a = await at(page, 120, 120);
    await page.mouse.move(a.x, a.y);
    await expect(page.locator(".mv-tip")).toHaveText(w.A);
    await page.mouse.click(a.x, a.y);
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.up}. ${w.strip}: ${w.down}`);
    await expect(act(page, "lift:A")).toHaveText(`${w.lowerOne}: ${w.A}`);
    await drag(page, await at(page, -190, 120), await at(page, 190, 120));
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.down}. ${w.strip}: ${w.down}`);
    await act(page, "next").click();
    await expect(status(page)).toHaveText(`${w.verso}. ${w.B}: ${w.down}`);
    await drag(page, await at(page, -180, 230), await at(page, 180, 230));
    await expect(status(page)).toHaveText(`${w.verso}. ${w.B}: ${w.up}`);
    await act(page, "lift:B").click();
    await expect(status(page)).toHaveText(`${w.verso}. ${w.B}: ${w.down}`);
    await drag(page, await at(page, -180, 60), await at(page, 180, 60));       // the leaf itself
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.down}. ${w.strip}: ${w.down}`);
  });

  test(`keyboard, ${lang}: everything without a mouse`, async ({ page }) => {
    await open(page, `?lang=${lang}`);
    await page.keyboard.press("Tab");
    await expect(stage(page)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.up}. ${w.strip}: ${w.down}`);
    await page.keyboard.press("ArrowRight");                                     // lowers first, then turns
    await expect(status(page)).toHaveText(`${w.verso}. ${w.B}: ${w.down}`);
    expect(await value(page, "A")).toBe(0);
    await page.keyboard.press("ArrowUp");
    await expect(status(page)).toHaveText(`${w.verso}. ${w.B}: ${w.up}`);
    await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowLeft");
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.down}. ${w.strip}: ${w.down}`);
    await act(page, "lift:A").focus();
    await page.waitForFunction(() => (window as any).viewer.scene.sheets.get("A").outline.visible);   // focus outlines the section
    await page.keyboard.press("Enter");
    await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.up}. ${w.strip}: ${w.down}`);
  });
}

test("the stages, the marks and the language switch", async ({ page }) => {
  await open(page);
  await act(page, "next").click();
  await expect(status(page)).toContainText("bagside");
  await act(page, "highlight:blue-edits").click();
  await expect(status(page)).toHaveText("Blad 1, forside. 2. overklæbning på 1 recto: ligger på. 1. overklæbning på 1 recto (strimmel): ligger på");
  await expect(act(page, "highlight:blue-edits")).toHaveAttribute("aria-pressed", "true");
  await act(page, "stage:0").click();
  await expect(status(page)).toHaveText("Blad 1, forside. 2. overklæbning på 1 recto: løftet. 1. overklæbning på 1 recto (strimmel): løftet");
  await expect(act(page, "highlight:blue-edits")).toHaveAttribute("aria-pressed", "false");
  await act(page, "stage:1").click();
  await expect(status(page)).toHaveText("Blad 1, forside. 2. overklæbning på 1 recto: løftet. 1. overklæbning på 1 recto (strimmel): ligger på");
  await act(page, "stage:2").click();
  await expect(status(page)).toHaveText("Blad 1, forside. 2. overklæbning på 1 recto: ligger på. 1. overklæbning på 1 recto (strimmel): ligger på");
  await expect(act(page, "mark")).toHaveAttribute("aria-pressed", "true");
  await act(page, "stage:3").click();
  await expect(act(page, "highlight:blue-edits")).toHaveAttribute("aria-pressed", "true");
  await act(page, "language").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(act(page, "language")).toBeFocused();
  await expect(act(page, "highlight:blue-edits")).toHaveText("Blue edits");
  expect(page.url()).toContain("lang=en");
});

for (const lang of ["da", "en"] as const) test(`the strip, ${lang}: says that it is on leaf 14 today, and shows the photo`, async ({ page }) => {
  const w = WORDS[lang], tag = page.locator(".mv-today");
  await open(page, `?lang=${lang}`);
  await expect(tag).toBeHidden();
  await expect(page.locator('[data-piece="strip"] .mv-now')).toContainText(w.now);
  await act(page, "lift:A").click();
  await expect(tag).toContainText(w.now);
  const p = await at(page, 100, 30);
  await page.waitForFunction(() => (window as any).viewer.scene.state.atRest);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator(".mv-tip")).toHaveText(w.strip);
  await page.mouse.click(p.x, p.y);
  await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.up}. ${w.strip}: ${w.up}`);
  await expect(tag).toBeVisible();
  await act(page, "today").click();
  const photo = page.locator("dialog.mv-photo img");
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(500);
  await page.keyboard.press("Escape");
  await expect(photo).toHaveCount(0);
  await act(page, "lift:A").click();                                             // the strip goes down first
  await expect(status(page)).toHaveText(`${w.recto}. ${w.A}: ${w.down}. ${w.strip}: ${w.down}`);
  await expect(tag).toBeHidden();
});

test("rotating the table leaves the paper alone", async ({ page }) => {
  await open(page);
  const before = await page.evaluate(() => (window as any).viewer.scene.camera.position.toArray());
  const from = await at(page, -100, 100);
  await drag(page, from, { x: from.x + 120, y: from.y - 60 });
  const after = await page.evaluate(() => (window as any).viewer.scene.camera.position.toArray());
  expect(Math.hypot(...before.map((v: number, i: number) => v - after[i]))).toBeGreaterThan(20);
  expect(await value(page, "A")).toBe(0);
  await act(page, "reset").click();
  const reset = await page.evaluate(() => (window as any).viewer.scene.camera.position.toArray());
  reset.forEach((v: number, i: number) => expect(v).toBeCloseTo(before[i], 3));
});

test("zoom buttons and keys move the camera closer and back", async ({ page }) => {
  await open(page);
  const distance = () => page.evaluate(() => { const s = (window as any).viewer.scene; return s.camera.position.distanceTo(s.controls.target); });
  const start = await distance();
  await act(page, "zoom-in").click();
  expect(await distance()).toBeCloseTo(start / 1.3, 1);
  await act(page, "zoom-out").click();
  expect(await distance()).toBeCloseTo(start, 1);
  await stage(page).press("+");
  expect(await distance()).toBeLessThan(start);
});

test("an extra piece needs nothing but the data file, and layers never cut through each other", async ({ page }) => {
  await page.route("**/manuscript.json", (r) => r.fulfill({ json: withExtraPiece() }));
  await open(page);
  await expect(act(page, "lift:C")).toHaveText("Løft: Prøvestykke");
  const p = await at(page, 100, 110);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator(".mv-tip")).toHaveText("Prøvestykke");
  await act(page, "lift:A").click();                                             // the piece on top has to come along
  await expect(status(page)).toHaveText("Blad 1, forside. Prøvestykke: løftet. 2. overklæbning på 1 recto: løftet. 1. overklæbning på 1 recto (strimmel): ligger på");
  await act(page, "lift:C").click();                                             // and it cannot go down under A
  await expect(status(page)).toHaveText("Blad 1, forside. Prøvestykke: ligger på. 2. overklæbning på 1 recto: ligger på. 1. overklæbning på 1 recto (strimmel): ligger på");

  const crossings = await page.evaluate(() => {
    const s = (window as any).viewer.scene, v: Map<string, number> = s.state.value, hinge = s.hingeX, bad: string[] = [];
    // Highest point of the sheets that lie still, on either side of the spine
    const flat = (id: string, side: number) => { const q = s.sheets.get(id).mesh.geometry.attributes.position; let z = -9;
      for (let i = 0; i < q.count; i++) if ((q.getX(i) - hinge) * side > 0) z = Math.max(z, q.getZ(i)); return z; };
    const run = (moving: string, rest: Record<string, number>, still: string[]) => {
      for (let t = 0; t <= 1.0001; t += 0.02) {
        for (const id of v.keys()) v.set(id, rest[id] ?? 0);
        v.set(moving, Math.min(1, t)); s.place();
        const q = s.sheets.get(moving).mesh.geometry.attributes.position;
        for (const side of [1, -1]) { const top = Math.max(-0.99, ...still.map((id) => flat(id, side)));
          for (let i = 0; i < q.count; i++) if ((q.getX(i) - hinge) * side > 0.3 && q.getZ(i) <= top) { bad.push(`${moving} ${t.toFixed(2)}`); break; } }
      }
    };
    run("C", {}, ["leaf1", "strip", "A"]); run("A", { C: 1 }, ["leaf1", "strip", "C"]); run("strip", { C: 1, A: 1 }, ["leaf1", "A", "C"]); run("B", { leaf1: 1 }, ["leaf1", "A"]); run("leaf1", {}, []);
    return bad;
  });
  expect(crossings.length ? crossings : []).toEqual([]);
});

test("missing data gives a message, not an empty page", async ({ page }) => {
  await page.goto("/manuscript.html?ms=findes-ikke");
  await expect(page.getByRole("alert")).toHaveText("Manuskriptet kunne ikke hentes. Kontrollér forbindelsen, og indlæs siden igen.");
});

test("links each side to its page in the edition, in a new tab", async ({ page }) => {
  await open(page, "?ms=iisjomfruen");
  const links = page.locator(".mv-edition a");
  await expect(links).toHaveCount(8);
  await expect(links.first()).toHaveAttribute("href", "https://beta.auh.sdu.dk/opm/iisjomfruen/iisjomfruen_kladden/facs/001.html");
  for (const a of await links.all()) { await expect(a).toHaveAttribute("target", "_blank"); await expect(a).toHaveAttribute("rel", "noopener"); }
  await expect(page.locator(".mv-edition").first()).toHaveText("Faksimile på beta.auh.sdu.dk/opm: forside · bagside");
});

test("refers to the manuscript description where it is published, in a new tab", async ({ page }) => {
  await open(page, "?ms=iisjomfruen");
  const link = page.locator(".mv-msdesc a");
  await expect(link).toHaveText("Manuskriptbeskrivelse");
  await expect(link).toHaveAttribute("href", "https://beta.auh.sdu.dk/opm/iisjomfruen/msDesc/001.html");
  await expect(link).toHaveAttribute("target", "_blank");
  await open(page, "?ms=kometen-kladde1");
  await expect(page.locator(".mv-msdesc")).toHaveCount(0);
});

test("a missing image is named", async ({ page }) => {
  await page.route("**/B-back.jpg", (r) => r.abort());
  await page.goto("/manuscript.html");
  await expect(page.getByRole("alert")).toHaveText("Et af billederne kunne ikke hentes: B-back.jpg");
  await expect(act(page, "next")).toBeVisible();
});

test("reduced motion moves in one step", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await act(page, "next").click();
  await expect(status(page)).toContainText("bagside", { timeout: 1000 });
});

test("can be embedded, closed and opened again", async ({ page }) => {
  await open(page);
  const log = await page.evaluate(async () => {
    const { viewer } = window as any, box = document.createElement("div"), start = document.createElement("button"), log: string[] = [];
    box.style.cssText = "position:fixed;inset:0;z-index:9"; document.body.append(start, box);
    const V = viewer.constructor, second = new V(box, { manuscriptUrl: "manuscripts/iisjomfruen/manuscript.json", lang: "en", closable: true });
    second.addEventListener("close", () => log.push("close"));
    await second.ready; start.focus(); second.open();
    log.push(String(box.contains(document.activeElement)));
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    log.push(String(document.activeElement === start), String(box.querySelector<HTMLElement>(".mv")!.hidden));
    second.dispose(); log.push(String(box.childElementCount));
    return log;
  });
  expect(log).toEqual(["true", "close", "true", "true", "0"]);
});

test("leads back to the entrance and to the work's manuscripts", async ({ page }) => {
  await open(page, "?ms=kometen-kladde1&lang=en");
  await expect(act(page, "next")).toBeVisible();
  const home = page.locator('[data-nav="home"]'), group = page.locator('[data-nav="work"]');
  await expect(home).toHaveAttribute("href", "./?lang=en");
  await expect(group).toHaveText("← “The Comet”: all 4 manuscripts");
  await act(page, "language").click();
  await expect(home).toHaveAttribute("href", "./");
  await expect(group).toContainText("alle 4 manuskripter");
  await group.click();
  await expect(page).toHaveURL(/#vaerker\/kometen$/);
  await expect(page.locator('[data-section="kometen"] h2')).toBeInViewport();
});

test("a folded letter frames Unfold in red and links to it from both texts", async ({ page }) => {
  await open(page, "?ms=den-sidste-perle-renskrift1");
  const unfold = act(page, "unfold"), caption = act(page, "unfold-caption"), tip = act(page, "unfold-tip");
  await expect(unfold).toHaveClass(/mv-call/);
  await expect(page.locator(".mv-tip")).toHaveText("Klik på ”Fold ud” for at folde brevet ud trin for trin.");
  const first = await page.locator(".mv-caption h2").textContent();
  await caption.click();
  await expect(page.locator(".mv-caption h2")).not.toHaveText(first!);
  await expect(caption).toBeFocused();
  const second = await page.locator(".mv-caption h2").textContent();
  await tip.click();
  await expect(page.locator(".mv-caption h2")).not.toHaveText(second!);
  await page.evaluate(() => (window as any).viewer.scene.foldTo(0));
  await expect(unfold).not.toHaveClass(/mv-call/);
  await expect(caption).toBeHidden();
  await expect(tip).toHaveCount(0);
});

test("on a narrow screen the caption of a folded letter is not covered", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await open(page, "?ms=den-sidste-perle-renskrift1");
  await act(page, "unfold-caption").click({ trial: true });   // fails if the canvas lies over the link
});
