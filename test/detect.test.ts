import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { detectFromLockfile, readManifest } from "../src/detect.js";
import { parsePackageManagerSpec } from "../src/parse-spec.js";
import { fixture } from "./helpers.js";

describe("detect", () => {
  it("detects packageManager pnpm pins", async () => {
    const manifest = await readManifest(fixture("pnpm", "package.json"));
    assert.deepEqual(manifest.packageManager, {
      name: "pnpm",
      version: "10.15.0",
      hash: null,
    });
  });

  it("detects packageManager yarn pins", async () => {
    const manifest = await readManifest(fixture("yarn-berry", "package.json"));
    assert.equal(manifest.packageManager?.name, "yarn");
    assert.equal(manifest.packageManager?.version, "4.18.1");
  });

  it("detects npm from package-lock.json when no pin exists", async () => {
    const lockfile = await detectFromLockfile(fixture("npm"));
    assert.equal(lockfile?.name, "npm");
    assert.equal(path.basename(lockfile?.lockfile ?? ""), "package-lock.json");
  });

  it("detects Yarn Classic from yarn.lock", async () => {
    const lockfile = await detectFromLockfile(fixture("yarn-classic"));
    assert.equal(lockfile?.name, "yarn");
    assert.equal(lockfile?.yarnFlavor, "classic");
  });

  it("detects Yarn Berry from yarn.lock", async () => {
    const lockfile = await detectFromLockfile(fixture("yarn-berry-unpinned"));
    assert.equal(lockfile?.yarnFlavor, "berry");
  });

  it("reads hashed packageManager pins", () => {
    const spec = parsePackageManagerSpec(
      "yarn@4.18.1+sha224.0123456789abcdef",
      "package.json",
    );
    assert.equal(spec.version, "4.18.1");
    assert.equal(spec.hash, "sha224.0123456789abcdef");
  });
});
