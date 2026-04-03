import type { Page } from "@playwright/test";

export class AutographPage {
  constructor(private readonly page: Page) {}


  async goto() {
    await this.page.goto("/experiments/autograph");
  }

  get autograph() {
    return this.page.getByText("Autograph", {"exact":true});
  }
}
