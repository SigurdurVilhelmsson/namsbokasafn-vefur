# Node 26 with its bundled npm 11 in January, no npm 12, the server's Ubuntu later

- **Date:** 2026-12-07
- **Status:** Ruled. The dev machine, CI and the prod server move from Node 22 to Node 26 in January 2027, with the npm 11 that Node 26 ships. npm 12 is not taken. The prod server's upgrade to Ubuntu 26.04 comes later, as its own job.
- **Decided by:** [USER], after a cost/benefit that this repo's session and the efni session measured together on 2026-12-07
- **Names:** no earlier decision file in this repo. It changes what CLAUDE.md's dependency rule 3 pins (the Node floor `>=22.22.2`, `.nvmrc` 22, CI `node-version: '22'`). In efni it bears on its CLAUDE.md runtime section ("Do not 'upgrade to Node 24' as a runtime bump", which is "really an npm 10 → npm 11 lockfile migration"); that section is efni's to change.
- **Brief:** the two sessions' messages of 2026-12-07. Messages are not a durable record, so the measurements are restated below, each with what produced it.
- **Gates:** the Node 26 step in both repos and on the prod server. Not the SvelteKit 3 train, which goes first and on its own.

> **Frozen record, dated 2026-12-07.** It records what was decided that day and why. Do not edit it: a later change is a new dated file in `docs/decisions/` that names this one.

## Question

Node 22, which both repos, CI and the prod server run, reaches its end of life on **2027-04-30** (`nodejs/Release`'s `schedule.json`). Should the dev machine and the prod server move to Node 26, to npm 12, and the prod server to Ubuntu 26.04.1? What does each cost, and what does each buy?

## Rulings

### Node 26, with the npm 11 it ships, in January

- The dev machine, CI and the prod server move from Node 22 to Node 26 in January 2027, after the SvelteKit 3 train and not on the same train, well before 2027-04-30.
- npm is the one Node 26 bundles: Node 26.14.0 (2026-11-30) ships npm 11.21.3 (`nodejs.org/dist/index.json`, and `nvm install 26` prints it).
- Why 26 and not 24: Node 24 went into maintenance on 2026-10-20 and ends on 2028-04-30; Node 26 has been Active LTS since 2026-10-28 and ends on 2029-04-30. Both bundle npm 11, so stopping at 24 saves nothing and means a second move a year sooner.

### No npm 12

- Neither repo needs anything npm 12 brings.
- npm publishes no end-of-life dates (its README points to Node's support table). npm 10.9.11, 11.21.3 and 12.2.3 were all released on 2026-11-18, so npm 11 is still patched. That npm 11 stays supported about as long as Node 24 and 26 bundle it is an inference, not npm's policy.
- npm 12 has a measured cost in efni (below): its server install fails and empties `server/node_modules` first. A fix exists (`--allow-remote=root`), but it has to be in place before npm 12 reaches the server.

### The prod server's Ubuntu 26.04 later, as its own job

- The dev machine already runs Ubuntu 26.04.1 LTS (both sessions read `/etc/os-release`), and everything measured below ran on it.
- The prod server runs Ubuntu 24.04.5, which has standard support into 2029, so nothing forces the upgrade now.
- 26.04's own archive carries `nodejs` 22.22.1 (`apt-cache madison nodejs` on the dev machine), so the OS upgrade does not move Node: Node 26 comes from NodeSource either way.
- The OS upgrade moves much that neither repo controls: nginx 1.24 → 1.28 under the hand-applied site config with its 11 CSP blocks, certbot, logrotate and systemd (which efni models, below), and other sites and services on the same server that are outside both repos. So it is planned on its own, with a server snapshot first.

## Measurements

### This repo (2026-12-07, local, on the dev machine)

- `nvm install 26` gave v26.14.0 with npm 11.21.3; the default stayed 22 (a fresh login shell gives v22.22.2).
- **Lockfile engines:** 0 entries whose `engines.node` excludes 26.0.0, in `main`'s lockfile (`5924590`) and in `trial/kit3-migration`'s. Detector: `node -e 'const s=require("./node_modules/semver"),l=require("./package-lock.json").packages;for(const[k,v]of Object.entries(l)){const r=v.engines&&v.engines.node;if(r&&!s.satisfies("26.0.0",r))console.log(k,r)}'` (it needs a top-level `semver`, which this repo has and efni's root does not). Install scripts in the tree: esbuild and fsevents only.
- **Under Node 26, on `trial/kit3-migration` with kit 3.5.1:** `npm ci` exit 0 with the lockfile unchanged; vitest 97 files, 2,022 tests; `npm run check` 0 errors; lint clean; the build passes with the same 14 `prerender_http_error` warnings as under Node 22; `deploy.js` reads 123 precache entries, none missing. The build is byte-identical to Node 22's build of the same commit: the same hashed bundle names, and `sw.js` differs only in the app shell's revision, which changes on every build. No Node deprecation or experimental warnings in any log.
- **npm 12.2.3, in a scratch copy of the same branch under Node 26:** `npm ci` exit 0, and esbuild's postinstall is blocked (`bin/esbuild` stays a Node.js script instead of the native binary), yet esbuild's API and CLI work, vitest passes, and the build passes with bundles identical to the npm 11 build. npm 11.21.3 only warns about the same script and runs it.
- **Lockfile churn** (`npm install --package-lock-only --ignore-scripts` on the 3.5.1 lockfile): npm 11.21.3 and npm 12.2.3 leave it byte-identical; npm 10.9.7 strips 42 lines (the `libc` blocks).
- **The prod server**, read-only over SSH: Ubuntu 24.04.5, Node 22 from NodeSource's `node_22.x` apt source with npm 10. The server's Node runs efni's Ritstjóri and a service of another project; nothing of this repo runs there (nginx serves the static build).

### efni (2026-12-07, the efni session, `origin/main` `15043866f`; the ones marked were re-measured from this repo)

- **Pins:** `.nvmrc` 22; engines `>=22.12.0` in `package.json` and `server/package.json`; `node-version: '22'` in six workflow places. `tools/__tests__/ci-node-version.test.js` fails if any of them drifts from `.nvmrc`, so efni's bump is one commit. `scripts/deploy.sh` aborts when `/usr/bin/node`'s major differs from `.nvmrc`'s, so on the server the bump and the Node swap land together.
- **Lockfile engines:** 0 of 121 entries with `engines.node` exclude 26.0.0 in the root lock, 0 of 104 in the server's.
- **Native addons:** one in the server tree, `better-sqlite3` 13.2.0, whose prebuild is N-API (`napi_register_module_v1` present, no `node_register_module_vNN`). **Re-measured here under Node 26** (ABI 147, a scratch copy of the server manifests): `npm ci --omit=dev` with npm 11.21.3 exit 0, and the module loads and queries (SQLite 3.54.1). So a Node major change needs no addon rebuild. A full server boot under Node 26 was not tried.
- **npm 12.2.3** `ci --omit=dev` on the server manifests: exit 1, `EALLOWREMOTE … Refusing to fetch "xlsx@https://cdn.sheetjs.com/…"` (`server/package.json` pins that tarball on purpose), **and `server/node_modules` emptied before the failure** (163 entries → 0; **re-measured here**). `deploy.sh`'s exit trap would then start the service on the empty tree. With `--allow-remote=root`: exit 0 (**re-measured here**).
- **Lockfile churn:** the root lock is byte-identical under npm 11.21.3 and 12.2.3, while npm 10.9.7 changes 30 lines; the server's lock is byte-identical under all three. Both locks have 0 `@emnapi` entries, so the npm 11 lockfile hazard in efni's CLAUDE.md has nothing to act on today.
- **Ubuntu:** `server/scripts/read-research-preconditions.js` models logrotate 3.21.0 and journald as on 24.04; 26.04 has logrotate 3.22.0 and systemd 259, so the server's OS upgrade means re-measuring that model. `deploy.sh` and `backup-db.sh` hard-code `/usr/bin/node`.

## What follows

- **This repo:** one PR moves the engines floor, `.nvmrc` and CI's three `node-version` pins to 26 and rewrites CLAUDE.md's dependency rule 3. Its gates: `npm ci`, vitest, check, lint, the build compared with Node 22's, and the e2e suite.
- **efni:** its one commit (`.nvmrc`, the six workflow pins, both engines floors), and its CLAUDE.md runtime section brought up to date by efni.
- **The prod server:** NodeSource's source from `node_22.x` to `node_26.x`, in a staged `apply.sh` that [USER] runs (it needs root), in the same sitting as efni's deploy, after the live build is backed up. The other project's service that uses the server's Node is checked first.
- **The dev machine:** `nvm alias default 26` once both repos pin 26. The deploy lane builds with the dev machine's Node.
- **Not measured yet:** NodeSource's `node_26.x` installing on Ubuntu 24.04; a full Ritstjóri boot and the e2e suites under Node 26; the other project's service; npm 12 adding a new dependency; which Ubuntu GitHub's `ubuntu-latest` runs.

## Options not chosen

- Stay on Node 22 until its end of life on 2027-04-30.
- Node 24: the same npm 11 move, a year less support.
- npm 12 with the Node upgrade, with `allow-remote` configured in efni first.
- The prod server's Ubuntu 26.04 together with Node 26, in one sitting.
