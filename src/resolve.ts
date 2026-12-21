import path from "node:path";
import {
  detectFromLockfile,
  lookedForMessage,
  readManifest,
} from "./detect.js";
import { SetupError } from "./errors.js";
import { normalizeVersion } from "./parse-spec.js";
import type {
  ActionInputs,
  PackageManager,
  ResolvedManager,
} from "./types.js";

export const YARN_CLASSIC_DEFAULT = "1.22.22";

export type ResolveResult = ResolvedManager & {
  workingDirectory: string;
  manifestPath: string;
};

export async function resolvePackageManager(
  inputs: ActionInputs,
  workspace: string,
): Promise<ResolveResult> {
  const workingDirectory = path.resolve(workspace, inputs.workingDirectory);
  const manifestPath = path.resolve(
    workingDirectory,
    inputs.packageManagerFile,
  );
  const manifest = await readManifest(manifestPath);
  const lockfile = await detectFromLockfile(workingDirectory);

  const inputVersion = inputs.packageManagerVersion.trim()
    ? normalizeVersion(inputs.packageManagerVersion, "package-manager-version")
    : null;

  const pin = manifest.packageManager ?? manifest.devEngines;
  const pinSource = manifest.packageManager
    ? "packageManager"
    : manifest.devEngines
      ? "devEngines.packageManager"
      : null;

  if (
    manifest.packageManager &&
    manifest.devEngines &&
    manifest.packageManager.name !== manifest.devEngines.name
  ) {
    throw new SetupError(
      `packageManager is ${manifest.packageManager.name} but devEngines.packageManager is ${manifest.devEngines.name}. Keep the pin in one place.`,
    );
  }

  if (
    manifest.packageManager?.version &&
    manifest.devEngines?.version &&
    manifest.packageManager.version !== manifest.devEngines.version
  ) {
    throw new SetupError(
      `packageManager pins ${manifest.packageManager.name}@${manifest.packageManager.version} but devEngines.packageManager pins ${manifest.devEngines.version}. Keep the pin in one place.`,
    );
  }

  let name: PackageManager | null =
    inputs.packageManager === "auto" ? null : inputs.packageManager;

  if (pin) {
    if (name && name !== pin.name) {
      throw new SetupError(
        `package-manager input is ${name} but ${pinSource} pins ${pin.name}. Keep the pin in one place.`,
      );
    }
    name = pin.name;
  } else if (!name && lockfile) {
    name = lockfile.name;
  }

  if (!name) {
    throw new SetupError(lookedForMessage(manifestPath, workingDirectory));
  }

  if (pin?.version && inputVersion && pin.version !== inputVersion) {
    throw new SetupError(
      `package-manager-version is ${inputVersion} but ${pinSource} pins ${pin.version}. Keep the pin in one place.`,
    );
  }

  if (inputVersion) {
    return {
      name,
      version: inputVersion,
      source: "input",
      hash: pin?.hash ?? null,
      workingDirectory,
      manifestPath,
    };
  }

  if (pin?.version) {
    return {
      name,
      version: pin.version,
      source: pinSource ?? "packageManager",
      hash: pin.hash,
      workingDirectory,
      manifestPath,
    };
  }

  const fallback = defaultVersion(name, lockfile?.yarnFlavor ?? null);
  if (!fallback) {
    throw new SetupError(missingPinMessage(name, lockfile?.yarnFlavor ?? null));
  }

  return {
    name,
    version: fallback.version,
    source: fallback.source,
    hash: null,
    workingDirectory,
    manifestPath,
  };
}

function defaultVersion(
  name: PackageManager,
  yarnFlavor: "classic" | "berry" | null,
): { version: string; source: "default" } | null {
  if (name === "npm") return { version: "bundled", source: "default" };
  if (name === "yarn" && yarnFlavor !== "berry") {
    return { version: YARN_CLASSIC_DEFAULT, source: "default" };
  }
  return null;
}

function missingPinMessage(
  name: PackageManager,
  yarnFlavor: "classic" | "berry" | null,
): string {
  if (name === "yarn" && yarnFlavor === "berry") {
    return `Yarn Berry was detected from yarn.lock, but no exact version pin was found. Add "packageManager": "yarn@4.18.1" to package.json, or set package-manager-version.`;
  }
  if (name === "pnpm") {
    return `pnpm was detected, but no exact version pin was found. Add "packageManager": "pnpm@10.15.0" to package.json, or set package-manager-version.`;
  }
  return `Could not resolve a version for ${name}. Add a packageManager pin or set package-manager-version.`;
}
