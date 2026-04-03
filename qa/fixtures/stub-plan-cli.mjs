import fs from "node:fs/promises";
import path from "node:path";

const output = `# Journey Plan

## High Priority

### Homepage to experiments
- Goal: Reach the experiments area from the homepage.
- Path: / -> /experiments
- Checkpoints: primary navigation visible, experiments route loads.
- Priority: high

### Homepage to blog
- Goal: Reach the blog from the homepage.
- Path: / -> /blog
- Checkpoints: blog navigation link works, destination page loads.
- Priority: medium
`;

await fs.mkdir(path.dirname(process.env.AI_OUTPUT_PATH), { recursive: true });
await fs.writeFile(process.env.AI_OUTPUT_PATH, output, "utf8");
