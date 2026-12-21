// Optional Windows helper. Run outside the browser with Node 20+.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const repo = 'morezaGeek/persian-ai-rtl';
const root = __dirname;
const target = path.join(root, 'ai-rtl');
const versionPattern = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
function validate(manifest) {
  if (manifest.name !== 'AI RTL' || manifest.browser_specific_settings ||
      !versionPattern.test(manifest.version)) throw Error('Expected AI RTL for Chrome.');
  return manifest.version;
}
function readVersion(dir) {
  return validate(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')));
}
async function request(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error('GitHub returned ' + response.status);
  return response;
}
async function update() {
  if (fs.lstatSync(target).isSymbolicLink()) throw Error('Linked directory not supported.');
  const current = readVersion(target);
  const release = await (await request('https://api.github.com/repos/' + repo + '/releases/latest')).json();
  const version = release.tag_name?.slice(1);
  if (release.draft || release.prerelease || release.tag_name !== 'v' + version ||
      !versionPattern.test(version)) throw Error('Invalid release.');
  if (version.localeCompare(current, 'en', {numeric:true}) <= 0) {
    console.log('Up to date:', current);
    return;
  }
  if (fs.existsSync(path.join(root, '.git'))) {
    const git = (...args) => execFileSync('git', args, {cwd:root, encoding:'utf8'}).trim();
    if (git('remote','get-url','origin') !== 'https://github.com/' + repo + '.git' ||
        git('branch','--show-current') !== 'main' || git('status','--porcelain')) {
      throw Error('Expected a clean main branch of ' + repo);
    }
    git('fetch','origin','refs/tags/v' + version);
    const commit = git('rev-parse','FETCH_HEAD^{commit}');
    if (validate(JSON.parse(git('show',commit + ':ai-rtl/manifest.json'))) !== version)
      throw Error('Unexpected tag.');
    git('merge','--ff-only',commit);
  } else {
    const name = 'ai-rtl-' + version + '.zip';
    const asset = release.assets.find(item => item.name === name);
    if (!asset?.digest) throw Error('Missing release checksum.');
    const res = await request('https://github.com/' + repo + '/releases/download/v' + version + '/' + name);
    const bytes = Buffer.from(await res.arrayBuffer());
    if ('sha256:' + createHash('sha256').update(bytes).digest('hex') !== asset.digest)
      throw Error('Checksum mismatch.');
    const stage = fs.mkdtempSync(path.join(root, '.rtl-update-'));
    const zip = path.join(stage, name);
    fs.writeFileSync(zip, bytes);
    execFileSync('tar.exe', ['-xf', zip, '-C', stage, 'ai-rtl/*']);
    const next = path.join(stage, 'ai-rtl');
    if (readVersion(next) !== version) throw Error('Unexpected manifest.');
    for (const file of ['content.js','hosts.js','popup.js','popup.html','fonts/Vazirmatn-Variable.woff2'])
      if (!fs.lstatSync(path.join(next,file)).isFile()) throw Error('Missing ' + file);
    const backup = path.join(stage, 'previous');
    fs.renameSync(target,backup);
    try { fs.renameSync(next,target); }
    catch (error) { fs.renameSync(backup,target); throw error; }
    console.log('Backup:', backup);
  }
  if (readVersion(target) !== version) throw Error('Could not apply this version.');
  console.log('Installed', version, '- click Reload in the AI RTL popup, then refresh the chat.');
}
update().catch(error => { console.error(error.message); process.exitCode = 1; });
