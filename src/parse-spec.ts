import { SetupError } from "./errors.js";
import {
  PACKAGE_MANAGERS,
  type PackageManager,
  type PackageManagerInput,
  type ParsedSpec,
} from "./types.js";

const EXACT_VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

const HASH_SUFFIX = /\+(sha(?:1|224|256|384|512)\.[A-Fa-f0-9]+)$/;

export function isPackageManager(value: string): value is PackageManager {
  return (PACKAGE_MANAGERS as readonly string[]).includes(value);
}

export function parsePackageManagerInput(value: string): PackageManagerInput {
  const normalized = value.trim().toLowerCase();
  if (normalized === "" || normalized === "auto") return "auto";
  if (isPackageManager(normalized)) return normalized;
  throw new SetupError(
    `Invalid package-manager input "${value}". Use auto, npm, yarn, or pnpm.`,
  );
}

export function isExactVersion(value: string): boolean {
  return EXACT_VERSION.test(value);
}

export function normalizeVersion(value: string, label: string): string {
  const trimmed = value.trim().replace(/^v/, "");
  const withoutHash = trimmed.replace(HASH_SUFFIX, "");
  if (!isExactVersion(withoutHash)) {
    throw new SetupError(
      `Invalid ${label} "${value}". Use an exact version such as 4.18.1.`,
    );
  }
  return withoutHash;
}

export function parsePackageManagerSpec(
  raw: string,
  source: string,
): ParsedSpec {
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new SetupError(
      `Invalid package manager specification in ${source}; expected a string such as yarn@4.18.1.`,
    );
  }

  const value = raw.trim();
  const atIndex = value.indexOf("@");
  if (atIndex <= 0 || atIndex === value.length - 1) {
    throw new SetupError(
      `Invalid package manager specification in ${source} (${value}). Expected name@version, for example pnpm@10.15.0.`,
    );
  }

  const name = value.slice(0, atIndex);
  if (!isPackageManager(name)) {
    throw new SetupError(
      `Unsupported package manager "${name}" in ${source}. This Action supports npm, yarn, and pnpm.`,
    );
  }

  let range = value.slice(atIndex + 1);
  let hash: string | null = null;
  const hashMatch = range.match(HASH_SUFFIX);
  if (hashMatch) {
    hash = hashMatch[1];
    range = range.slice(0, -hashMatch[0].length);
  }

  if (!isExactVersion(range)) {
    throw new SetupError(
      `Invalid package manager specification in ${source} (${value}); expected an exact version.`,
    );
  }

  return { name, version: range, hash };
}

export function parseDevEnginesPackageManager(
  value: unknown,
  source: string,
): ParsedSpec | null {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new SetupError(
      `Invalid devEngines.packageManager in ${source}; expected an object with name and version.`,
    );
  }

  const record = value as { name?: unknown; version?: unknown };
  if (typeof record.name !== "string" || !isPackageManager(record.name)) {
    throw new SetupError(
      `Invalid devEngines.packageManager.name in ${source}. This Action supports npm, yarn, and pnpm.`,
    );
  }

  if (record.version == null || record.version === "") {
    return { name: record.name, version: null, hash: null };
  }

  if (typeof record.version !== "string") {
    throw new SetupError(
      `Invalid devEngines.packageManager.version in ${source}; expected an exact version string.`,
    );
  }

  return {
    name: record.name,
    version: normalizeVersion(
      record.version,
      `devEngines.packageManager.version in ${source}`,
    ),
    hash: null,
  };
}
