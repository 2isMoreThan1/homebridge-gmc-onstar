'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const plugin = 'homebridge-gmc-onstar';
const platform = 'GMCOnStar';
const childName = 'Sierra smoke test';
const storageMac = () => ['02', ...randomBytes(5).toString('hex').match(/../g)].join(':').toUpperCase();

function boot(modules, storage) {
  return new Promise((resolve, reject) => {
    const args = [path.join(modules, '.bin', 'homebridge'),
      '--strict-plugin-resolution', '-P', modules, '-U', storage, '-Q', '-T'];
    const bridge = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let ready = false;
    bridge.stdout.on('data', data => {
      output += data;
      if (!ready && output.includes(`(${childName}) is running on port`)) {
        ready = true;
        bridge.kill('SIGTERM');
      }
    });
    bridge.stderr.on('data', data => { output += data; });
    const timeout = setTimeout(() => bridge.kill('SIGTERM'), 20_000);
    const forceStop = setTimeout(() => bridge.kill('SIGKILL'), 30_000);
    bridge.once('error', reject);
    bridge.once('close', code => {
      clearTimeout(timeout);
      clearTimeout(forceStop);
      // Homebridge 1 returns 128 + SIGTERM after its shutdown handler.
      if (ready && (code === 0 || code === 128 + os.constants.signals.SIGTERM)) resolve();
      else reject(new Error(`Homebridge child bridge did not start and stop cleanly.\n${output}`));
    });
  });
}

async function main() {
  const modules = path.resolve(process.argv[2] || 'node_modules');
  const { version } = require(path.join(modules, 'homebridge', 'package.json'));
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'gmc-homebridge-check-'));
  try {
    const childMac = storageMac();
    const cache = path.join(storage, 'accessories', `cachedAccessories.${childMac.replaceAll(':', '')}`);
    fs.writeFileSync(path.join(storage, 'config.json'), JSON.stringify({
      bridge: { name: 'GMC integration test', username: storageMac(), pin: '647-31-802', bind: ['127.0.0.1'] },
      plugins: [plugin],
      platforms: [{ platform, name: childName, model: '2025 Sierra',
        credentialsFile: path.join(storage, 'unused-credentials.json'),
        _bridge: { username: childMac, name: childName } }],
    }));

    const readAccessories = () => JSON.parse(fs.readFileSync(cache, 'utf8')).map(entry => {
      assert.equal(entry.plugin, plugin);
      assert.equal(entry.platform, platform);
      return { name: entry.displayName, id: entry.UUID };
    }).sort((a, b) => a.name.localeCompare(b.name));

    await boot(modules, storage);
    const first = readAccessories();
    assert.deepEqual(first.map(entry => entry.name), ['Sierra Lock', 'Sierra Start', 'Sierra Stop', 'Sierra Unlock']);
    assert.equal(new Set(first.map(entry => entry.id)).size, 4);

    await boot(modules, storage);
    assert.deepEqual(readAccessories(), first);
    process.stdout.write(`Homebridge ${version} registered and restored all four Sierra switches.\n`);
  } finally {
    fs.rmSync(storage, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
