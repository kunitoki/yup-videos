// Copyright (c) 2026 - kunitoki@gmail.com
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

mkdirSync('work', {recursive:true});
const sandbox = mkdtempSync(resolve('work/scaffold-'));
function yup(cwd, ...args) {
    const command = `yup ${args.join(' ')}`;
    console.log(command);
    const output = execFileSync('yup', args, {cwd, encoding:'utf8', timeout:240000});
    console.log(output);
    return {command,output};
}
const version = yup(sandbox,'version');
const create = yup(sandbox,'new','gain','--template','plugin','--no-git');
const template = readFileSync(`${sandbox}/gain/CMakeLists.txt`,'utf8');
if (!/PLUGIN_IS_SYNTH\s+ON/.test(template)) throw Error('Plugin template changed. Review the lesson before recording.');
const sync = yup('episodes/01/example','sync');
const lock = JSON.parse(readFileSync('episodes/01/example/yup.lock','utf8'));
if (lock.project.name !== 'gain' || lock.plugin.name !== 'StereoGain') throw Error('Wrong tutorial manifest');
writeFileSync('work/bootstrap.json',JSON.stringify({version,create,sync,commit:lock.yup.commit},null,2));
