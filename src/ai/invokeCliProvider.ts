import { spawn } from "node:child_process";
import fs from "fs-extra";

import { pathExists, readTextFile } from "../shared/fs.js";

export interface AiInvocationPaths {
  promptPath: string;
  outputPath: string;
}

export interface AiInvocationOptions {
  onProgress?: (message: string) => void;
}

export async function invokeCliProvider(
  command: string,
  prompt: string,
  paths: AiInvocationPaths,
  options: AiInvocationOptions = {},
): Promise<unknown> {
  if (!command) {
    throw new Error("AI_COMMAND is required for generate and repair commands.");
  }

  const stdout = await runShellCommand(command, prompt, {
    AI_PROMPT: prompt,
    AI_PROMPT_PATH: paths.promptPath,
    AI_OUTPUT_PATH: paths.outputPath,
  }, options);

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

export async function invokeCliTextProvider(
  command: string,
  prompt: string,
  paths: AiInvocationPaths,
  options: AiInvocationOptions = {},
): Promise<string> {
  if (!command) {
    throw new Error("AI_COMMAND is required for plan generation.");
  }

  await fs.remove(paths.outputPath);
  const stdout = await runShellCommand(command, prompt, {
    AI_PROMPT: prompt,
    AI_PROMPT_PATH: paths.promptPath,
    AI_OUTPUT_PATH: paths.outputPath,
  }, options);

  if (await pathExists(paths.outputPath)) {
    return (await readTextFile(paths.outputPath)).trim();
  }

  if (stdout.trim().length > 0) {
    return stdout.trim();
  }

  throw new Error(
    `AI command did not produce text output. Expected stdout text or output file at: ${paths.outputPath}`,
  );
}

function runShellCommand(
  command: string,
  prompt: string,
  env: Record<string, string>,
  options: AiInvocationOptions = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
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
    let lastProgressAt = 0;

    const heartbeat = setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
      options.onProgress?.(`AI command still running (${elapsedSeconds}s elapsed)`);
    }, 10000);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
      const now = Date.now();
      if (now - lastProgressAt >= 3000) {
        const elapsedSeconds = Math.floor((now - startedAt) / 1000);
        options.onProgress?.(`AI command is producing stdout (${elapsedSeconds}s elapsed)`);
        lastProgressAt = now;
      }
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
      const now = Date.now();
      if (now - lastProgressAt >= 3000) {
        const elapsedSeconds = Math.floor((now - startedAt) / 1000);
        options.onProgress?.(`AI command is producing stderr (${elapsedSeconds}s elapsed)`);
        lastProgressAt = now;
      }
    });

    child.stdin.write(prompt);
    child.stdin.end();

    child.on("exit", (code) => {
      clearInterval(heartbeat);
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
    child.on("error", (error) => {
      clearInterval(heartbeat);
      reject(error);
    });
  });
}
