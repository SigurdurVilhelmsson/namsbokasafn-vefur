# SvelteKit 3 · device QA after the deploy

- **Date:** 2026-12-07
- **Status:** Ruled. The QA no test sees comes after the deploy, on the live site, with the server's backup of the previous build as the rollback.
- **Decided by:** [USER], after asking what blocks the kit 3 train
- **Names:** adds to `docs/decisions/2026-11-09-kit3-lib-alias-privacy-line-and-buildsw.md`, which counts "the offline checks on a real phone and iPad" in the step's cost but does not say when they run. This file says when; it replaces nothing in that one.
- **Brief:** CLAUDE.md's "SvelteKit 3" status item on `trial/kit3-migration` ("Before the train", as of `0f6bdeb`), and `docs/plans/2026-11-09-kit3-trial-sizing.md`, "QA in December"
- **Gates:** the kit 3 train (train 20, late December 2026 to the first week of January 2027)

> **Frozen record, dated 2026-12-07.** It records what was decided that day and why. Do not edit it: a later change is a new dated file in `docs/decisions/` that names this one.

## Question

The branch's status item put the QA no test sees before the train: a link to the page you are on re-runs its load, kit's own new-version handling beside 'Uppfæra', and the offline set on a real phone and the iPad, as for train 11. Then the gates, the merge and the deploy.

The offline set can't run on a build that isn't deployed. A phone reaches this machine only over plain `http://`, which is not a secure context: measured for S0.4 on 2026-10-23, the browser then has no `crypto.randomUUID`, no `caches` and no service worker (`docs/plans/2026-10-23-trial-merge-measurements.md` records the first). No doc in this repo names a route to an undeployed build over HTTPS.

So: is the device QA a gate before the merge, or a check on the live site after the deploy?

## Ruling

**After the deploy, on the live site, with the server's backup of the previous build as the rollback.**

- The QA is the same list: the link to the page you are on, kit's new-version handling beside 'Uppfæra', and the offline set on a real phone and the iPad.
- Every train backs up the live build on the server before it deploys and checks the copy (`docs/guides/deployment.md`, "The deploy lane", step 6, `scripts/backup-live-build.sh`), and the train's status entry names the restore (`rsync -a ~/backups/<folder>/ /var/www/namsbokasafn-vefur/build/`). That restore is the rollback if the QA finds a fault.

## What follows

- CLAUDE.md's status item on the branch says so (`016b462`): "Before the train" ends with the gates (with `OLD_BUILD` a build of the commit deployed then), the merge and the deploy, and the QA comes after; "For [USER]" says the QA comes once the train is deployed.
- What covers the rollback before the train: `e2e/sw-upgrade.spec.ts`'s rollback block (`927cc73`). A reader on the kit 3 build downloads part of chemistry; the kit 2 build is served again, as the restore does, keeping kit 3's `/_app/immutable/`; the kit 2 worker takes over by 'Uppfæra núna' and by closing every tab. The precache then holds kit 2's shell only, `offline-book:<slug>` keeps every entry, and offline the downloaded section opens. Two mutants each failed both tests: a restored worker that fails to install, and a rollback that deletes the downloaded book. Both workers open their expiry database (`workbox-expiration`, version 1, store `cache-entries`) the same way, read from the two built workers.
- Not measured before the train: a rollback on a real device or in Safari, and a reader whose worker is mid-update when the backup goes back.
- The train falls between semesters ([USER], 2026-11-02), so few readers are on the site while the QA runs.

## Options not chosen

- A gate before the merge, on an undeployed build over HTTPS. Two routes, neither tried here: an Android phone over USB with `adb reverse`, so the phone sees the build as `localhost`, which is a secure context (no iOS equivalent); or a staging host with TLS on the server, a root step.
- A gate before the merge over plain `http://` on the local network: not possible for the offline set, which needs a service worker.
