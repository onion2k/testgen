import fs from "node:fs/promises";

const output = [
  {
    id: "generated-home-nav",
    name: "Generated home pricing navigation",
    description: "Visit the home page and open pricing.",
    startPath: "/",
    requiresAuth: false,
    authProfile: "public",
    priority: "medium",
    tags: ["generated"],
    actions: [
      {
        id: "goto-home",
        type: "goto",
        path: "/"
      },
      {
        id: "click-pricing",
        type: "click",
        target: {
          pageId: "home",
          pageName: "Home",
          pagePath: "/",
          locatorId: "pricing-link",
          locatorName: "Pricing",
          locatorType: "role",
          locatorValue: "link"
        }
      }
    ],
    assertions: [
      {
        id: "assert-pricing-url",
        type: "assertUrl",
        value: "/pricing"
      }
    ],
    metadata: {
      promptHash: "placeholder",
      generationTimestamp: new Date().toISOString(),
      sourceRunId: "generated",
      repairHistory: []
    }
  }
];

await fs.writeFile(process.env.AI_OUTPUT_PATH, JSON.stringify(output, null, 2), "utf8");
