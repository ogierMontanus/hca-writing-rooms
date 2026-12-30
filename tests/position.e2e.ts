import { test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

/** Straight views from above for tools/check_position.py, which measures them against the photos. */
test("views from above in four states", async ({ page }) => {
  await page.goto("/manuscript.html");
  await page.waitForFunction(() => (window as any).viewer); await page.evaluate(() => (window as any).viewer.ready);
  const shots = await page.evaluate(() => {
    const s = (window as any).viewer.scene, v: Map<string, number> = s.state.value, h = s.hingeX, out: Record<string, unknown> = { hinge: h };
    const recto = [-5, -5, 226, 281], verso = [2 * h - 226, -5, 2 * h + 5, 281];
    for (const [name, set, box] of [["A-down", {}, recto], ["A-lifted", { A: 1, strip: 1 }, recto], ["B-down", { leaf1: 1 }, verso], ["B-lifted", { leaf1: 1, B: 1 }, verso]] as [string, Record<string, number>, number[]][]) {
      for (const id of v.keys()) v.set(id, set[id] ?? 0);
      out[name] = { box, url: s.snapshotFromAbove(box, 5) };
    }
    return out as any;
  });
  mkdirSync("test-results/position", { recursive: true });
  for (const [name, shot] of Object.entries<any>(shots)) if (shot.url) { writeFileSync(`test-results/position/${name}.png`, Buffer.from(shot.url.split(",")[1], "base64")); delete shot.url; }
  writeFileSync("test-results/position/views.json", JSON.stringify(shots, null, 1));
});
