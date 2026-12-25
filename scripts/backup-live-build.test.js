import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// A string, not new URL(): the jsdom test environment replaces the global URL class.
const SCRIPT = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'backup-live-build.sh'), 'utf8');

const hasRsync = spawnSync('rsync', ['--version']).status === 0;

it.runIf(process.env.CI)('rsync is there, so the tests below run in CI', () => {
	expect(hasRsync).toBe(true);
});

/**
 * The deploy checklist's step 6, on a small live build in a temporary folder. The script goes in
 * through stdin, as `ssh … 'bash -s' < scripts/backup-live-build.sh` sends it.
 */
describe.skipIf(!hasRsync)('backup-live-build.sh', () => {
	let root, live, backups;

	const put = (dir, file, text) => {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(join(dir, file), text);
	};
	const run = () =>
		spawnSync('bash', ['-s'], {
			input: SCRIPT,
			encoding: 'utf8',
			env: { ...process.env, LIVE_BUILD: live, BACKUP_DIR: backups }
		});
	const backup = () => join(backups, readdirSync(backups)[0]);
	const filesIn = (dir) =>
		readdirSync(dir, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
			.sort();

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), 'backup-live-build-'));
		live = join(root, 'live');
		backups = join(root, 'backups');
		put(live, '_app/version.json', '{"version":"1798187897019"}');
		put(live, 'index.html', 'home');
		put(live, 'content/book/toc.json', '{}');
		put(live, 'content/book/downloads/figure.svg', 'a figure in a folder with the same name');
		put(live, 'downloads/book/book.pdf', 'a big PDF');
		put(live, 'downloads/book/manifest.json', '{}');
	});
	afterEach(() => rmSync(root, { recursive: true, force: true }));

	it('copies the whole build except the PDFs in downloads/', () => {
		run();
		expect(filesIn(backup())).toEqual([
			'_app/version.json',
			'content/book/downloads/figure.svg',
			'content/book/toc.json',
			'index.html'
		]);
	});

	it('passes, and says what it left out', () => {
		const { status, stdout } = run();
		expect(stdout.trim().split('\n')).toEqual([
			'left out: downloads/ (2 files), which no deploy touches',
			'files: live 4, backup 4',
			`the backup matches the live build: ${backup()}`
		]);
		expect(status).toBe(0);
	});

	it('says nothing about downloads/ when the live build has none', () => {
		rmSync(join(live, 'downloads'), { recursive: true });
		const { status, stdout } = run();
		expect(stdout).not.toContain('downloads');
		expect(status).toBe(0);
	});

	it('keeps the modification times, which nginx makes its ETags from', () => {
		utimesSync(join(live, 'index.html'), 1_700_000_000, 1_700_000_000);
		run();
		expect(statSync(join(backup(), 'index.html')).mtimeMs).toBe(1_700_000_000_000);
	});

	it('passes a backup that an older version of the script made, with the PDFs in it', () => {
		run();
		put(backup(), 'downloads/book/book.pdf', 'an older PDF');
		const { status, stdout } = run();
		expect(stdout).toContain('is there already: checking it');
		expect(stdout).toContain('the backup matches the live build: ');
		expect(status).toBe(0);
	});

	it.each([
		['differs', () => put(backup(), 'index.html', 'another home')],
		['is missing', () => rmSync(join(backup(), 'content/book/downloads/figure.svg'))]
	])('stops when a file in the backup %s', (_, damage) => {
		run();
		damage();
		const { status, stdout } = run();
		expect(stdout).toContain('STOP: the backup differs from the live build');
		expect(status).toBe(1);
	});

	it("the checklist's rollback brings the old build back and leaves the PDFs alone", () => {
		run();
		put(live, 'index.html', 'a bad deploy');
		put(live, 'downloads/book/book.pdf', 'a newer PDF');
		spawnSync('rsync', ['-a', `${backup()}/`, `${live}/`]);
		expect(readFileSync(join(live, 'index.html'), 'utf8')).toBe('home');
		expect(readFileSync(join(live, 'downloads/book/book.pdf'), 'utf8')).toBe('a newer PDF');
		expect(existsSync(join(live, 'downloads/book/manifest.json'))).toBe(true);
	});
});
