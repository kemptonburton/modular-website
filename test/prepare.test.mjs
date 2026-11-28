import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {prepareWebsite} from '../bin/modular-website.mjs';

async function fixture(t, overrides = []) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'modular-website-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const sourceRoot = path.join(root, 'library'), site = path.join(root, 'site');
  await fs.mkdir(path.join(sourceRoot, 'framework/src'), {recursive: true});
  await fs.mkdir(site);
  await fs.writeFile(path.join(sourceRoot, 'package.json'), JSON.stringify({name:'framework', version:'1.0.0'}));
  await fs.writeFile(path.join(sourceRoot, 'framework-files.json'), JSON.stringify(['src/shared.ts']));
  await fs.writeFile(path.join(sourceRoot, 'framework/src/shared.ts'), 'shared v1');
  await fs.writeFile(path.join(site, 'modular-website.json'), JSON.stringify({overrides}));
  return {sourceRoot, site, output:path.join(site, 'src/shared.ts')};
}

test('prepares a clean site, verifies it, and updates unchanged generated files', async t => {
  const f = await fixture(t);
  assert.equal((await prepareWebsite(f.site, f)).generated, 1);
  assert.equal((await prepareWebsite(f.site, {...f, check:true})).changed, 0);
  await fs.writeFile(path.join(f.sourceRoot, 'framework/src/shared.ts'), 'shared v2');
  await assert.rejects(prepareWebsite(f.site, {...f, check:true}), /need preparation/);
  await prepareWebsite(f.site, f);
  assert.equal(await fs.readFile(f.output, 'utf8'), 'shared v2');
});

test('preserves a declared site-owned override', async t => {
  const f = await fixture(t, ['src/shared.ts']);
  await fs.mkdir(path.dirname(f.output), {recursive:true});
  await fs.writeFile(f.output, 'site-specific');
  assert.equal((await prepareWebsite(f.site, f)).overrides, 1);
  assert.equal(await fs.readFile(f.output, 'utf8'), 'site-specific');
});

test('refuses unowned files and locally modified generated files', async t => {
  const f = await fixture(t);
  await fs.mkdir(path.dirname(f.output), {recursive:true});
  await fs.writeFile(f.output, 'user work');
  await assert.rejects(prepareWebsite(f.site, f), /Local changes/);
  await fs.unlink(f.output);
  await prepareWebsite(f.site, f);
  await fs.writeFile(f.output, 'new user work');
  await assert.rejects(prepareWebsite(f.site, f), /Local changes/);
  assert.equal(await fs.readFile(f.output, 'utf8'), 'new user work');
});

test('removes obsolete generated files, but preserves modified obsolete files', async t => {
  const f = await fixture(t);
  await prepareWebsite(f.site, f);
  await fs.writeFile(path.join(f.sourceRoot, 'framework-files.json'), '[]');
  await fs.writeFile(f.output, 'user modification');
  await assert.rejects(prepareWebsite(f.site, f), /Modified obsolete/);
  await fs.writeFile(f.output, 'shared v1');
  await prepareWebsite(f.site, f);
  await assert.rejects(fs.stat(f.output), {code:'ENOENT'});
});

test('rejects escaping paths and missing overrides before writing', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.sourceRoot, 'framework-files.json'), '["src/../../escape"]');
  await assert.rejects(prepareWebsite(f.site, f), /escapes website/);
  await fs.writeFile(path.join(f.sourceRoot, 'framework-files.json'), '["src/shared.ts"]');
  await fs.writeFile(path.join(f.site, 'modular-website.json'), '{"overrides":["src/shared.ts"]}');
  await assert.rejects(prepareWebsite(f.site, f), /Missing site override/);
});

test('optional route groups can be disabled without deleting a site override', async t => {
  const f = await fixture(t, ['src/shared.ts']);
  await fs.mkdir(path.dirname(f.output), {recursive:true});
  await fs.writeFile(f.output, 'site-owned');
  await fs.mkdir(path.join(f.sourceRoot, 'framework/src/pages/docs'), {recursive:true});
  await fs.writeFile(path.join(f.sourceRoot, 'framework/src/pages/docs/index.astro'), 'Docs');
  await fs.writeFile(path.join(f.sourceRoot, 'framework-files.json'), '["src/shared.ts","src/pages/docs/index.astro"]');
  await prepareWebsite(f.site, f);
  await fs.writeFile(path.join(f.site, 'modular-website.json'), '{"overrides":["src/shared.ts"],"features":{"docs":false}}');
  await prepareWebsite(f.site, f);
  await assert.rejects(fs.stat(path.join(f.site, 'src/pages/docs/index.astro')), {code:'ENOENT'});
  assert.equal(await fs.readFile(f.output, 'utf8'), 'site-owned');
});

test('preparation maintains literal Git ignore patterns for dynamic routes', async t => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.sourceRoot, 'framework/src/pages'), {recursive:true});
  await fs.writeFile(path.join(f.sourceRoot, 'framework/src/pages/[slug].astro'), 'Post');
  await fs.writeFile(path.join(f.sourceRoot, 'framework-files.json'), '["src/shared.ts","src/pages/[slug].astro"]');
  await fs.writeFile(path.join(f.site, '.gitignore'), '/node_modules\n');
  await prepareWebsite(f.site, f);
  const ignore = await fs.readFile(path.join(f.site, '.gitignore'), 'utf8');
  assert.ok(ignore.startsWith('/node_modules\n'));
  assert.ok(ignore.includes('/src/pages/\\[slug\\].astro'));
  await prepareWebsite(f.site, {...f, check:true});
});
