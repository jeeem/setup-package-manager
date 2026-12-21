import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SetupError } from "../src/errors.js";
import { resolvePackageManager } from "../src/resolve.js";
import type { ActionInputs } from "../src/types.js";
import { fixture } from "./helpers.js";

const autoInputs: ActionInputs = {
  packageManager: "auto",
  packageManagerVersion: "",
  workingDirectory: ".",
  packageManagerFile: "package.json",
};

describe("resolve", () => {
  it("resolves pnpm from packageManager", async () => {
    const resolved = await resolvePackageManager(autoInputs, fixture("pnpm"));
    assert.equal(resolved.name, "pnpm");
    assert.equal(resolved.version, "10.15.0");
    assert.equal(resolved.source, "packageManager");
  });

  it("resolves yarn from packageManager", async () => {
    const resolved = await resolvePackageManager(
      autoInputs,
      fixture("yarn-berry"),
    );
    assert.equal(resolved.name, "yarn");
    assert.equal(resolved.version, "4.18.1");
  });

  it("resolves npm from package-lock.json", async () => {
    const resolved = await resolvePackageManager(autoInputs, fixture("npm"));
    assert.equal(resolved.name, "npm");
    assert.equal(resolved.version, "bundled");
  });

  it("resolves yarn from devEngines.packageManager", async () => {
    const resolved = await resolvePackageManager(
      autoInputs,
      fixture("dev-engines"),
    );
    assert.equal(resolved.name, "yarn");
    assert.equal(resolved.version, "4.18.1");
    assert.equal(resolved.source, "devEngines.packageManager");
  });

  it("defaults Yarn Classic to 1.22.22 when yarn.lock has no pin", async () => {
    const resolved = await resolvePackageManager(
      autoInputs,
      fixture("yarn-classic"),
    );
    assert.equal(resolved.name, "yarn");
    assert.equal(resolved.version, "1.22.22");
    assert.equal(resolved.source, "default");
  });

  it("fails when the input version disagrees with packageManager", async () => {
    await assert.rejects(
      () =>
        resolvePackageManager(
          { ...autoInputs, packageManagerVersion: "9.0.0" },
          fixture("conflict-version"),
        ),
      (error: unknown) =>
        error instanceof SetupError &&
        error.message.includes("Keep the pin in one place"),
    );
  });

  it("fails when no manager can be detected", async () => {
    await assert.rejects(
      () => resolvePackageManager(autoInputs, fixture("none")),
      (error: unknown) =>
        error instanceof SetupError &&
        error.message.includes("Could not detect npm, Yarn, or pnpm") &&
        error.message.includes("pnpm-lock.yaml") &&
        error.message.includes("yarn.lock") &&
        error.message.includes("package-lock.json"),
    );
  });

  it("fails when Yarn Berry has no pin", async () => {
    await assert.rejects(
      () =>
        resolvePackageManager(autoInputs, fixture("yarn-berry-unpinned")),
      (error: unknown) =>
        error instanceof SetupError && error.message.includes("Yarn Berry"),
    );
  });

  it("fails when pnpm has a lockfile but no pin", async () => {
    await assert.rejects(
      () => resolvePackageManager(autoInputs, fixture("pnpm-unpinned")),
      (error: unknown) =>
        error instanceof SetupError && error.message.includes("pnpm was detected"),
    );
  });

  it("strips a packageManager hash and keeps the exact version", async () => {
    const resolved = await resolvePackageManager(autoInputs, fixture("hash-pin"));
    assert.equal(resolved.name, "pnpm");
    assert.equal(resolved.version, "10.15.0");
    assert.equal(resolved.hash, "sha512.abcdef");
  });

  it("honors working-directory", async () => {
    const resolved = await resolvePackageManager(
      { ...autoInputs, workingDirectory: "apps/web" },
      fixture("workdir"),
    );
    assert.equal(resolved.name, "yarn");
    assert.equal(resolved.version, "4.18.1");
    assert.equal(resolved.hash, "sha224.0123456789abcdef");
  });

  it("fails when the manifest is missing", async () => {
    await assert.rejects(
      () => resolvePackageManager(autoInputs, fixture("missing-dir")),
      (error: unknown) =>
        error instanceof SetupError &&
        error.message.includes("Could not find"),
    );
  });
});
