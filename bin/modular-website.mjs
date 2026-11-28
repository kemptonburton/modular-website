#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const digest = value => createHash('sha256').update(value).digest('hex');
async function readOptional(file) {
  try { return await fs.readFile(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function inside(root, relative) {
  if (typeof relative !== 'string' || !/^(src|scripts)\//.test(relative) || relative.includes('\\')) throw new Error(`Invalid framework path: ${relative}`);
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(path.resolve(root) + path.sep)) throw new Error(`Path escapes website: ${relative}`);
  return absolute;
}

/** Materialize package-owned files for Astro's filesystem routing and content loaders.
 * Preflight every file before writing. Never replace an undeclared local override.
 */
export async function prepareWebsite(root = process.cwd(), {sourceRoot = packageRoot, check = false} = {}) {
  root = path.resolve(root);
  if (root === path.resolve(sourceRoot)) throw new Error('Run prepare from a consuming website, not the library.');
  const config = JSON.parse(await fs.readFile(path.join(root, 'modular-website.json'), 'utf8'));
  const manifest = JSON.parse(await fs.readFile(path.join(sourceRoot, 'framework-files.json'), 'utf8'));
  const metadata = JSON.parse(await fs.readFile(path.join(sourceRoot, 'package.json'), 'utf8'));
  const overrides = new Set(config.overrides ?? []);
  for (const relative of overrides) {
    inside(root, relative);
    if (!manifest.includes(relative)) throw new Error(`Override is not a framework file: ${relative}`);
    if (!(await readOptional(inside(root, relative)))) throw new Error(`Missing site override: ${relative}`);
  }
  const stateFile = path.join(root, '.modular-website-state.json');
  const state = JSON.parse((await readOptional(stateFile))?.toString() ?? '{"files":{}}');
  const planned = [];
  const next = {};
  for (const relative of manifest) {
    if (overrides.has(relative)) continue;
    const routeFeature = relative.match(/^src\/pages\/(areas|docs|posts)(?:\/|\.)/)?.[1];
    if (routeFeature && config.features?.[routeFeature] === false) continue;
    const destination = inside(root, relative);
    const source = await fs.readFile(inside(path.join(sourceRoot, 'framework'), relative));
    const current = await readOptional(destination);
    const sourceHash = digest(source);
    if (current && digest(current) !== sourceHash && digest(current) !== state.files[relative]) {
      throw new Error(`Local changes in generated ${relative}. Move the change to modular-website/framework/${relative}, or declare a site override in modular-website.json.`);
    }
    next[relative] = sourceHash;
    if (!current || digest(current) !== sourceHash) planned.push({relative, destination, source});
  }
  for (const [relative, previousHash] of Object.entries(state.files)) {
    if (relative in next || overrides.has(relative)) continue;
    const destination = inside(root, relative);
    const current = await readOptional(destination);
    if (current && digest(current) !== previousHash) throw new Error(`Modified obsolete framework file: ${relative}`);
    if (current) planned.push({relative, destination, source: null});
  }
  // Keep new package files ignored automatically, including Astro route names
  // containing brackets, which have special meaning in Git ignore patterns.
  const ignoreFile = path.join(root, '.gitignore');
  const currentIgnore = (await readOptional(ignoreFile))?.toString() ?? '';
  const start = '# BEGIN modular-website generated files';
  const end = '# END modular-website generated files';
  const escapePattern = relative => '/' + [...relative].map(char => '[]*?!# \\'.includes(char) ? '\\' + char : char).join('');
  const ignoreBlock = [start, '/.modular-website-state.json', ...Object.keys(next).sort().map(escapePattern), end].join('\n');
  const previousBlock = new RegExp(`${start}[\\s\\S]*?${end}\\n?`, 'g');
  const baseIgnore = currentIgnore.replace(previousBlock, '').trimEnd();
  const nextIgnore = (baseIgnore ? baseIgnore + '\n\n' : '') + ignoreBlock + '\n';
  if (currentIgnore !== nextIgnore) planned.push({relative: '.gitignore', destination: ignoreFile, source: Buffer.from(nextIgnore)});
  if (check && planned.length) throw new Error(`Framework files need preparation: ${planned.map(file => file.relative).join(', ')}`);
  if (!check) {
    for (const {destination, source} of planned) {
      if (source === null) await fs.unlink(destination);
      else {
        await fs.mkdir(path.dirname(destination), {recursive: true});
        await fs.writeFile(destination, source);
      }
    }
    await fs.writeFile(stateFile, JSON.stringify({package: metadata.name, version: metadata.version, files: next}, null, 2) + '\n');
  }
  return {version: metadata.version, generated: Object.keys(next).length, overrides: overrides.size, changed: planned.length};
}

async function main() {
  const [command = 'help', ...args] = process.argv.slice(2);
  if (command === 'prepare') {
    if (args.some(arg => arg !== '--check')) throw new Error('Usage: modular-website prepare [--check]');
    const result = await prepareWebsite(process.cwd(), {check: args.includes('--check')});
    console.log(`modular-website ${result.version}: ${result.generated} shared files, ${result.overrides} site overrides; ${result.changed} changed.`);
  } else if (command === 'origin') {
    const relative = args[0]?.replaceAll('\\', '/');
    inside(process.cwd(), relative);
    const config = JSON.parse(await fs.readFile('modular-website.json', 'utf8'));
    console.log((config.overrides ?? []).includes(relative) ? `Site-owned override: ${relative}` : `Shared library: https://github.com/kemptonburton/modular-website/blob/main/framework/${relative}`);
  } else if (command === 'help' || command === '--help') {
    console.log('modular-website prepare [--check]\nmodular-website origin src/path/to/file\n\nRead README.md and AI-USAGE.md in the modular-website package before editing shared files.');
  } else throw new Error(`Unknown command: ${command}`);
}
if (process.argv[1] && pathToFileURL(await fs.realpath(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
