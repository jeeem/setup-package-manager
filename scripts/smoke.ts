import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { installPackageManager } from "../src/install.js";
import { createRegistryClient } from "../src/registry.js";

const destRoot = await mkdtemp(path.join(os.tmpdir(), "spm-smoke-"));
const registry = createRegistryClient();

const cases = [
  { manager: "yarn" as const, version: "1.22.22" },
  { manager: "yarn" as const, version: "4.18.1" },
  { manager: "pnpm" as const, version: "10.15.0" },
  { manager: "pnpm" as const, version: "12.30.1" },
];

for (const item of cases) {
  const installed = await installPackageManager({
    manager: item.manager,
    version: item.version,
    registry,
    destRoot,
  });
  console.log(
    `${item.manager}@${item.version} -> ${installed.version} (${installed.binDir})`,
  );
}
