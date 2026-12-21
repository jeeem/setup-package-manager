# Setup Package Manager

Install the JavaScript package manager a repo already pinned, then let `actions/setup-node` cache it.

This is a free GitHub Action. GitHub Marketplace does not sell Actions. Publish it as a free Marketplace Action.

People already search for this: `corepack`, `corepack not found`, `packageManager`, `yarn not found`.

## Why this exists

Node.js 25 and 26 no longer ship Corepack. Node 26 became Active LTS on 28 October 2026. After that, workflows that run `corepack enable` fail with `corepack: command not found`. Node 26 images also stopped bundling Yarn 1, so `yarn` can be missing even in repos that never used Corepack.

`actions/setup-node` installs Node and can cache npm, Yarn, or pnpm. It does not install Yarn or pnpm. The setup-node maintainers closed requests to add package-manager version inputs. pnpm users already have `pnpm/action-setup`. Yarn and mixed `packageManager` repos still need a small setup step.

## What v0 does

One workflow step:

1. Read the package manager from `package.json` (`packageManager`, then `devEngines.packageManager`), or from the lockfile if those fields are missing.
2. Install that manager at the pinned version.
3. Put it on `PATH` for later steps.
4. Print the resolved manager and version.

v0 supports npm, Yarn, and pnpm. npm is already on the runner after Node is present; the Action still reports it so later steps can branch.

v0 does not install Node, does not run `npm ci` / `yarn install` / `pnpm install`, and does not replace `actions/setup-node`.

## Usage

Run this Action after checkout and before `actions/setup-node` when you want setup-node caching. setup-node needs the package manager on `PATH` before `cache: yarn` or `cache: pnpm`.

Yarn and pnpm need a `node` binary on `PATH` when they run. GitHub-hosted runners already include Node.js. This Action downloads the pinned Yarn or pnpm release itself, so it does not need Corepack or a project Node version to perform the install. After `setup-node` switches Node versions, the Yarn and pnpm shims keep working because they call `node` from `PATH`.

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: jeeem/setup-package-manager@v1
  - uses: actions/setup-node@v7
    with:
      node-version: 26
      cache: yarn
  - run: yarn install --immutable
  - run: yarn test
```

pnpm:

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: jeeem/setup-package-manager@v1
  - uses: actions/setup-node@v7
    with:
      node-version: 26
      cache: pnpm
  - run: pnpm install --frozen-lockfile
  - run: pnpm test
```

Until the first GitHub release exists, treat the `uses:` lines as the intended public path. The first publish can live on `jeeem/setup-package-manager` or move later to an org such as `jeeem-actions`.

## Inputs

| Input | Default | Meaning |
| --- | --- | --- |
| `package-manager` | `auto` | `auto`, `npm`, `yarn`, or `pnpm` |
| `package-manager-version` | `''` | Exact version. Empty means read the pin from `package.json` |
| `working-directory` | `.` | Directory that contains `package.json` |
| `package-manager-file` | `package.json` | Manifest path, relative to `working-directory` |

## Outputs

| Output | Meaning |
| --- | --- |
| `package-manager` | Resolved manager: `npm`, `yarn`, or `pnpm` |
| `package-manager-version` | Resolved version string |
| `cache` | Same value as `package-manager`, for `setup-node` `cache:` |

## Detection order

When `package-manager` is `auto`:

1. `packageManager` in the manifest, for example `"yarn@4.18.1"` or `"pnpm@10.15.0"`.
2. `devEngines.packageManager` if `packageManager` is missing.
3. Lockfile: `pnpm-lock.yaml` → pnpm, `yarn.lock` → Yarn, `package-lock.json` or `npm-shrinkwrap.json` → npm.
4. If nothing matches, fail with a message that names the files it looked for.

If both an input version and a `packageManager` pin exist and they disagree, fail. Keep the pin in one place.

## Version defaults

- npm: no separate install. If `packageManager` pins an npm version, that version is reported. Otherwise the Action reports the npm that is already on `PATH`, or `bundled` if npm is not available yet.
- Yarn Classic: if `yarn.lock` is a v1 lockfile and no pin exists, install Yarn `1.22.22`.
- Yarn Berry: a pin is required. Berry lockfiles contain `__metadata`, and installing an unpinned Berry release would guess the wrong major.
- pnpm: a pin is required when only `pnpm-lock.yaml` is present.

`packageManager` hashes such as `yarn@4.18.1+sha224.…` are accepted. The Action installs the exact version and verifies the npm registry integrity hash of the downloaded package.

## Install rules

- Use the version pin. Do not silently upgrade Yarn or pnpm.
- Prefer official release artifacts or `npm install` of the published package. Do not use `curl | bash`.
- Verify downloads when the upstream project publishes checksums.
- Work on GitHub-hosted Ubuntu, macOS, and Windows.
- Do not add a backend.
- Do not add telemetry.
- Keep the Action free.

Yarn and pnpm are installed from the npm registry packages for the pinned version: `yarn` for Yarn 1, `@yarnpkg/cli-dist` for modern Yarn, and `pnpm` for pnpm. pnpm 12 also installs the matching `@pnpm/exe.*` native package when the registry publishes one.

## Status

v0 is implemented. The Action is not published yet.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

`npm test` uses fixtures and mocked downloads. `npm run smoke` installs real Yarn and pnpm releases from the npm registry.

Commit `dist/` before publishing. GitHub Actions runs `dist/index.js`.

## License

MIT. See [LICENSE](LICENSE).
