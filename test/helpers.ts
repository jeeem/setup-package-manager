import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { PackageMetadata, RegistryClient } from "../src/types.js";

const execFileAsync = promisify(execFile);

export const fixturesDir = path.join(process.cwd(), "test", "fixtures");

export function fixture(...parts: string[]): string {
  return path.join(fixturesDir, ...parts);
}

export async function makeTempDir(prefix: string): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

export function sha512Integrity(buffer: Buffer): string {
  return `sha512-${createHash("sha512").update(buffer).digest("base64")}`;
}

export async function packFakeManager(options: {
  command: "yarn" | "pnpm";
  version: string;
  binRelative?: string;
}): Promise<Buffer> {
  const root = await makeTempDir("spm-pack-");
  const packageDir = path.join(root, "package");
  const binRelative = options.binRelative ?? `bin/${options.command}.js`;
  await mkdir(path.join(packageDir, path.dirname(binRelative)), {
    recursive: true,
  });
  await writeFile(
    path.join(packageDir, "package.json"),
    JSON.stringify({
      name: options.command,
      version: options.version,
      bin: { [options.command]: binRelative },
    }),
    "utf8",
  );
  await writeFile(
    path.join(packageDir, binRelative),
    `#!/usr/bin/env node\nconsole.log(${JSON.stringify(options.version)});\n`,
    "utf8",
  );
  const archive = path.join(root, "package.tgz");
  await execFileAsync("tar", ["-czf", archive, "-C", root, "package"]);
  const { readFile } = await import("node:fs/promises");
  return readFile(archive);
}

export function memoryRegistry(
  packages: Record<string, { metadata: PackageMetadata; tarball: Buffer }>,
): RegistryClient {
  return {
    async getPackageVersion(name, version) {
      const entry = packages[`${name}@${version}`];
      if (!entry) {
        const { SetupError } = await import("../src/errors.js");
        throw new SetupError(`Could not find ${name}@${version} on the npm registry.`);
      }
      return entry.metadata;
    },
    async download(url) {
      const entry = Object.values(packages).find(
        (item) => item.metadata.tarball === url,
      );
      if (!entry) {
        throw new Error(`No mock download for ${url}`);
      }
      return entry.tarball;
    },
  };
}
