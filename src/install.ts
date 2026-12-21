import { execFile } from "node:child_process";
import {
  access,
  chmod,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { SetupError } from "./errors.js";
import { runFile } from "./exec.js";
import { verifyDownload } from "./integrity.js";
import { pnpmNativePackage } from "./platform.js";
import { binRelativePath, commandNames, writeShim } from "./shims.js";
import type { PackageManager, RegistryClient } from "./types.js";

const execFileAsync = promisify(execFile);

export type InstallResult = {
  binDir: string;
  version: string;
};

export type InstallOptions = {
  manager: PackageManager;
  version: string;
  registry: RegistryClient;
  destRoot?: string;
};

export async function installPackageManager(
  options: InstallOptions,
): Promise<InstallResult> {
  if (options.manager === "npm") {
    const version =
      options.version === "bundled"
        ? await readBundledNpmVersion()
        : options.version;
    return { binDir: "", version };
  }

  const destRoot =
    options.destRoot ??
    path.join(process.env.RUNNER_TEMP || os.tmpdir(), "setup-package-manager");
  const dest = path.join(destRoot, options.manager, options.version);
  const binDir = path.join(dest, "bin");
  const marker = path.join(dest, ".installed");

  if (await exists(marker)) {
    const installed = (await readFile(marker, "utf8")).trim();
    return { binDir, version: installed || options.version };
  }

  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });

  if (options.manager === "yarn") {
    const packageName = await resolveYarnPackage(
      options.version,
      options.registry,
    );
    await installFromNpm(
      packageName,
      options.version,
      options.registry,
      dest,
      "yarn",
    );
  } else {
    await installFromNpm(
      "pnpm",
      options.version,
      options.registry,
      dest,
      "pnpm",
    );
    await maybeInstallPnpmNative(options.version, options.registry, dest);
  }

  const version = await readInstalledVersion(options.manager, binDir);
  await writeFile(marker, `${version}\n`, "utf8");
  return { binDir, version };
}

export async function resolveYarnPackage(
  version: string,
  registry: RegistryClient,
): Promise<string> {
  if (version.startsWith("1.")) return "yarn";
  try {
    await registry.getPackageVersion("@yarnpkg/cli-dist", version);
    return "@yarnpkg/cli-dist";
  } catch (error) {
    if (
      error instanceof SetupError &&
      error.message.includes("Could not find")
    ) {
      await registry.getPackageVersion("yarn", version);
      return "yarn";
    }
    throw error;
  }
}

async function installFromNpm(
  packageName: string,
  version: string,
  registry: RegistryClient,
  dest: string,
  manager: PackageManager,
): Promise<void> {
  const metadata = await registry.getPackageVersion(packageName, version);
  const tarball = await registry.download(metadata.tarball);
  verifyDownload(
    tarball,
    metadata.integrity,
    metadata.shasum,
    `${packageName}@${version}`,
  );

  const archivePath = path.join(dest, "package.tgz");
  const extractDir = path.join(dest, "extract");
  await writeFile(archivePath, tarball);
  await mkdir(extractDir, { recursive: true });
  await extractTar(archivePath, extractDir);

  const packageDir = path.join(extractDir, "package");
  const binDir = path.join(dest, "bin");
  await mkdir(binDir, { recursive: true });

  for (const command of commandNames(manager)) {
    const relative = safeBinPath(metadata, packageName, command, manager);
    if (!relative) continue;
    const target = path.join(packageDir, relative);
    if (!(await exists(target))) {
      if (command === manager) {
        throw new SetupError(
          `Installed ${packageName}@${version} is missing ${relative}.`,
        );
      }
      continue;
    }
    await writeShim(binDir, command, target);
  }
}

async function maybeInstallPnpmNative(
  version: string,
  registry: RegistryClient,
  dest: string,
): Promise<void> {
  const packageDir = path.join(dest, "extract", "package");
  const manifestPath = path.join(packageDir, "package.json");
  if (!(await exists(manifestPath))) return;

  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
    optionalDependencies?: Record<string, string>;
  };
  const nativeName = pnpmNativePackage();
  if (!nativeName) return;
  if (
    manifest.optionalDependencies &&
    !manifest.optionalDependencies[nativeName]
  ) {
    return;
  }
  if (!manifest.optionalDependencies) {
    const cjs = path.join(packageDir, "bin", "pnpm.cjs");
    if (await exists(cjs)) return;
  }

  let metadata;
  try {
    metadata = await registry.getPackageVersion(nativeName, version);
  } catch (error) {
    if (
      error instanceof SetupError &&
      error.message.includes("Could not find")
    ) {
      return;
    }
    throw error;
  }

  const tarball = await registry.download(metadata.tarball);
  verifyDownload(
    tarball,
    metadata.integrity,
    metadata.shasum,
    `${nativeName}@${version}`,
  );

  const nativeRoot = path.join(dest, "native");
  const archivePath = path.join(nativeRoot, "package.tgz");
  const extractDir = path.join(nativeRoot, "extract");
  await mkdir(extractDir, { recursive: true });
  await writeFile(archivePath, tarball);
  await extractTar(archivePath, extractDir);

  const binaryName = process.platform === "win32" ? "pnpm.exe" : "pnpm";
  const extractedBinary = await findNativeBinary(
    path.join(extractDir, "package"),
    binaryName,
  );
  const binDir = path.join(dest, "bin");
  await writeShim(binDir, "pnpm", extractedBinary);
  await writeShim(binDir, "pnpx", extractedBinary);
}

async function findNativeBinary(
  packageDir: string,
  binaryName: string,
): Promise<string> {
  const candidates = [
    path.join(packageDir, binaryName),
    path.join(packageDir, "pnpm"),
    path.join(packageDir, "pnpm.exe"),
  ];
  for (const candidate of candidates) {
    if (await exists(candidate)) {
      if (process.platform !== "win32") {
        await chmod(candidate, 0o755);
      }
      return candidate;
    }
  }
  throw new SetupError(`Native pnpm package did not contain ${binaryName}.`);
}

function safeBinPath(
  metadata: { bin: string | Record<string, string> | null },
  packageName: string,
  command: string,
  manager: PackageManager,
): string | null {
  try {
    return binRelativePath(metadata.bin, command, packageName);
  } catch (error) {
    if (command !== manager) return null;
    if (manager === "yarn") return "bin/yarn.js";
    if (manager === "pnpm") return "bin/pnpm.cjs";
    throw error;
  }
}

async function extractTar(archivePath: string, dest: string): Promise<void> {
  try {
    await execFileAsync("tar", ["-xzf", archivePath, "-C", dest]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new SetupError(`Could not extract ${archivePath}: ${message}`);
  }
}

async function readInstalledVersion(
  manager: PackageManager,
  binDir: string,
): Promise<string> {
  const command =
    process.platform === "win32"
      ? path.join(binDir, `${manager}.cmd`)
      : path.join(binDir, manager);
  try {
    const { stdout } = await runFile(command, ["--version"], {
      env: process.env,
    });
    const version = stdout.trim().split(/\s+/)[0];
    if (!version) {
      throw new SetupError(`${manager} --version returned an empty string.`);
    }
    return version.replace(/^v/, "");
  } catch (error) {
    if (error instanceof SetupError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new SetupError(
      `Installed ${manager} but could not run ${manager} --version. Yarn and pnpm need Node.js on PATH. ${message}`,
    );
  }
}

async function readBundledNpmVersion(): Promise<string> {
  try {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    const { stdout } = await runFile(npmCmd, ["--version"], {
      env: process.env,
    });
    return stdout.trim();
  } catch {
    return "bundled";
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
