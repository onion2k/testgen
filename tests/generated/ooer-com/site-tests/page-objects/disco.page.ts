import type { Page } from "@playwright/test";

export class DiscoDucksPage {
  constructor(private readonly page: Page) {}


  async goto() {
    await this.page.goto("/experiments/disco");
  }

  get discoDucks() {
    return this.page.getByText("Disco Ducks", {"exact":true});
  }
}
