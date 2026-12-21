export const PACKAGE_MANAGERS = ["npm", "yarn", "pnpm"] as const;

export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

export type PackageManagerInput = PackageManager | "auto";

export type SpecSource =
  | "input"
  | "packageManager"
  | "devEngines.packageManager"
  | "lockfile"
  | "default";

export type ParsedSpec = {
  name: PackageManager;
  version: string | null;
  hash: string | null;
};

export type ResolvedManager = {
  name: PackageManager;
  version: string;
  source: SpecSource;
  hash: string | null;
};

export type ActionInputs = {
  packageManager: PackageManagerInput;
  packageManagerVersion: string;
  workingDirectory: string;
  packageManagerFile: string;
};

export type PackageMetadata = {
  name: string;
  version: string;
  tarball: string;
  integrity: string | null;
  shasum: string | null;
  bin: string | Record<string, string> | null;
  optionalDependencies: Record<string, string> | null;
};

export type RegistryClient = {
  getPackageVersion(name: string, version: string): Promise<PackageMetadata>;
  download(url: string): Promise<Buffer>;
};
