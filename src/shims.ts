import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { SetupError } from "./errors.js";

export async function writeShim(
  binDir: string,
  command: string,
  target: string,
): Promise<string> {
  await mkdir(binDir, { recursive: true });
  const nodeScript = await isNodeScript(target);

  if (process.platform === "win32") {
    const shimPath = path.join(binDir, `${command}.cmd`);
    const body = nodeScript
      ? `@echo off\r\nnode "${target}" %*\r\n`
      : `@echo off\r\n"${target}" %*\r\n`;
    await writeFile(shimPath, body, "utf8");
    return shimPath;
  }

  const shimPath = path.join(binDir, command);
  const body = nodeScript
    ? `#!/bin/sh\nexec node "${escapeUnix(target)}" "$@"\n`
    : `#!/bin/sh\nexec "${escapeUnix(target)}" "$@"\n`;
  await writeFile(shimPath, body, "utf8");
  await chmod(shimPath, 0o755);
  return shimPath;
}

export async function isNodeScript(filePath: string): Promise<boolean> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".js" || ext === ".cjs" || ext === ".mjs") return true;
  if (ext === ".exe" || ext === ".cmd" || ext === ".bat") return false;

  const handle = await readFile(filePath);
  const start = handle.subarray(0, 128).toString("utf8");
  return start.startsWith("#!") && /\bnode\b/.test(start);
}

function escapeUnix(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function commandNames(manager: "npm" | "yarn" | "pnpm"): string[] {
  if (manager === "npm") return ["npm", "npx"];
  if (manager === "yarn") return ["yarn", "yarnpkg"];
  return ["pnpm", "pnpx"];
}

export function binRelativePath(
  bin: string | Record<string, string> | null,
  command: string,
  packageName: string,
): string {
  if (typeof bin === "string") return bin;
  if (bin && typeof bin[command] === "string") return bin[command];
  throw new SetupError(
    `Published package ${packageName} does not expose a ${command} binary.`,
  );
}
