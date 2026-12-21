import assert from "node:assert/strict";
import { chmod, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { needsWindowsCmd, quoteCmdArg, runFile } from "../src/exec.js";
import { makeTempDir } from "./helpers.js";

describe("exec", () => {
  it("quotes Windows cmd arguments that contain spaces", () => {
    assert.equal(quoteCmdArg("--version"), "--version");
    assert.equal(
      quoteCmdArg("C:\\Program Files\\yarn.cmd"),
      '"C:\\Program Files\\yarn.cmd"',
    );
  });

  it("treats .cmd and .bat as Windows shell commands", () => {
    const expected = process.platform === "win32";
    assert.equal(needsWindowsCmd("yarn.cmd"), expected);
    assert.equal(needsWindowsCmd("C:\\tools\\pnpm.bat"), expected);
    assert.equal(needsWindowsCmd("yarn"), false);
    assert.equal(needsWindowsCmd("/usr/local/bin/yarn"), false);
  });

  it("runs a command shim and captures stdout", async () => {
    const dir = await makeTempDir("spm-exec-");
    if (process.platform === "win32") {
      const shim = path.join(dir, "hello world.cmd");
      await writeFile(shim, "@echo off\r\necho shim-ok\r\n", "utf8");
      const { stdout } = await runFile(shim, []);
      assert.equal(stdout.trim(), "shim-ok");
      return;
    }

    const shim = path.join(dir, "hello world");
    await writeFile(shim, "#!/bin/sh\necho shim-ok\n", "utf8");
    await chmod(shim, 0o755);
    const { stdout } = await runFile(shim, []);
    assert.equal(stdout.trim(), "shim-ok");
  });
});
