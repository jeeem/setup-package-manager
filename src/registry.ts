import { SetupError } from "./errors.js";
import type { PackageMetadata, RegistryClient } from "./types.js";

export const DEFAULT_REGISTRY = "https://registry.npmjs.org";

export function createRegistryClient(
  registry = process.env.NPM_CONFIG_REGISTRY || DEFAULT_REGISTRY,
): RegistryClient {
  const base = registry.replace(/\/+$/, "");

  return {
    async getPackageVersion(name, version) {
      const url = `${base}/${encodePackageName(name)}/${encodeURIComponent(version)}`;
      const response = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": "setup-package-manager",
        },
      });
      if (response.status === 404) {
        throw new SetupError(
          `Could not find ${name}@${version} on the npm registry.`,
        );
      }
      if (!response.ok) {
        throw new SetupError(
          `npm registry request failed for ${name}@${version}: ${response.status} ${response.statusText}`,
        );
      }
      const data = (await response.json()) as Record<string, unknown>;
      return readMetadata(name, version, data);
    },

    async download(url) {
      const response = await fetch(url, {
        headers: { "user-agent": "setup-package-manager" },
      });
      if (!response.ok) {
        throw new SetupError(
          `Download failed for ${url}: ${response.status} ${response.statusText}`,
        );
      }
      return Buffer.from(await response.arrayBuffer());
    },
  };
}

export function encodePackageName(name: string): string {
  return name.startsWith("@") ? name.replace("/", "%2f") : name;
}

function readMetadata(
  name: string,
  version: string,
  data: Record<string, unknown>,
): PackageMetadata {
  const dist = data.dist;
  if (typeof dist !== "object" || dist === null) {
    throw new SetupError(`npm registry metadata for ${name}@${version} is missing dist.`);
  }
  const distRecord = dist as Record<string, unknown>;
  if (typeof distRecord.tarball !== "string") {
    throw new SetupError(
      `npm registry metadata for ${name}@${version} is missing a tarball URL.`,
    );
  }

  return {
    name,
    version: typeof data.version === "string" ? data.version : version,
    tarball: distRecord.tarball,
    integrity:
      typeof distRecord.integrity === "string" ? distRecord.integrity : null,
    shasum: typeof distRecord.shasum === "string" ? distRecord.shasum : null,
    bin: readBin(data.bin),
    optionalDependencies: readStringMap(data.optionalDependencies),
  };
}

function readBin(value: unknown): PackageMetadata["bin"] {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    );
    return Object.fromEntries(entries);
  }
  return null;
}

function readStringMap(value: unknown): Record<string, string> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return Object.fromEntries(entries);
}
