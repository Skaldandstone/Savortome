// Create a disposable Expo Go entry beside the native app. Load the real native list.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const here = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(here, '../../../../apps/mobile');
const dir = resolve(mobile, '.exact-list-comparison');
mkdirSync(dir, {recursive:true});
writeFileSync(resolve(dir, 'index.js'), readFileSync(resolve(here, 'android-entry.js'), 'utf8').replace("'./modules/list/ListScreen'", "'../modules/list/ListScreen'"));
writeFileSync(resolve(dir, 'package.json'), JSON.stringify({name:'savortome-comparison', private:true, main:'./index.js', dependencies:{expo:'~57.0.26',react:'19.2.3','react-native':JSON.parse(readFileSync(resolve(mobile, 'package.json'))).dependencies['react-native']}}));
writeFileSync(resolve(dir, 'app.json'), JSON.stringify({expo:{name:'Savortome comparison',slug:'savortome-comparison',sdkVersion:'57.0.0'}}));
writeFileSync(resolve(dir, '.gitignore'), '*\n');
writeFileSync(resolve(dir, 'fixture.json'), readFileSync(resolve(here, '../../fixture.json')));
writeFileSync(resolve(dir, 'fake-api.js'), readFileSync(resolve(here, 'fake-api.js'), 'utf8').replace('../../fixture.json', './fixture.json'));
const fixture = './fake-api.js';
writeFileSync(resolve(dir, 'metro.config.js'), `
const {getDefaultConfig} = require('expo/metro-config');
const path = require('node:path');
const fs = require('node:fs');
const mobile = path.resolve(__dirname, '..');
const root = path.resolve(mobile, '../..');
const conf = getDefaultConfig(__dirname);
conf.watchFolders = [mobile, path.join(root,'packages/core'), path.join(root,'node_modules')];
conf.maxWorkers = 2;
conf.resolver.nodeModulesPaths = [path.join(mobile,'node_modules'),path.join(root,'node_modules')];
const prior = conf.resolver.resolveRequest;
conf.resolver.resolveRequest = (ctx, name, platform) => {
  if (name === '@/lib/client' || name === '@fixture') return {type:'sourceFile',filePath:path.resolve(__dirname,${JSON.stringify(fixture)})};
  if (name.startsWith('@/')) name = path.resolve(mobile, name.slice(2));
  if (name.startsWith('.') && name.endsWith('.js')) {
    const base = path.resolve(path.dirname(ctx.originModulePath),name);
    if (!fs.existsSync(base) && fs.existsSync(base.slice(0,-3)+'.ts')) name=base.slice(0,-3)+'.ts';
  }
  return (prior || ctx.resolveRequest)(ctx,name,platform);
};
module.exports = conf;
`);
const cli = resolve(mobile,'node_modules/expo/bin/cli');
if (!existsSync(cli)) throw Error('Install the workspace dependencies first.');
const run = spawnSync(process.execPath,['--dns-result-order=ipv4first',cli,'start','--go','--localhost','--port','18087'],{cwd:dir,stdio:'inherit',env:{...process.env,EXPO_NO_TELEMETRY:'1',EXPO_OFFLINE:'1',CI:'1'}});
process.exitCode = run.status ?? 1;
