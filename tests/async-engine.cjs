const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {analyze,analyzeAsync,defaultConfig}=require('../build/core/src');
test('batch preserves diagnostics and cancellation',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mybatis-engine-'));
 const engine=path.join(dir,'engine');
 fs.writeFileSync(engine,`#!/usr/bin/env node
let text='';process.stdin.on('data',s=>text+=s);process.stdin.on('end',()=>{for(const line of text.trim().split('\\n')){const r=JSON.parse(line);console.log(JSON.stringify(r.sql.includes('invalid')?{ok:false,error:'invalid',line:1,col:1}:{ok:true}));}});
`,{mode:0o755});
 try {
 const docs=[{uri:'test',text:'<mapper namespace="n"><select id="a">invalid</select><select id="b">select id from users</select></mapper>'}],config=defaultConfig();
 const expected=analyze(docs,config,sql=>sql.includes('invalid')?{ok:false,error:'invalid',line:1,col:1}:{ok:true});
 assert.deepEqual(await analyzeAsync(docs,config,engine,new AbortController().signal),expected);
 const controller=new AbortController();controller.abort();await assert.rejects(analyzeAsync(docs,config,engine,controller.signal));
 const active=new AbortController();const pending=analyzeAsync(docs,config,engine,active.signal);active.abort();await assert.rejects(pending);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
