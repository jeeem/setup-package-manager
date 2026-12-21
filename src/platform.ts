export type HostTarget = {
  platform: NodeJS.Platform;
  arch: string;
  musl: boolean;
};

export function hostTarget(): HostTarget {
  return {
    platform: process.platform,
    arch: process.arch,
    musl: process.platform === "linux" && isMusl(),
  };
}

export function pnpmNativePackage(target = hostTarget()): string | null {
  if (target.platform === "darwin" && (target.arch === "x64" || target.arch === "arm64")) {
    return `@pnpm/exe.darwin-${target.arch}`;
  }
  if (target.platform === "win32" && (target.arch === "x64" || target.arch === "arm64")) {
    return `@pnpm/exe.win32-${target.arch}`;
  }
  if (target.platform === "linux") {
    const libc = target.musl ? "-musl" : "";
    if (target.arch === "x64" || target.arch === "arm64") {
      return `@pnpm/exe.linux-${target.arch}${libc}`;
    }
    if (!target.musl && ["ppc64", "s390x", "riscv64", "loong64"].includes(target.arch)) {
      return `@pnpm/exe.linux-${target.arch}`;
    }
  }
  return null;
}

function isMusl(): boolean {
  try {
    const report = process.report?.getReport() as
      | { header?: { glibcVersionRuntime?: string } }
      | undefined;
    if (report?.header) return !report.header.glibcVersionRuntime;
  } catch {
    return false;
  }
  return false;
}
