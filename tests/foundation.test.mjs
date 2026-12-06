import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const required = ['README.md','SECURITY.md','RIGHTS.md','CONTRIBUTING.md','.gitignore','.editorconfig','.env.example','docs/architecture/overview.md','docs/product/baseline.md','docs/engineering/roadmap.md'];
test('foundation documents exist', () => { for (const file of required) assert.ok(existsSync(file), file); });
test('environment and signing files excluded', () => { const ignore = readFileSync('.gitignore','utf8').split(/\r?\n/); for (const pattern of ['.env','.env.*','!.env.example','*.jks','*.keystore','*.pem']) assert.ok(ignore.includes(pattern), pattern); });
test('example environment has no configured values', () => { for (const line of readFileSync('.env.example','utf8').split(/\r?\n/)) if (line.trim() && !line.startsWith('#')) assert.match(line,/^[A-Z_][A-Z0-9_]*=$/); });
