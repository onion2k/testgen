import { spawn } from "node:child_process";

import { pathExists, readTextFile } from "../shared/fs.js";

export interface AiInvocationPaths {
  promptPath: string;
  outputPath: string;
}

export async function invokeCliProvider(
  command: string,
  prompt: string,
  paths: AiInvocationPaths,
): Promise<unknown> {
  if (!command) {
    throw new Error("AI_COMMAND is required for generate and repair commands.");
  }

  const stdout = await runShellCommand(command, prompt, {
    AI_PROMPT: prompt,
    AI_PROMPT_PATH: paths.promptPath,
    AI_OUTPUT_PATH: paths.outputPath,
  });

  if (await pathExists(paths.outputPath)) {
    return JSON.parse(await readTextFile(paths.outputPath));
  }

  if (stdout.trim().length > 0) {
    return JSON.parse(stdout);
  }

  throw new Error(
    `AI command did not produce JSON output. Expected stdout JSON or output file at: ${paths.outputPath}`,
  );
}

function runShellCommand(command: string, prompt: string, env: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        ...env,
      },
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    child.stdin.write(prompt);
    child.stdin.end();

    child.on("exit", (code) => {
      if (code === 0) {
        resolve(stdout);
        return;
      }
      const stderrTail = stderr.trim().split("\n").slice(-20).join("\n");
      reject(
        new Error(
          `AI command failed with exit code ${code ?? "unknown"}.${
            stderrTail ? `\n\nAI command stderr:\n${stderrTail}` : ""
          }`,
        ),
      );
    });
    child.on("error", reject);
  });
}
