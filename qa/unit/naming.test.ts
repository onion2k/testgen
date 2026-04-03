import { describe, expect, it } from "vitest";

import { pageClassName, toCamelCase, toPascalCase } from "../../src/render/naming.js";

describe("naming", () => {
  it("prefixes identifiers that would otherwise start with a digit", () => {
    expect(toPascalCase("3D Carousel in CSS")).toBe("n3dCarouselInCss");
    expect(toCamelCase("3D Carousel in CSS")).toBe("n3dCarouselInCss");
  });

  it("produces valid page class names for digit-leading titles", () => {
    expect(pageClassName("2D Perlin Noise Shader")).toBe("n2dPerlinNoiseShaderPage");
  });
});
