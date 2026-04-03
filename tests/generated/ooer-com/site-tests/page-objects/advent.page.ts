import type { Page } from "@playwright/test";

export class AdventPage {
  constructor(private readonly page: Page) {}


  async goto() {
    await this.page.goto("/experiments/advent");
  }

  get advent() {
    return this.page.getByText("Advent", {"exact":true});
  }
}
