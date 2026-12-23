import { expect, test } from "@playwright/test";
import jsQR from "jsqr";
import { both, importQuiz, join, openRoom, phone, register, visitor, watch } from "./helpers";

for (const theme of ["Dusk", "Ocean", "Study"]) {
  test(`${theme} palette on the host screen and a phone`, async ({ browser }) => {
    const host = await visitor(browser);
    const player = await visitor(browser, phone);
    const problems: string[] = [];
    watch(host, problems, "host");
    watch(player, problems, "player");
    await host.emulateMedia({ reducedMotion: "reduce" });
    await player.emulateMedia({ reducedMotion: "reduce" });
    await register(host);
    const quizId = await importQuiz(host);
    await host.getByRole("button", { name: /Quiz appearance/ }).click();
    const swatch = host.getByRole("button", { name: theme, exact: true });
    await swatch.click();
    await expect(swatch).toHaveAttribute("aria-pressed", "true");
    await host.getByRole("button", { name: "Close dialog" }).click();
    await expect(host.getByText("Saved", { exact: true })).toBeVisible();
    const code = await openRoom(host, quizId);
    await join(player, code, "Asha");
    await expect(host.getByText("1 player joined")).toBeVisible();
    await both(host, `${theme.toLowerCase()}-host-lobby`);
    await host.getByRole("button", { name: "Start quiz" }).click();
    await expect(player.getByRole("button", { name: /Lock in my answer/ })).toBeVisible();
    await both(host, `${theme.toLowerCase()}-host-question`);
    await player.getByRole("button", { name: /100 C/ }).focus();
    await player.keyboard.press("Tab");
    await player.keyboard.press("Shift+Tab");
    const ring = await player.evaluate(() => {
      const style = getComputedStyle(document.activeElement!);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(ring, "focus is visible on an answer").toBe(true);
    await both(player, `${theme.toLowerCase()}-phone-question`);
    expect(problems).toEqual([]);
  });
}

test("the QR code on a small screen decodes to the join link", async ({ browser }) => {
  const host = await visitor(browser);
  await register(host);
  const code = await openRoom(host, await importQuiz(host));
  await host.setViewportSize(phone);
  // the lobby fades in, so look again until the code is fully drawn
  await expect(async () => {
  const png = await host.getByRole("img", { name: /Scan QR code/ }).first().screenshot({ scale: "css" });
  const { data, width, height } = await host.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return { data: Array.from(context.getImageData(0, 0, image.width, image.height).data), width: image.width, height: image.height };
  }, png.toString("base64"));
  expect(width).toBeLessThanOrEqual(160);
  expect(jsQR(new Uint8ClampedArray(data), width, height)?.data).toBe(`http://localhost:3100/play/${code}`);
  }).toPass({ timeout: 15_000 });
});
