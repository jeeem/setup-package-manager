import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type RunFileOptions = {
  env?: NodeJS.ProcessEnv;
};

export async function runFile(
  file: string,
  args: readonly string[],
  options: RunFileOptions = {},
): Promise<{ stdout: string; stderr: string }> {
  const env = options.env ?? process.env;

  if (needsWindowsCmd(file)) {
    const command = [file, ...args].map(quoteCmdArg).join(" ");
    const comspec = env.ComSpec || process.env.ComSpec || "cmd.exe";
    return execFileAsync(comspec, ["/d", "/s", "/c", `"${command}"`], {
      env,
      windowsHide: true,
      windowsVerbatimArguments: true,
    });
  }

  return execFileAsync(file, [...args], {
    env,
    windowsHide: true,
  });
}

export function needsWindowsCmd(file: string): boolean {
  if (process.platform !== "win32") return false;
  const ext = path.extname(file).toLowerCase();
  return ext === ".cmd" || ext === ".bat";
}

export function quoteCmdArg(value: string): string {
  if (value.length > 0 && !/[\s"&<>|^()%!]/.test(value)) {
    return value;
  }
  return `"${value.replace(/"/g, '""')}"`;
}
