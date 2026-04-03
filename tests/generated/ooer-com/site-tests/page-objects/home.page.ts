import type { Page } from "@playwright/test";

export class HomePage {
  constructor(private readonly page: Page) {}


  async goto() {
    await this.page.goto("/");
  }

  get about() {
    return this.page.getByRole("link", {"name":"About","exact":true});
  }

  get blog() {
    return this.page.getByRole("link", {"name":"Blog","exact":true});
  }

  get experiments() {
    return this.page.getByRole("link", {"name":"Experiments","exact":true});
  }

  get needAWebsite() {
    return this.page.getByRole("link", {"name":"Need A Website?","exact":true});
  }
}
