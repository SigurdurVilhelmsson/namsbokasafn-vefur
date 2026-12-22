#!/usr/bin/env node

/**
 * Write the two nginx maps (scripts/lib/nginx-maps.js) into static/_nginx/, which the build
 * copies to build/_nginx/ and the deploy sends to the server, where nginx reads them on a
 * reload. Runs in prepare-content, after the sitemap, from the same tables of contents.
 *
 * Usage: node scripts/generate-nginx-maps.js
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBookConfig } from './lib/book-config.js';
import {
	CANONICAL_MAP,
	NGINX_MAP_DIR,
	REDIRECT_MAP,
	contentCanonicalRules,
	formatCanonicalMap,
	formatRedirectMap,
	sectionRedirects
} from './lib/nginx-maps.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = join(ROOT, 'static', 'content');
const OUTPUT_DIR = join(ROOT, 'static', NGINX_MAP_DIR);

const { books } = await loadBookConfig(ROOT);
const redirects = sectionRedirects(CONTENT_DIR);
const rules = contentCanonicalRules(CONTENT_DIR, books);

mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, REDIRECT_MAP), formatRedirectMap(redirects), 'utf-8');
writeFileSync(join(OUTPUT_DIR, CANONICAL_MAP), formatCanonicalMap(rules), 'utf-8');
console.log(
	`Generated static/${NGINX_MAP_DIR}/${REDIRECT_MAP} (${redirects.length} redirects) and ` +
		`${CANONICAL_MAP} (${rules.length} rules)`
);
