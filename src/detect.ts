import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { SetupError } from "./errors.js";
import {
  parseDevEnginesPackageManager,
  parsePackageManagerSpec,
} from "./parse-spec.js";
import type { PackageManager, ParsedSpec } from "./types.js";

export type ManifestDetection = {
  manifestPath: string;
  packageManager: ParsedSpec | null;
  devEngines: ParsedSpec | null;
};

export type LockfileDetection = {
  name: PackageManager;
  lockfile: string;
  yarnFlavor: "classic" | "berry" | null;
};

const LOCKFILES: Array<{ file: string; name: PackageManager }> = [
  { file: "pnpm-lock.yaml", name: "pnpm" },
  { file: "yarn.lock", name: "yarn" },
  { file: "package-lock.json", name: "npm" },
  { file: "npm-shrinkwrap.json", name: "npm" },
];

export async function readManifest(
  manifestPath: string,
): Promise<ManifestDetection> {
  let raw: string;
  try {
    raw = await readFile(manifestPath, "utf8");
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
    if (code === "ENOENT") {
      throw new SetupError(
        `Could not find ${manifestPath}. Set working-directory or package-manager-file so the Action can read the repo manifest.`,
      );
    }
    throw error;
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new SetupError(`Could not parse ${manifestPath} as JSON.`);
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new SetupError(`${manifestPath} must contain a JSON object.`);
  }

  const manifest = data as {
    packageManager?: unknown;
    devEngines?: { packageManager?: unknown };
  };

  let packageManager: ParsedSpec | null = null;
  if (manifest.packageManager !== undefined) {
    if (typeof manifest.packageManager !== "string") {
      throw new SetupError(
        `Invalid packageManager in ${manifestPath}; expected a string such as yarn@4.18.1.`,
      );
    }
    packageManager = parsePackageManagerSpec(
      manifest.packageManager,
      manifestPath,
    );
  }

  const devEngines = parseDevEnginesPackageManager(
    manifest.devEngines?.packageManager,
    manifestPath,
  );

  return { manifestPath, packageManager, devEngines };
}

export async function detectFromLockfile(
  workingDirectory: string,
): Promise<LockfileDetection | null> {
  for (const candidate of LOCKFILES) {
    const lockfile = path.join(workingDirectory, candidate.file);
    try {
      const yarnFlavor =
        candidate.name === "yarn" ? await readYarnFlavor(lockfile) : null;
      if (candidate.name !== "yarn") {
        await access(lockfile);
      }
      return { name: candidate.name, lockfile, yarnFlavor };
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code: unknown }).code)
          : "";
      if (code === "ENOENT") continue;
      throw error;
    }
  }
  return null;
}

async function readYarnFlavor(
  lockfile: string,
): Promise<"classic" | "berry"> {
  const raw = await readFile(lockfile, "utf8");
  if (raw.includes("__metadata:")) return "berry";
  return "classic";
}

export function lookedForMessage(
  manifestPath: string,
  workingDirectory: string,
): string {
  const files = [
    `${manifestPath} (packageManager, then devEngines.packageManager)`,
    path.join(workingDirectory, "pnpm-lock.yaml"),
    path.join(workingDirectory, "yarn.lock"),
    path.join(workingDirectory, "package-lock.json"),
    path.join(workingDirectory, "npm-shrinkwrap.json"),
  ];
  return `Could not detect npm, Yarn, or pnpm. Looked for: ${files.join(", ")}.`;
}
