#!/usr/bin/env node
// fribblr:managed-setup
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createServer } from 'node:net';
import { inflateRawSync } from 'node:zlib';
import { readFile, realpath, lstat, mkdir, rename, rm, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);
export const DEFAULT_REPO = 'elenaOnline/fribblr';
// The package name, the archive root, the release file prefix and the folder a
// host project keeps fribblr in. An app folder whose package.json says another
// name (upstream Tinka's is board-room) is never replaced.
export const PACKAGE = 'fribblr';
const PROJECT_FOLDER = 'fribblr';
// Same as DEFAULT_PORT in lib/config.mjs (this file stays standalone).
export const DEFAULT_PORT = 45080;
const CLONE = `git clone https://github.com/${DEFAULT_REPO}.git /absolute/fribblr`;
const USER_AGENT = 'fribblr-updater';
// Versions stay X.Y.Z for npm, tags and comparison; people see X.Y (releases bump the
// minor only). A non-zero patch, from an older release, is kept: 1.1.0 -> 1.1, 1.0.4 -> 1.0.4.
export const displayVersion = version => String(version ?? '').replace(/^(\d+\.\d+)\.0$/, '$1');
// X.Y is accepted wherever a version is typed and means X.Y.0; anything else is unchanged.
export const fullVersion = version => typeof version === 'string' && /^\d+\.\d+$/.test(version) ? `${version}.0` : version;
const stableSemver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const isStableVersion = value => typeof value === 'string' && stableSemver.test(value) && value.split('.').every(part => Number.isSafeInteger(Number(part)));
function compareVersions(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
}
const maxZipBytes = 100 * 1024 * 1024;
const maxFileBytes = 20 * 1024 * 1024;
const maxEntries = 10000;
const archiveTimeoutMs = 25000;
const requiredFiles = ['package.json', 'cli.mjs', 'server.mjs', 'public/home.html', 'lib/config.mjs', 'docs/PROTOCOL.md'];
const usage = `Usage:
  node /absolute/fribblr-checkout/scripts/install.mjs --project /absolute/project [--port auto|NUMBER] [--boards design/boards] [--label TEXT]
      (installs that checkout into the project, then starts it)
  node fribblr-install.mjs --project /absolute/project [--port auto|NUMBER] [--boards design/boards] [--label TEXT] [--version X.Y.Z]
  node fribblr/setup.mjs [--version X.Y.Z | --zip PATH --checksum PATH]
  node install.mjs [--repo OWNER/REPO] [--version X.Y.Z] --install-dir /absolute/app [--config /absolute/config.json]
  node install.mjs --zip /absolute/fribblr-vX.Y.Z.zip --checksum /absolute/fribblr-vX.Y.Z.zip.sha256 --install-dir /absolute/app [--config /absolute/config.json]`;

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function inside(base, candidate) {
  const relative = path.relative(base, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}
async function exists(candidate) {
  try { return await lstat(candidate); }
  catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null; throw error; }
}
// Agent sandboxes on macOS (Codex, for one) refuse `ps`. They may also refuse a local
// server, refuse signals to other programs, and stop what they started. A slow or
// missing `ps` is no sandbox.
let sandbox;
export const sandboxed = () => sandbox ||= (async () => {
  if (process.env.CODEX_SANDBOX) return true;
  // A refused spawn throws at once (EPERM) instead of rejecting, so await inside try.
  try { await execFileAsync('ps', ['-p', String(process.pid), '-o', 'command='], { timeout: 3000 }); return false; }
  catch (error) { return ['EPERM', 'EACCES', 126].includes(error.code); }
})();
export function localServerRefused() {
  return new Promise(resolve => {
    const probe = createServer();
    probe.once('error', error => resolve(['EPERM', 'EACCES'].includes(error.code)));
    probe.listen(0, '127.0.0.1', () => probe.close(() => resolve(false)));
  });
}
// Commands to paste into another terminal, whose PATH may lack this Node.
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
const word = value => /^[\w@%+=:,./-]+$/.test(value) ? value : quote(value);
export function appCommand(app, configPath, action = 'start') {
  const folder = path.dirname(app);
  if (path.basename(app) === 'app' && path.basename(folder) === PROJECT_FOLDER && configPath === path.join(folder, 'local/config.json')) return `cd ${quote(path.dirname(folder))} && ${quote(process.execPath)} fribblr/app/cli.mjs ${action} --config fribblr/local/config.json`;
  return `${quote(process.execPath)} ${quote(path.join(app, 'cli.mjs'))} ${action} --config ${quote(configPath)}`;
}
export const thisCommand = () => `cd ${quote(process.cwd())} && ${[quote(process.execPath), ...process.argv.slice(1).map(word)].join(' ')}`;
// One command, two ways out: the agent's own permission request, else the person.
const OUTSIDE = 'Run this outside the sandbox:';
// `question` is for a person who knows nothing of sandboxes or servers.
const MAY_START = 'May I start fribblr so that it keeps running after I finish?';
export const outside = (command, question = MAY_START) => `${OUTSIDE} ask for permission ("${question}"), or, if you cannot, ask the person to run it in their own terminal:\n${command}`;
// Shared only by cooperating start/install commands for this app copy. No registry.
function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; }
}
export function operationLockPath(app) { return path.join(path.dirname(app), `.${path.basename(app)}.operation-lock`); }
export async function withAppLock(app, action, { token = process.env.TINKA_OPERATION_TOKEN, waitMs = 20000 } = {}) {
  app = await canonicalFuturePath(app);
  const lock = operationLockPath(app);
  await mkdir(path.dirname(lock), { recursive: true });
  const deadline = Date.now() + waitMs;
  const identity = randomUUID();
  for (;;) {
    try { await mkdir(lock); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = await readFile(path.join(lock, 'owner.json'), 'utf8').then(JSON.parse).catch(() => null);
      if (owner && owner.token === token && processAlive(owner.pid)) return action(token);
      if (owner && Number.isSafeInteger(owner.pid) && !processAlive(owner.pid)) {
        // A recovery guard prevents two stale-owner cleaners deleting a successor.
        const guard = `${lock}.recovery`;
        try { await mkdir(guard); } catch (error) { throw new Error(`App operation recovery needs review: ${guard}`); }
        try {
          const current = JSON.parse(await readFile(path.join(lock, 'owner.json'), 'utf8'));
          if (current.token === owner.token && !processAlive(current.pid)) await rm(lock, { recursive: true });
        } finally { await rm(guard, { recursive: true, force: true }); }
        continue;
      }
      if (Date.now() >= deadline) throw new Error(`Another app operation is active or needs recovery: ${lock}`);
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  }
  try {
    await writeFile(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, token: identity }), { flag: 'wx' });
    return await action(identity);
  } finally { await rm(lock, { recursive: true, force: true }); }
}

export async function installationPristine(app) {
  const receipt = await readFile(path.join(app, 'INSTALLATION.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (!receipt?.files || typeof receipt.files !== 'object' || Array.isArray(receipt.files) || !Object.keys(receipt.files).length) return false;
  const actual = {};
  async function walk(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (relative === 'INSTALLATION.json') continue;
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), `${relative}/`);
      else if (entry.isFile()) actual[relative] = createHash('sha256').update(await readFile(path.join(directory, entry.name))).digest('hex');
      else throw new Error('Installed app contains a symlink or unsupported file.');
    }
  }
  try { await walk(app); } catch { return false; }
  return Object.keys(actual).length === Object.keys(receipt.files).length && Object.entries(actual).every(([file, digest]) => receipt.files[file] === digest);
}

async function hasReceiptBaseline(app) {
  const receipt = await readFile(path.join(app, 'INSTALLATION.json'), 'utf8').then(JSON.parse).catch(() => null);
  return Boolean(receipt?.files && typeof receipt.files === 'object' && !Array.isArray(receipt.files) && Object.keys(receipt.files).length > 0);
}

export const MAJOR_UPDATE_CONSENT = 'This is a major update; ask the user before updating.';
export function majorUpdate(fromVersion, toVersion) {
  const stable = /^\d+\.\d+\.\d+$/;
  return stable.test(fromVersion || '') && stable.test(toVersion || '') && fromVersion.split('.')[0] !== toVersion.split('.')[0];
}
// Validate stable semver, migration === 'none', schemas and runtime. Do not
// reject when fromVersion is absent from fromVersions; published compatibility
// retains fromVersions so <= 1.11 updaters validate cleanly.
export function compatibilityError(metadata, { fromVersion, toVersion, workspaceSchema = 1, nodeVersion = process.versions.node, platform = process.platform, allowMajor = false } = {}) {
  const stable = /^\d+\.\d+\.\d+$/;
  if (!stable.test(fromVersion || '') || !stable.test(toVersion || '')) return 'Prerelease or unknown version requires review.';
  if (!allowMajor && majorUpdate(fromVersion, toVersion)) return MAJOR_UPDATE_CONSENT;
  if (!metadata || metadata.schemaVersion !== 1 || metadata.version !== toVersion || (metadata.fromVersions !== undefined && (!Array.isArray(metadata.fromVersions) || metadata.fromVersions.some(version => typeof version !== 'string' || !stable.test(version))))) return 'Release compatibility metadata requires review.';
  if (metadata.migration !== 'none' || !Array.isArray(metadata.schemas?.config) || !Array.isArray(metadata.schemas?.workspace) || metadata.schemas.config.some(value => !Number.isInteger(value)) || metadata.schemas.workspace.some(value => !Number.isInteger(value)) || !metadata.schemas.config.includes(1) || !metadata.schemas.workspace.includes(workspaceSchema)) return 'Schema compatibility or migration requires review.';
  const minimum = typeof metadata.runtime?.node === 'string' ? /^>=(\d+)$/.exec(metadata.runtime.node) : null;
  if (!minimum || Number(minimum[1]) < 22 || Number(nodeVersion.split('.')[0]) < Number(minimum[1]) || !Array.isArray(metadata.runtime?.platforms) || metadata.runtime.platforms.some(value => typeof value !== 'string' || !['darwin', 'linux'].includes(value)) || !metadata.runtime.platforms.includes(platform)) return 'Runtime compatibility requires review.';
  return null;
}

export function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index];
    if (name === '--help') return { help: true };
    if (!['--project', '--boards', '--label', '--port', '--repo', '--version', '--zip', '--checksum', '--install-dir', '--config'].includes(name) || options[name] || !args[index + 1] || args[index + 1].startsWith('--')) throw new Error(usage);
    options[name] = args[++index];
  }
  if (!options['--project'] && path.basename(fileURLToPath(import.meta.url)) === 'setup.mjs') options['--project'] = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  if (options['--project'] && (options['--install-dir'] || options['--config'])) throw new Error('Use --project or --install-dir/--config, not both.');
  if (!options['--project'] && (options['--boards'] || options['--label'] || options['--port'])) throw new Error('--boards, --label and --port require --project.');
  if (options['--port'] && options['--port'] !== 'auto' && !(/^\d+$/.test(options['--port']) && Number(options['--port']) >= 1 && Number(options['--port']) <= 65535)) throw new Error('--port is auto or a port number from 1 to 65535.');
  if (options['--version']) options['--version'] = fullVersion(options['--version']);
  if (options['--version'] && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(options['--version'])) throw new Error('Use a version such as 1.1 (or 1.1.0).');
  if ((!options['--install-dir'] && !options['--project']) || (options['--repo'] && options['--zip']) || Boolean(options['--checksum']) !== Boolean(options['--zip'])) throw new Error(usage);
  return options;
}
function expectedChecksum(text, filename) {
  const match = text.trim().match(/^([a-fA-F0-9]{64})(?:\s+\*?([^\r\n]+))?$/);
  if (!match) throw new Error('Invalid SHA-256 checksum file.');
  if (match[2] && match[2].trim() !== filename) throw new Error('Checksum names a different ZIP.');
  return match[1].toLowerCase();
}
function verifyChecksum(bytes, text, filename) {
  const expected = expectedChecksum(text, filename);
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) throw new Error('ZIP SHA-256 does not match its checksum.');
}

function safeEntryName(name, directory) {
  if (!name.startsWith(`${PACKAGE}/`)) throw new Error(`Unexpected ZIP root: ${name}`);
  const relative = name.slice(PACKAGE.length + 1);
  if (!relative) {
    if (directory) return null;
    throw new Error('ZIP root cannot be a file.');
  }
  if (relative.includes('\\') || relative.includes('\0') || relative.startsWith('/') || relative.includes(':')) throw new Error(`Unsafe ZIP path: ${name}`);
  const components = relative.replace(/\/$/, '').split('/');
  if (components.some(component => !component || component === '.' || component === '..' || component.startsWith('.'))) throw new Error(`Unsafe ZIP path: ${name}`);
  return components.join('/');
}

export function readSafeZip(bytes) {
  if (bytes.length > maxZipBytes) throw new Error('ZIP exceeds the size limit.');
  let end = -1;
  for (let position = bytes.length - 22; position >= Math.max(0, bytes.length - 65557); position -= 1) {
    if (bytes.readUInt32LE(position) === 0x06054b50) { end = position; break; }
  }
  if (end < 0) throw new Error('ZIP end record is missing.');
  const count = bytes.readUInt16LE(end + 10);
  const centralSize = bytes.readUInt32LE(end + 12);
  const centralStart = bytes.readUInt32LE(end + 16);
  if (count > maxEntries || count === 0xffff || centralSize === 0xffffffff || centralStart === 0xffffffff || centralStart + centralSize > end) throw new Error('Unsupported ZIP directory.');
  let cursor = centralStart;
  let total = 0;
  const entries = [];
  const seen = new Set();
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP directory entry.');
    const flags = bytes.readUInt16LE(cursor + 8);
    const method = bytes.readUInt16LE(cursor + 10);
    const expectedCrc = bytes.readUInt32LE(cursor + 16);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const size = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const mode = bytes.readUInt32LE(cursor + 38) >>> 16;
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const nameEnd = cursor + 46 + nameLength;
    if (nameEnd > end || nameEnd + extraLength + commentLength > end) throw new Error('Truncated ZIP directory.');
    const name = bytes.subarray(cursor + 46, nameEnd).toString('utf8');
    cursor = nameEnd + extraLength + commentLength;
    const directory = name.endsWith('/');
    const relative = safeEntryName(name, directory);
    if (relative === null) continue;
    const key = relative.toLowerCase();
    if (seen.has(key)) throw new Error(`Duplicate ZIP path: ${relative}`);
    seen.add(key);
    const fileType = mode & 0o170000;
    if (fileType === 0o120000 || (fileType && fileType !== (directory ? 0o040000 : 0o100000))) throw new Error(`Unsafe ZIP file type: ${relative}`);
    if (flags & 1 || ![0, 8].includes(method) || size > maxFileBytes || compressedSize > maxZipBytes) throw new Error(`Unsupported ZIP entry: ${relative}`);
    total += size;
    if (total > maxZipBytes) throw new Error('Expanded ZIP exceeds the size limit.');
    if (directory) { entries.push({ relative, directory: true }); continue; }
    if (localOffset + 30 > centralStart || bytes.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`Missing ZIP file header: ${relative}`);
    const localFlags = bytes.readUInt16LE(localOffset + 6);
    const localMethod = bytes.readUInt16LE(localOffset + 8);
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const localName = bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString('utf8');
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    if (localName !== name || localMethod !== method || localFlags !== flags || dataStart + compressedSize > centralStart) throw new Error(`Invalid ZIP file header: ${relative}`);
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    const content = method === 0 ? compressed : inflateRawSync(compressed, { maxOutputLength: maxFileBytes });
    if (content.length !== size || crc32(content) !== expectedCrc) throw new Error(`Corrupt ZIP file: ${relative}`);
    entries.push({ relative, directory: false, content });
  }
  if (cursor !== centralStart + centralSize) throw new Error('ZIP directory size mismatch.');
  for (const required of requiredFiles) if (!entries.some(entry => !entry.directory && entry.relative === required)) throw new Error(`ZIP is missing ${required}.`);
  return entries;
}

async function extract(entries, stage) {
  await mkdir(stage);
  for (const entry of entries) {
    const destination = path.join(stage, ...entry.relative.split('/'));
    if (!inside(stage, destination)) throw new Error(`Unsafe extraction path: ${entry.relative}`);
    if (entry.directory) await mkdir(destination, { recursive: true });
    else {
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, entry.content, { flag: 'wx', mode: 0o644 });
    }
  }
}

async function runCli(cli, command, config, token) {
  try { await execFileAsync(process.execPath, [cli, command, '--config', config], { timeout: 15000, env: { ...process.env, TINKA_OPERATION_TOKEN: token, TINKA_SKIP_UPDATE: '1' } }); }
  catch (error) { throw Object.assign(new Error(`Managed ${command} failed: ${error.stderr?.trim() || error.message}`), { managed: command }); }
}

async function preflightStage(stage, entries) {
  const args = entries.some(entry => !entry.directory && entry.relative === 'lib/tools.mjs')
    ? [path.join(stage, 'cli.mjs'), 'tools', 'list', '--summary']
    : [path.join(stage, 'cli.mjs'), '--help'];
  try {
    const { stdout } = await execFileAsync(process.execPath, args, { timeout: 8000, env: { ...process.env, TINKA_SKIP_UPDATE: '1' } });
    if (args[1] === 'tools') {
      const parsed = JSON.parse(stdout);
      if (!Array.isArray(parsed?.tools)) throw new Error('Invalid CLI tool catalog.');
    }
  } catch (error) {
    if (args[1] !== 'tools') return;
    throw new Error(`Staged app pre-flight check failed: ${error.stderr?.trim() || error.message}`);
  }
}

async function computeWorkspaceId(external) {
  const defaultRoot = await canonicalFuturePath(path.join(external.boardsRoot, '.tinka'));
  return createHash('sha256').update(`${external.configPath}\0${external.boardsRoot}${external.workspaceRoot === defaultRoot ? '' : `\0${external.workspaceRoot}`}`).digest('hex').slice(0, 24);
}

async function notifyRunningServer(external, runtime, { from, to }) {
  if (!Number.isInteger(runtime?.port) || runtime.port < 1 || runtime.port > 65535) return;
  try {
    const workspaceId = await computeWorkspaceId(external);
    const origin = `http://127.0.0.1:${runtime.port}`;
    await fetch(`${origin}/api/update/updating`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin, 'x-tinka-workspace': workspaceId },
      body: JSON.stringify({ from: from || runtime.version || '', to, display: displayVersion(to) }),
      signal: AbortSignal.timeout(500)
    });
    await new Promise(resolve => setTimeout(resolve, 35));
  } catch { /* Older servers without /api/update/updating ignore this safely. */ }
}

async function portableRootFor(installDir, external) {
  if (!external || path.basename(installDir) !== 'app') return null;
  const tooling = path.dirname(installDir);
  if (external.configPath !== path.join(tooling, 'local/config.json')) return null;
  const manifest = await readFile(path.join(tooling, 'project.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || (manifest.schemaVersion !== undefined && manifest.schemaVersion !== 1) || typeof manifest.boards !== 'string' || !manifest.boards.trim() || path.isAbsolute(manifest.boards) || manifest.boards.includes('\0') || manifest.boards.includes('\\') || /^[A-Za-z]:/.test(manifest.boards) || manifest.boards.split('/').includes('..')) return null;
  const root = path.dirname(tooling);
  const boards = await realpath(path.resolve(root, manifest.boards)).catch(() => null);
  return boards === external.boardsRoot && inside(root, boards) && !inside(tooling, boards) && !inside(boards, tooling) ? root : null;
}

async function resolveProjectBoardsPath(root, directory, boards) {
  if (typeof boards !== 'string' || !boards.trim() || boards.includes('\0') || boards.includes('\\') || /^[A-Za-z]:/.test(boards) || path.isAbsolute(boards) || boards.split('/').includes('..')) {
    throw new Error('Project boards must use a relative path inside the project, outside fribblr/.');
  }
  const boardsLexical = path.resolve(root, boards);
  if (boardsLexical === root || !inside(root, boardsLexical) || inside(directory, boardsLexical) || inside(boardsLexical, directory)) {
    throw new Error('Project boards must use a relative path inside the project, outside fribblr/.');
  }
  let cursor = root;
  for (const segment of path.relative(root, boardsLexical).split(path.sep)) {
    const next = path.join(cursor, segment);
    const info = await exists(next);
    if (!info) { cursor = next; continue; }
    if (info.isSymbolicLink()) {
      const target = await realpath(next).catch(() => null);
      if (!target || target === root || !inside(root, target) || inside(directory, target) || inside(target, directory)) {
        throw new Error('Project boards leave this checkout.');
      }
      cursor = target;
    } else if (!info.isDirectory()) {
      throw new Error('Project boards path must be a directory.');
    } else {
      const actual = await realpath(next);
      if (actual === root || !inside(root, actual) || inside(directory, actual) || inside(actual, directory)) {
        throw new Error('Project boards leave this checkout.');
      }
      cursor = actual;
    }
  }
  return cursor;
}

async function validateExternal(configInput, installCanonical) {
  if (!configInput) return null;
  if (!path.isAbsolute(configInput)) throw new Error('--config must be absolute.');
  const configPath = await realpath(configInput);
  const settings = JSON.parse(await readFile(configPath, 'utf8'));
  if (settings.schemaVersion !== 1 || typeof settings.boardsRoot !== 'string' || !path.isAbsolute(settings.boardsRoot)) throw new Error('Invalid external config.');
  const boardsRoot = await realpath(settings.boardsRoot);
  if (inside(installCanonical, configPath) || inside(installCanonical, boardsRoot) || inside(boardsRoot, installCanonical)) throw new Error('Config and boards must remain outside the app directory.');
  if (settings.workspaceRoot !== undefined && (typeof settings.workspaceRoot !== 'string' || !path.isAbsolute(settings.workspaceRoot))) throw new Error('workspaceRoot must be absolute.');
  const workspaceRoot = await canonicalFuturePath(settings.workspaceRoot || path.join(boardsRoot, '.tinka'));
  if (inside(installCanonical, workspaceRoot) || inside(workspaceRoot, installCanonical)) throw new Error('Workspace metadata must remain outside the app directory.');
  return { configPath, boardsRoot, workspaceRoot };
}

async function canonicalFuturePath(input) {
  const absolute = path.resolve(input);
  try { return await realpath(absolute); } catch (error) { if (error.code !== 'ENOENT') throw error; const parent = path.dirname(absolute); if (parent === absolute) throw error; return path.join(await canonicalFuturePath(parent), path.basename(absolute)); }
}

export async function installArchive(options) {
  if (!path.isAbsolute(options.installDir)) throw new Error('--install-dir must be absolute.');
  return withAppLock(options.installDir, token => installArchiveLocked({ ...options, lockToken: token }), { token: options.lockToken });
}
async function installArchiveLocked({ zipBytes, checksumText, zipName, installDir, configPath, lockToken, compatibility, fromVersion, allowMajor = false, requirePristine = false, source = null }) {
  if (!path.isAbsolute(installDir)) throw new Error('--install-dir must be absolute.');
  verifyChecksum(zipBytes, checksumText, zipName);
  const entries = readSafeZip(zipBytes);
  const parent = path.dirname(path.resolve(installDir));
  await mkdir(parent, { recursive: true });
  const canonicalParent = await realpath(parent);
  const canonicalInstall = path.join(canonicalParent, path.basename(installDir));
  // Use the real parent for CLI invocation too. Node resolves module URLs
  // through a parent symlink, while argv retains the spelling the user gave.
  installDir = canonicalInstall;
  const external = await validateExternal(configPath, canonicalInstall);
  const current = await exists(installDir);
  if (current?.isSymbolicLink() || (current && !current.isDirectory())) throw new Error('Install destination must be a real directory or absent.');
  let installed = null;
  if (current) {
    if (!external) throw new Error('Pass --config for an upgrade so the managed service can be checked and restarted.');
    try { installed = JSON.parse(await readFile(path.join(installDir, 'package.json'), 'utf8')); }
    catch { throw new Error('Destination is not a recognized fribblr installation.'); }
    if (installed.name !== PACKAGE) throw new Error('Destination is not a recognized fribblr installation.');
  }
  if (requirePristine && (!current || !await installationPristine(installDir))) throw new Error('Installed app is modified or lacks a file baseline; review before replacing it.');
  const configBefore = external ? await readFile(external.configPath, 'utf8') : null;
  const identity = randomUUID();
  const stage = path.join(canonicalParent, `.${path.basename(installDir)}.stage-${identity}`);
  const backup = current ? path.join(canonicalParent, `.${path.basename(installDir)}.backup-${new Date().toISOString().replaceAll(':', '-')}-${identity.slice(0, 8)}`) : null;
  let wasRunning = false;
  let movedOld = false;
  let movedNew = false;
  let newRunning = false;
  let unstarted = false;
  let service;
  const kept = () => `fribblr was not updated; fribblr ${displayVersion(installed.version)} is still in place.`;
  try {
    await extract(entries, stage);
    const manifest = JSON.parse(await readFile(path.join(stage, 'package.json'), 'utf8'));
    if (manifest.name !== PACKAGE || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version)) throw new Error('ZIP contains an invalid app package.');
    if (compatibility) {
      const embedded = JSON.parse(await readFile(path.join(stage, 'lib/update-compatibility.json'), 'utf8'));
      if (JSON.stringify(embedded) !== JSON.stringify(compatibility)) throw new Error('Package compatibility does not match the checked release metadata.');
      let workspaceSchema = 1;
      if (external && await exists(path.join(external.workspaceRoot, 'workspace.json'))) workspaceSchema = JSON.parse(await readFile(path.join(external.workspaceRoot, 'workspace.json'), 'utf8')).schemaVersion;
      const reason = compatibilityError(embedded, { fromVersion, toVersion: manifest.version, workspaceSchema, allowMajor });
      if (reason) throw new Error(reason);
      if (manifest.engines?.node !== embedded.runtime.node) throw new Error('Package runtime does not match compatibility metadata.');
    }
    const files = Object.fromEntries(entries.filter(entry => !entry.directory).map(entry => [entry.relative, createHash('sha256').update(entry.content).digest('hex')]));
    await writeFile(path.join(stage, 'INSTALLATION.json'), `${JSON.stringify({ version: manifest.version, archive: zipName, sha256: createHash('sha256').update(zipBytes).digest('hex'), installedAt: new Date().toISOString(), ...(source ? { source } : {}), files }, null, 2)}\n`, { flag: 'wx' });
    // Verify the staged app boots cleanly before touching any live server.
    await preflightStage(stage, entries);
    // Without a local server the new app cannot be checked. A first install stands,
    // unstarted, since it replaces nothing; an update leaves the working app alone.
    unstarted = !!external && await localServerRefused();
    if (unstarted && current) throw Object.assign(new Error(`${kept()} This sandbox does not allow the local server that checks an update. ${outside(thisCommand(), 'May I update fribblr?')}`), { outside: true });
    if (external) {
      const pidFile = `${external.configPath}.pid.json`;
      if (await exists(pidFile)) {
        const runtimeRecord = await readFile(pidFile, 'utf8').then(JSON.parse).catch(() => null);
        if (runtimeRecord && Number.isSafeInteger(runtimeRecord.pid) && runtimeRecord.pid >= 1 && !processAlive(runtimeRecord.pid)) {
          await rm(pidFile, { force: true });
        } else {
          if (!current) throw new Error('A managed process exists, but this install directory has no old app to stop.');
          await notifyRunningServer(external, runtimeRecord, { from: installed?.version, to: manifest.version });
          await runCli(path.join(installDir, 'cli.mjs'), 'stop', external.configPath, lockToken);
          wasRunning = true;
        }
      }
    }
    if (current) { await rename(installDir, backup); movedOld = true; }
    await rename(stage, installDir); movedNew = true;
    if (external) {
      if (!unstarted) {
        await runCli(path.join(installDir, 'cli.mjs'), 'start', external.configPath, lockToken);
        newRunning = true;
        service = await verifyInstalledHealth(installDir, external.configPath, manifest.version);
      }
      if (!wasRunning && !unstarted) { await runCli(path.join(installDir, 'cli.mjs'), 'stop', external.configPath, lockToken); newRunning = false; await atomicText(external.configPath, configBefore); }
      const projectRoot = await portableRootFor(installDir, external);
      if (projectRoot) {
        try {
          const mod = await import(pathToFileURL(path.join(installDir, 'lib/project.mjs')).href);
          await mod.refreshProjectArtifacts?.(projectRoot);
        } catch { /* Refresh warnings never fail a healthy app installation. */ }
      }
    }
    return { version: manifest.version, installDir, backup, restarted: wasRunning, configPath: external?.configPath || null, ...(wasRunning ? { service } : {}), ...(unstarted ? { unstarted } : {}) };
  } catch (error) {
    const failures = [error.message];
    if (movedNew) {
      if (external && (newRunning || await exists(`${external.configPath}.pid.json`))) {
        try { await runCli(path.join(installDir, 'cli.mjs'), 'stop', external.configPath, lockToken); }
        catch (stopError) { throw new Error(`${failures[0]} New app may still be running; backup preserved at ${backup}. ${stopError.message}`); }
      }
      await rm(installDir, { recursive: true, force: true });
    }
    if (external && movedNew) { try { await atomicText(external.configPath, configBefore); } catch (configError) { failures.push(`Config restore failed: ${configError.message}`); } }
    if (movedOld) {
      try { await rename(backup, installDir); }
      catch (restoreError) { failures.push(`Backup restore failed: ${restoreError.message}`); }
    }
    if (wasRunning && movedOld && await exists(installDir)) {
      try { await runCli(path.join(installDir, 'cli.mjs'), 'start', external.configPath, lockToken); }
      catch (restartError) { failures.push(`Old app restart failed: ${restartError.message}`); }
    }
    // The app's own advice names an app that is no longer there; say what is, instead.
    if (error.managed && failures.length === 1 && await sandboxed()) {
      const [reason, advice] = error.message.split(OUTSIDE);
      const again = error.managed === 'stop' || advice;
      throw Object.assign(new Error(`${installed ? kept() : 'fribblr was not installed.'} ${reason.trim()}${again ? ` ${outside(thisCommand(), installed ? 'May I update fribblr?' : 'May I install fribblr?')}` : ''}`), { outside: !!again });
    }
    throw Object.assign(new Error(failures.join(' ')), { outside: !!error.outside });
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

export async function atomicText(file, text) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try { await writeFile(temporary, text, { flag: 'wx' }); await rename(temporary, file); }
  finally { await rm(temporary, { force: true }); }
}
export async function verifyInstalledHealth(app, configPath, version) {
  const runtime = JSON.parse(await readFile(`${configPath}.pid.json`, 'utf8'));
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  if (runtime.configPath !== configPath || runtime.appPath !== app || !Number.isInteger(runtime.port) || runtime.port < 1 || runtime.port > 65535 || runtime.url !== `http://127.0.0.1:${runtime.port}/`) throw new Error('Health runtime identity mismatch.');
  const health = await fetch(`http://127.0.0.1:${runtime.port}/api/health`, { signal: AbortSignal.timeout(1500) }).then(response => { if (!response.ok) throw new Error('Health request failed.'); return response.json(); });
  const boardsRoot = await realpath(config.boardsRoot);
  const workspaceRoot = await canonicalFuturePath(config.workspaceRoot || path.join(boardsRoot, '.tinka'));
  const defaultRoot = await canonicalFuturePath(path.join(boardsRoot, '.tinka'));
  const workspaceId = createHash('sha256').update(`${configPath}\0${boardsRoot}${workspaceRoot === defaultRoot ? '' : `\0${workspaceRoot}`}`).digest('hex').slice(0, 24);
  // A server started before the package was renamed reports board-room.
  if (![PACKAGE, 'board-room'].includes(health.app) || health.version !== version || health.configPath !== configPath || health.boardsRoot !== boardsRoot || health.workspaceId !== workspaceId || health.port !== runtime.port || health.url !== runtime.url || config.port !== runtime.port || health.projectLabel !== (config.projectLabel?.trim() || path.basename(path.dirname(configPath)))) throw new Error('Installed app health identity/version mismatch.');
  return runtime;
}
export async function fetchLimited(url, headers, limit, timeoutMs = 4000) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`Download failed (${response.status}) for ${new URL(url).hostname}.`);
  if (Number(response.headers.get('content-length')) > limit) throw new Error('Download exceeds the size limit.');
  let size = 0; const chunks = [];
  for await (const chunk of response.body) { size += chunk.length; if (size > limit) throw new Error('Download exceeds the size limit.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}

// fribblr may have no release at all: say so, and how to install without one.
const noRelease = (repo, version) => new Error(`${repo} has no ${version ? `release v${version}` : 'published release'}. Install from a checkout instead: ${CLONE}, then node /absolute/fribblr/scripts/install.mjs --project /absolute/project`);
async function published(repo, version, request) {
  try { return await request(); }
  catch (error) { throw /\(404\)/.test(error.message) ? noRelease(repo, version) : error; }
}
async function redirectLatestVersion(repo) {
  const prefix = `/${repo}/releases/tag/v`, deadline = Date.now() + 4000;
  let url = `https://github.com/${repo}/releases/latest`;
  for (let redirects = 0; redirects < 4; redirects += 1) {
    const response = await fetch(url, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
    await response.body?.cancel();
    if (response.status === 404) throw noRelease(repo);
    if (![301, 302, 303, 307, 308].includes(response.status)) throw new Error('GitHub latest-release redirect is unavailable.');
    const location = response.headers.get('location');
    if (!location) throw new Error('GitHub latest-release redirect has no destination.');
    const target = new URL(location, url);
    if (target.protocol !== 'https:' || target.hostname !== 'github.com' || target.port || target.username || target.password || target.search || target.hash) throw new Error('Unexpected latest-release redirect.');
    if (target.pathname.toLowerCase().startsWith(prefix.toLowerCase())) {
      const version = target.pathname.slice(prefix.length);
      if (!isStableVersion(version)) throw new Error('Latest release is not a stable supported version.');
      return version;
    }
    if (target.pathname.toLowerCase() === `/${repo}/releases`.toLowerCase()) throw noRelease(repo);
    if (target.pathname.toLowerCase() !== `/${repo}/releases/latest`.toLowerCase()) throw new Error('Unexpected latest-release redirect.');
    url = target.href;
  }
  throw new Error('Too many latest-release redirects.');
}

function localReleaseFeed(env = process.env) {
  const name = env.FRIBBLR_UPDATE_FEED ? 'FRIBBLR_UPDATE_FEED' : env.TINKA_UPDATE_FEED ? 'TINKA_UPDATE_FEED' : null;
  if (!name) return null;
  if (!path.isAbsolute(env[name])) throw new Error(`${name} must be an absolute folder.`);
  return env[name];
}

async function discoverFeedVersion(folder) {
  const names = await readdir(folder);
  const versions = names.map(name => /^fribblr-v(\d+\.\d+\.\d+)\.(?:compatibility\.json|zip)$/.exec(name)?.[1]).filter(isStableVersion).sort(compareVersions);
  const best = versions.at(-1);
  if (!best) throw new Error('The release feed has no fribblr release.');
  return best;
}

async function feedRelease(folder, requestedVersion) {
  const version = requestedVersion || await discoverFeedVersion(folder);
  const zipName = `${PACKAGE}-v${version}.zip`;
  const zipPath = path.join(folder, zipName);
  const checksumPath = path.join(folder, `${zipName}.sha256`);
  const [zipBytes, checksumText] = await Promise.all([readFile(zipPath), readFile(checksumPath, 'utf8')]);
  return { zipBytes, checksumText, zipName, version };
}

export async function discoverLatestVersion(repo = DEFAULT_REPO) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split('/').some(part => part === '.' || part === '..')) throw new Error('--repo must be OWNER/REPO.');
  const feed = localReleaseFeed();
  if (feed) return discoverFeedVersion(feed);
  // (Upstream asks its own site for a version file first; fribblr has none.)
  if (repo.toLowerCase() === DEFAULT_REPO.toLowerCase()) return redirectLatestVersion(repo);
  const token = process.env.GITHUB_TOKEN;
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': USER_AGENT, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const metadata = JSON.parse((await published(repo, null, () => fetchLimited(`https://api.github.com/repos/${repo}/releases/latest`, headers, 1024 * 1024))).toString('utf8'));
  const version = String(metadata.tag_name || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Latest release has no supported version tag.');
  return version;
}

export async function githubRelease(repo, requestedVersion) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split('/').some(part => part === '.' || part === '..')) throw new Error('--repo must be OWNER/REPO.');
  const feed = localReleaseFeed();
  if (feed) return feedRelease(feed, requestedVersion);
  if (repo.toLowerCase() === DEFAULT_REPO.toLowerCase()) {
    const version = requestedVersion || await discoverLatestVersion(repo);
    const zipName = `${PACKAGE}-v${version}.zip`;
    const base = `https://github.com/${repo}/releases/download/v${version}/`;
    const headers = { Accept: 'application/octet-stream', 'User-Agent': USER_AGENT };
    const [zipBytes, checksumBytes] = await published(repo, version, () => Promise.all([
      fetchLimited(`${base}${zipName}`, headers, maxZipBytes, archiveTimeoutMs),
      fetchLimited(`${base}${zipName}.sha256`, headers, 1024, archiveTimeoutMs)
    ]));
    return { zipBytes, checksumText: checksumBytes.toString('utf8'), zipName, version };
  }
  const token = process.env.GITHUB_TOKEN;
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': USER_AGENT };
  if (token) headers.Authorization = `Bearer ${token}`;
  const endpoint = requestedVersion ? `tags/v${requestedVersion}` : 'latest';
  const listing = await published(repo, requestedVersion, () => fetchLimited(`https://api.github.com/repos/${repo}/releases/${endpoint}`, headers, 1024 * 1024));
  const metadata = JSON.parse(listing.toString('utf8'));
  const version = String(metadata.tag_name || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Latest release has no supported version tag.');
  if (requestedVersion && version !== requestedVersion) throw new Error('Release version does not match the requested version.');
  const zipName = `${PACKAGE}-v${version}.zip`;
  const zip = metadata.assets?.find(asset => asset.name === zipName);
  const checksum = metadata.assets?.find(asset => asset.name === `${zipName}.sha256`);
  if (!zip || !checksum) throw new Error('Latest release lacks the app ZIP or its SHA-256 sidecar.');
  function assetURL(asset) {
    const url = new URL(asset.url);
    if (url.protocol !== 'https:' || url.hostname !== 'api.github.com' || url.username || url.password || !url.pathname.toLowerCase().startsWith(`/repos/${repo.toLowerCase()}/releases/assets/`) || !/^\d+$/.test(url.pathname.split('/').at(-1))) throw new Error('Unexpected GitHub release asset URL.');
    return url.href;
  }
  const assetHeaders = { ...headers, Accept: 'application/octet-stream' };
  const [zipBytes, checksumBytes] = await Promise.all([
    fetchLimited(assetURL(zip), assetHeaders, maxZipBytes, archiveTimeoutMs),
    fetchLimited(assetURL(checksum), assetHeaders, 1024, archiveTimeoutMs)
  ]);
  return { zipBytes, checksumText: checksumBytes.toString('utf8'), zipName, version };
}

async function offlineProjectBundle(project, requestedVersion = null) {
  const packagesDir = path.join(project, PROJECT_FOLDER, 'packages');
  if (!await exists(packagesDir)) return null;
  if (requestedVersion) {
    const archive = path.join(packagesDir, `${PACKAGE}-v${requestedVersion}.zip`);
    if (!await exists(archive)) return null;
    if (!await exists(`${archive}.sha256`)) throw new Error('Bundled project archive is missing its SHA-256 sidecar.');
    return { zip: archive, checksum: `${archive}.sha256` };
  }
  const names = await readdir(packagesDir).catch(() => []);
  const versions = names.map(name => /^fribblr-v(\d+\.\d+\.\d+)\.zip$/.exec(name)?.[1]).filter(isStableVersion).sort(compareVersions);
  const best = versions.at(-1);
  if (!best) return null;
  const archive = path.join(packagesDir, `${PACKAGE}-v${best}.zip`);
  if (!await exists(`${archive}.sha256`)) throw new Error('Bundled project archive is missing its SHA-256 sidecar.');
  return { zip: archive, checksum: `${archive}.sha256` };
}

const readBundle = async bundle => ({ zipBytes: await readFile(bundle.zip), checksumText: await readFile(bundle.checksum, 'utf8'), zipName: path.basename(bundle.zip) });

async function runProjectInit(installDir, project, options) {
  const arguments_ = [path.join(installDir, 'cli.mjs'), 'project', 'init', '--project', project];
  if (options['--boards']) arguments_.push('--boards', options['--boards']);
  if (options['--label']) arguments_.push('--label', options['--label']);
  if (options['--repo']) arguments_.push('--repo', options['--repo']);
  return (await execFileAsync(process.execPath, arguments_, { timeout: 15000 })).stdout.trim();
}

// The checkout this file belongs to, when it runs from one (scripts/install.mjs
// beside scripts/package.mjs, in a fribblr package). An installed app or a
// standalone fribblr-install.mjs has no package.mjs beside it.
export async function checkoutRoot(file = fileURLToPath(import.meta.url)) {
  if (path.basename(file) !== 'install.mjs' || path.basename(path.dirname(file)) !== 'scripts') return null;
  const root = path.dirname(path.dirname(file));
  if (!await exists(path.join(root, 'scripts/package.mjs'))) return null;
  const manifest = await readFile(path.join(root, 'package.json'), 'utf8').then(JSON.parse).catch(() => null);
  return manifest?.name === PACKAGE ? root : null;
}
async function gitState(root, paths) {
  const git = args => execFileAsync('git', ['-C', root, ...args], { timeout: 5000 }).then(result => result.stdout.trim());
  try {
    const [commit, branch, changes] = await Promise.all([git(['rev-parse', '--short=12', 'HEAD']), git(['rev-parse', '--abbrev-ref', 'HEAD']), git(['status', '--porcelain', '--', ...paths])]);
    return { commit, branch, changed: changes !== '' };
  } catch { return {}; }
}
// The checkout's app files, packed exactly as a release packs them, and where they came from.
export async function checkoutSource(root) {
  const packaging = await import(pathToFileURL(path.join(root, 'scripts/package.mjs')).href);
  const app = await packaging.appArchive({ root });
  return { zipBytes: app.bytes, checksumText: app.checksumText, zipName: app.zipName, source: { kind: 'checkout', path: root, ...await gitState(root, [...packaging.appRoots, ...packaging.publicDocs]) } };
}
export function describeSource(source) {
  if (!source) return '';
  const at = source.commit ? ` (${source.branch && source.branch !== 'HEAD' ? `${source.branch} at ` : ''}${source.commit}${source.changed ? ', with uncommitted changes' : ''})` : '';
  return ` from the checkout ${source.path}${at}`;
}
// A new project keeps its boards in design/boards. When that folder already holds
// something (another app's boards, such as upstream Tinka's), fribblr's boards go
// in design/fribblr-boards instead, so neither app writes the other's boards.
export async function defaultProjectBoards(project) {
  const names = await readdir(path.join(project, 'design/boards')).catch(error => { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return error.code === 'ENOENT' ? [] : ['file']; throw error; });
  return names.some(name => name !== '.DS_Store') ? 'design/fribblr-boards' : 'design/boards';
}

export async function main(args = process.argv.slice(2)) {
  const options = parseArgs(args);
  if (options.help) return usage;
  let installDir = options['--install-dir'];
  let configPath = options['--config'];
  let project, settings, boards, currentApp = null;
  // Run from a checkout, the installer installs that checkout unless a release is named.
  const named = options['--zip'] || options['--version'] || options['--repo'];
  const checkout = named ? null : await checkoutRoot();
  if (options['--project']) {
    if (!path.isAbsolute(options['--project'])) throw new Error('--project must be absolute.');
    project = await realpath(options['--project']);
    const directory = path.join(project, PROJECT_FOLDER);
    if (await exists(directory) && await realpath(directory) !== directory) throw new Error(`The project ${PROJECT_FOLDER} folder must not be a symlink.`);
    const manifest = path.join(directory, 'project.json');
    settings = await exists(manifest) ? JSON.parse(await readFile(manifest, 'utf8')) : null;
    if (settings && (!settings || typeof settings !== 'object' || Array.isArray(settings) || (settings.schemaVersion !== undefined && settings.schemaVersion !== 1) || typeof settings.boards !== 'string' || !settings.boards.trim() || path.isAbsolute(settings.boards) || (settings.projectLabel !== undefined && (typeof settings.projectLabel !== 'string' || !settings.projectLabel.trim())) || (settings.name !== undefined && (typeof settings.name !== 'string' || !settings.name.trim())) || (settings.repo !== undefined && (typeof settings.repo !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(settings.repo) || settings.repo.split('/').some(part => part === '.' || part === '..'))))) throw new Error(`Invalid ${PROJECT_FOLDER}/project.json.`);
    const settingsLabel = settings?.projectLabel?.trim() || settings?.name?.trim();
    const local = path.join(directory, 'local');
    if (await exists(local) && await realpath(local) !== local) throw new Error('The local config folder must not be a symlink.');
    const localConfig = path.join(local, 'config.json');
    const existingConfig = await exists(localConfig) ? JSON.parse(await readFile(localConfig, 'utf8')) : null;
    const configuredBoards = typeof existingConfig?.boardsRoot === 'string' && path.isAbsolute(existingConfig.boardsRoot) ? await canonicalFuturePath(existingConfig.boardsRoot) : null;
    // Without a project.json, a local config left by an interrupted install names the boards.
    boards = options['--boards'] || settings?.boards || (configuredBoards && inside(project, configuredBoards) ? path.relative(project, configuredBoards) : null) || await defaultProjectBoards(project);
    if (settings && ((options['--boards'] && options['--boards'] !== settings.boards) || (options['--label'] && settingsLabel && options['--label'] !== settingsLabel))) throw new Error('Existing project settings differ.');
    const expectedBoards = await resolveProjectBoardsPath(project, directory, boards);
    installDir = path.join(directory, 'app');
    const port = options['--port'] && options['--port'] !== 'auto' ? Number(options['--port']) : null;
    if (existingConfig && configuredBoards !== expectedBoards) throw new Error(`Local config belongs to another location or project. Inspect ${PROJECT_FOLDER}/local before restoring.`);
    if (existingConfig && options['--port'] && (port ? existingConfig.port !== port || existingConfig.portMode !== 'fixed' : existingConfig.portMode !== 'auto')) throw new Error(`This project's fribblr already uses port ${existingConfig.port} (${existingConfig.portMode || 'fixed'}). To change it, stop fribblr and edit "port" and "portMode" in ${localConfig}.`);
    // An app installed from a checkout has no release to restore from, unless a
    // package is committed with the project.
    if (!checkout && !named && settings?.source === 'checkout' && !await exists(path.join(installDir, 'package.json')) && !await offlineProjectBundle(project)) throw new Error(`This project's fribblr was installed from a fribblr checkout, and setup has no release to restore it from. Install it from a checkout: ${CLONE}, then node /absolute/fribblr/scripts/install.mjs --project ${project}`);
    await mkdir(expectedBoards, { recursive: true });
    const canonicalBoards = await realpath(expectedBoards);
    if (canonicalBoards === project || !inside(project, canonicalBoards) || inside(directory, canonicalBoards) || inside(canonicalBoards, directory)) throw new Error('Project boards leave this checkout.');
    if (!existingConfig) {
      await mkdir(local, { recursive: true });
      if (await realpath(local) !== local) throw new Error('The local config folder must not be a symlink.');
      await writeFile(localConfig, `${JSON.stringify({ schemaVersion: 1, port: port || DEFAULT_PORT, portMode: port ? 'fixed' : 'auto', projectLabel: (options['--label'] || settingsLabel || path.basename(project)).trim(), boardsRoot: canonicalBoards, title: 'fribblr' }, null, 2)}\n`, { flag: 'wx' });
    }
    configPath = localConfig;
    const installedPkgPath = path.join(installDir, 'package.json');
    if (await exists(installedPkgPath)) {
      const pkg = await readFile(installedPkgPath, 'utf8').then(JSON.parse).catch(() => null);
      if (pkg?.name === PACKAGE && typeof pkg.version === 'string') currentApp = pkg;
    }
  }
  const requestedVersion = options['--version'] || null;
  const repo = options['--repo'] || settings?.repo || DEFAULT_REPO;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split('/').some(part => part === '.' || part === '..')) throw new Error('--repo must be OWNER/REPO.');
  const receipt = project ? await readFile(path.join(installDir, 'INSTALLATION.json'), 'utf8').then(JSON.parse).catch(() => null) : null;
  let source;
  if (checkout) {
    source = await checkoutSource(checkout);
  } else if (project && !named && (settings?.source === 'checkout' || receipt?.source?.kind === 'checkout')) {
    // No release is behind this app, so setup never asks the network about one.
    if (currentApp) return `fribblr ${displayVersion(currentApp.version)} is already installed${describeSource(receipt?.source)}. It updates from a checkout: node ${path.join(receipt?.source?.path || '/absolute/fribblr-checkout', 'scripts/install.mjs')} --project ${project}\n${await runProjectInit(installDir, project, options)}`;
    source = await readBundle(await offlineProjectBundle(project));
  } else if (options['--zip']) {
    source = {
      zipBytes: await readFile(options['--zip']),
      checksumText: await readFile(options['--checksum'], 'utf8'),
      zipName: path.basename(options['--zip'])
    };
  } else {
    try {
      const targetVersion = requestedVersion || await discoverLatestVersion(repo);
      if (project && !requestedVersion && isStableVersion(currentApp?.version) && isStableVersion(targetVersion) && compareVersions(currentApp.version, targetVersion) >= 0 && await hasReceiptBaseline(installDir)) {
        const prepared = await runProjectInit(installDir, project, options);
        return `fribblr ${displayVersion(currentApp.version)} is already on the latest version.\n${prepared}`;
      }
      source = await githubRelease(repo, targetVersion);
    } catch (onlineError) {
      if (!project || localReleaseFeed()) throw onlineError;
      if (!requestedVersion && currentApp) {
        const prepared = await runProjectInit(installDir, project, options);
        return `fribblr ${displayVersion(currentApp.version)} is already installed.\n${prepared}`;
      }
      const bundle = await offlineProjectBundle(project, requestedVersion);
      if (!bundle) throw onlineError;
      source = await readBundle(bundle);
    }
  }
  // Re-running from an unchanged checkout leaves an unmodified app in place.
  const unchanged = checkout && receipt?.source?.kind === 'checkout' && receipt.sha256 === createHash('sha256').update(source.zipBytes).digest('hex') && await installationPristine(installDir);
  if (requestedVersion || project) {
    verifyChecksum(source.zipBytes, source.checksumText, source.zipName);
    const entries = readSafeZip(source.zipBytes);
    const version = JSON.parse(entries.find(entry => entry.relative === 'package.json').content.toString('utf8')).version;
    if (requestedVersion && version !== requestedVersion) throw new Error('Archive version does not match the requested version.');
    if (project && !entries.some(entry => entry.relative === 'lib/project.mjs')) throw new Error('This release predates portable project setup. Use a current release, or --install-dir and --config for a manual layout.');
  }
  const result = unchanged ? { version: receipt.version, installDir, configPath, unchanged: true } : await installArchive({ ...source, installDir, configPath });
  let prepared = '', started = '';
  if (project) prepared = `\n${await runProjectInit(result.installDir, project, { ...options, '--boards': boards })}`;
  if (project && checkout && !result.unstarted) {
    try { started = `\n${(await execFileAsync(process.execPath, [path.join(result.installDir, 'cli.mjs'), 'start', '--config', configPath], { timeout: 20000 })).stdout.trim()}`; }
    catch (error) { started = `\nfribblr did not start: ${error.stderr?.trim() || error.message}`; }
  }
  const from = describeSource(source.source);
  const moved = result.service?.portChange;
  const head = result.unchanged ? `fribblr ${displayVersion(result.version)} at ${result.installDir} already matches the checkout${from.replace(' from the checkout', '')}; nothing to replace.`
    : `Installed fribblr ${displayVersion(result.version)}${from} at ${result.installDir}.${result.backup ? ` Backup: ${result.backup}.` : ''}${result.restarted ? ` Managed service restarted on ${result.service.url}${moved ? ` (old port ${moved.from} was in use; new port ${moved.to} saved; no other process was changed)` : ''}.` : ''}`;
  return `${head}${prepared}${started}${result.unstarted ? `\nfribblr is installed but not running: this sandbox does not allow a local server. ${outside(appCommand(result.installDir, result.configPath))}` : ''}`;
}

if (process.argv[1] && await realpath(path.resolve(process.argv[1])).catch(() => null) === fileURLToPath(import.meta.url)) {
  try { process.stdout.write(`${await main()}\n`); }
  catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
