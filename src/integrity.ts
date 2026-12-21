import { createHash } from "node:crypto";
import { SetupError } from "./errors.js";

export function verifyDownload(
  buffer: Buffer,
  integrity: string | null,
  shasum: string | null,
  label: string,
): void {
  if (integrity) {
    const parts = integrity.split(/\s+/).filter(Boolean);
    const matched = parts.some((part) => matchesIntegrity(buffer, part));
    if (!matched) {
      throw new SetupError(
        `Checksum mismatch for ${label}. The downloaded file did not match the npm integrity hash.`,
      );
    }
    return;
  }

  if (shasum) {
    const actual = createHash("sha1").update(buffer).digest("hex");
    if (actual !== shasum) {
      throw new SetupError(
        `Checksum mismatch for ${label}. The downloaded file did not match the npm shasum.`,
      );
    }
    return;
  }

  throw new SetupError(
    `npm metadata for ${label} did not include a checksum. Refusing to install an unverified download.`,
  );
}

function matchesIntegrity(buffer: Buffer, integrity: string): boolean {
  const dash = integrity.indexOf("-");
  if (dash <= 0) return false;
  const algorithm = integrity.slice(0, dash);
  const expected = integrity.slice(dash + 1);
  if (!["sha512", "sha384", "sha256", "sha1"].includes(algorithm)) {
    return false;
  }
  const actual = createHash(algorithm).update(buffer).digest("base64");
  return actual === expected;
}
