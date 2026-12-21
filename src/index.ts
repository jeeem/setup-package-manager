import * as core from "@actions/core";
import { SetupError } from "./errors.js";
import { readInputs, run } from "./run.js";

async function main(): Promise<void> {
  try {
    await run(readInputs());
  } catch (error) {
    const message =
      error instanceof SetupError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    core.setFailed(message);
  }
}

await main();
