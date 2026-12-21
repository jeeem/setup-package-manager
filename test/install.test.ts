import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { installPackageManager } from "../src/install.js";
import { run } from "../src/run.js";
import {
  fixture,
  makeTempDir,
  memoryRegistry,
  packFakeManager,
  sha512Integrity,
} from "./helpers.js";

const execFileAsync = promisify(execFile);

describe("install", () => {
  it("puts the selected yarn binary on PATH without network", async () => {
    const tarball = await packFakeManager({ command: "yarn", version: "4.18.1" });
    const destRoot = await makeTempDir("spm-install-");
    const registry = memoryRegistry({
      "@yarnpkg/cli-dist@4.18.1": {
        tarball,
        metadata: {
          name: "@yarnpkg/cli-dist",
          version: "4.18.1",
          tarball: "memory://yarn-4.18.1.tgz",
          integrity: sha512Integrity(tarball),
          shasum: null,
          bin: { yarn: "bin/yarn.js", yarnpkg: "bin/yarn.js" },
          optionalDependencies: null,
        },
      },
    });

    const installed = await installPackageManager({
      manager: "yarn",
      version: "4.18.1",
      registry,
      destRoot,
    });

    const command =
      process.platform === "win32"
        ? path.join(installed.binDir, "yarn.cmd")
        : path.join(installed.binDir, "yarn");
    const { stdout } = await execFileAsync(command, ["--version"]);
    assert.equal(stdout.trim(), "4.18.1");
    assert.equal(installed.version, "4.18.1");
  });

  it("puts the selected pnpm binary on PATH without network", async () => {
    const tarball = await packFakeManager({
      command: "pnpm",
      version: "10.15.0",
      binRelative: "bin/pnpm.cjs",
    });
    const destRoot = await makeTempDir("spm-install-");
    const registry = memoryRegistry({
      "pnpm@10.15.0": {
        tarball,
        metadata: {
          name: "pnpm",
          version: "10.15.0",
          tarball: "memory://pnpm-10.15.0.tgz",
          integrity: sha512Integrity(tarball),
          shasum: null,
          bin: { pnpm: "bin/pnpm.cjs", pnpx: "bin/pnpm.cjs" },
          optionalDependencies: null,
        },
      },
    });

    const installed = await installPackageManager({
      manager: "pnpm",
      version: "10.15.0",
      registry,
      destRoot,
    });

    const command =
      process.platform === "win32"
        ? path.join(installed.binDir, "pnpm.cmd")
        : path.join(installed.binDir, "pnpm");
    const { stdout } = await execFileAsync(command, ["--version"]);
    assert.equal(stdout.trim(), "10.15.0");
  });

  it("fails on a checksum mismatch", async () => {
    const tarball = await packFakeManager({ command: "yarn", version: "1.22.22" });
    const destRoot = await makeTempDir("spm-install-");
    const registry = memoryRegistry({
      "yarn@1.22.22": {
        tarball,
        metadata: {
          name: "yarn",
          version: "1.22.22",
          tarball: "memory://yarn-1.22.22.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
          shasum: null,
          bin: { yarn: "bin/yarn.js" },
          optionalDependencies: null,
        },
      },
    });

    await assert.rejects(
      () =>
        installPackageManager({
          manager: "yarn",
          version: "1.22.22",
          registry,
          destRoot,
        }),
      /Checksum mismatch/,
    );
  });

  it("adds the install directory to PATH and sets outputs", async () => {
    const tarball = await packFakeManager({ command: "yarn", version: "4.18.1" });
    const destRoot = await makeTempDir("spm-run-");
    const outputs: Record<string, string> = {};
    const added: string[] = [];

    const registry = memoryRegistry({
      "@yarnpkg/cli-dist@4.18.1": {
        tarball,
        metadata: {
          name: "@yarnpkg/cli-dist",
          version: "4.18.1",
          tarball: "memory://yarn-4.18.1.tgz",
          integrity: sha512Integrity(tarball),
          shasum: null,
          bin: { yarn: "bin/yarn.js" },
          optionalDependencies: null,
        },
      },
    });

    const result = await run(
      {
        packageManager: "auto",
        packageManagerVersion: "",
        workingDirectory: ".",
        packageManagerFile: "package.json",
      },
      {
        workspace: fixture("yarn-berry"),
        destRoot,
        registry,
        addPath: (binDir) => {
          added.push(binDir);
        },
        setOutput: (name, value) => {
          outputs[name] = value;
        },
        info: () => {},
      },
    );

    assert.equal(result.name, "yarn");
    assert.equal(outputs["package-manager"], "yarn");
    assert.equal(outputs["package-manager-version"], "4.18.1");
    assert.equal(outputs.cache, "yarn");
    assert.equal(added.length, 1);
    assert.equal(added[0], result.binDir);

    const command =
      process.platform === "win32"
        ? path.join(result.binDir, "yarn.cmd")
        : path.join(result.binDir, "yarn");
    const env = {
      ...process.env,
      PATH: `${result.binDir}${path.delimiter}${process.env.PATH ?? ""}`,
    };
    const bin = process.platform === "win32" ? "yarn.cmd" : "yarn";
    const { stdout } = await execFileAsync(bin, ["--version"], { env });
    assert.equal(stdout.trim(), "4.18.1");
    await readFile(command);
  });
});
