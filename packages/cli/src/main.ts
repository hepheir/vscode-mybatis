#!/usr/bin/env node
import {readFileSync,writeFileSync,statSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {analyze,format,applyEdits,pythonEngine,Config,Document} from '../../core/src';
export const config:Config={dialects:['oracle','mysql','postgres','sqlite'],databaseIds:{oracle:'oracle',mysql:'mysql',postgres:'postgres',postgresql:'postgres',sqlite:'sqlite'}};
function files(path:string):string[]{return statSync(path).isDirectory()?readdirSync(path).flatMap(x=>files(join(path,x))):path.endsWith('.xml')?[path]:[];}
export function run(args:string[]):number{const command=args[0]??'lint';const paths=args.slice(1).filter(x=>!x.startsWith('--'));if(!paths.length)throw Error('Usage: mybatis-syntax lint|format PATH [--check|--write]');const docs:Document[]=paths.flatMap(files).map(uri=>({uri,text:readFileSync(uri,'utf8')}));const settingsPath=resolve('mybatis-syntax.json');let settings=config;try{settings=JSON.parse(readFileSync(settingsPath,'utf8')) as Config;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
 if(command==='lint'){const engine=pythonEngine(resolve(__dirname,'../../../runtime',`${process.platform}-${process.arch}`,'engine-dir'));const diagnostics=analyze(docs,settings,engine);for(const d of diagnostics)console.log(`${d.uri}:${d.start}:${d.end} ${d.severity} ${d.code} ${d.message}`);return diagnostics.some(d=>d.severity==='error')?1:0;}
 if(command!=='format')throw Error('Unknown command');let changed=false;for(const doc of docs){const result=format(doc,settings);if(result.diagnostics.some(x=>x.severity==='error'))return 1;if(result.edits.length){changed=true;if(args.includes('--write'))writeFileSync(doc.uri,applyEdits(doc.text,result.edits));}}return args.includes('--check')&&changed?1:0;}
if(require.main===module){try{process.exitCode=run(process.argv.slice(2));}catch(e){console.error(String(e));process.exitCode=2;}}
