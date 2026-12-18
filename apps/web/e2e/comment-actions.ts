import type { Locator } from "@playwright/test";
import { expect } from "./fixtures";

export async function expectPaperSendButton(button: Locator) {
  await expect(button).toBeEnabled();
  await expect(button).toHaveCSS("box-shadow", "none");
  await expect(button).toHaveCSS("border-radius", "8px");
  await expect(button).toHaveCSS("backdrop-filter", "none");
  await expect(button).toHaveCSS("border-width", "0px");
  await button.hover();
  await expect(button).toHaveCSS("box-shadow", "none");
  await expect(button).toHaveCSS("backdrop-filter", "none");
}
