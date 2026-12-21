import * as core from "@actions/core";
import { installPackageManager } from "./install.js";
import { parsePackageManagerInput } from "./parse-spec.js";
import { createRegistryClient } from "./registry.js";
import { resolvePackageManager } from "./resolve.js";
import type { ActionInputs, RegistryClient } from "./types.js";

export type RunDeps = {
  registry?: RegistryClient;
  destRoot?: string;
  workspace?: string;
  addPath?: (binDir: string) => void;
  setOutput?: (name: string, value: string) => void;
  info?: (message: string) => void;
};

export function readInputs(): ActionInputs {
  return {
    packageManager: parsePackageManagerInput(
      core.getInput("package-manager") || "auto",
    ),
    packageManagerVersion: core.getInput("package-manager-version"),
    workingDirectory: core.getInput("working-directory") || ".",
    packageManagerFile: core.getInput("package-manager-file") || "package.json",
  };
}

export async function run(
  inputs: ActionInputs,
  deps: RunDeps = {},
): Promise<{
  name: string;
  version: string;
  cache: string;
  binDir: string;
}> {
  const workspace =
    deps.workspace ?? process.env.GITHUB_WORKSPACE ?? process.cwd();
  const resolved = await resolvePackageManager(inputs, workspace);
  const registry = deps.registry ?? createRegistryClient();
  const installed = await installPackageManager({
    manager: resolved.name,
    version: resolved.version,
    registry,
    destRoot: deps.destRoot,
  });

  if (installed.binDir) {
    (deps.addPath ?? core.addPath)(installed.binDir);
  }

  const setOutput = deps.setOutput ?? core.setOutput;
  setOutput("package-manager", resolved.name);
  setOutput("package-manager-version", installed.version);
  setOutput("cache", resolved.name);

  const info = deps.info ?? core.info;
  info(
    `Setup Package Manager: ${resolved.name} ${installed.version} (${resolved.source})`,
  );

  return {
    name: resolved.name,
    version: installed.version,
    cache: resolved.name,
    binDir: installed.binDir,
  };
}
