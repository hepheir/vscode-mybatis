const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path');
const {createMessageConnection,StreamMessageReader,StreamMessageWriter}=require('vscode-jsonrpc/node');
test('bundled LSP synchronizes, formats, clears close diagnostics and shuts down',async()=>{
 const fs=require('node:fs'),os=require('node:os');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mybatis-lsp-test-'));const engine=path.join(dir,'engine');fs.writeFileSync(engine,`#!/usr/bin/env node
let s='';process.stdin.on('data',x=>s+=x);process.stdin.on('end',()=>{for(const row of s.trim().split('\\n'))console.log(JSON.stringify({ok:true}));});
`,{mode:0o755});
 const child=spawn(process.execPath,['build/server/src/server.js','--stdio'],{stdio:['pipe','pipe','pipe']});let errors='';child.stderr.on('data',x=>errors+=x);
 const c=createMessageConnection(new StreamMessageReader(child.stdout),new StreamMessageWriter(child.stdin));const events=[];let wake;
 c.onNotification('textDocument/publishDiagnostics',p=>{events.push(p);wake?.();});c.onRequest('mybatis/context',()=>({config:{dialects:['oracle'],databaseIds:{}},documents:[]}));c.listen();
 const until=async f=>{const end=Date.now()+10000;while(!f()){if(Date.now()>end)throw Error('LSP timeout '+errors);await new Promise(r=>{const timer=setTimeout(r,25);wake=()=>{clearTimeout(timer);r()}})}};
 try{const init=await c.sendRequest('initialize',{processId:null,rootUri:null,capabilities:{},initializationOptions:{executable:engine}});assert(init.capabilities.documentFormattingProvider);await c.sendNotification('initialized',{});
 const uri='file:///tmp/LspMapper.xml',text='<mapper namespace="n"><select id="a">select 1 from dual</select></mapper>';
 await c.sendNotification('textDocument/didOpen',{textDocument:{uri,languageId:'mybatis',version:1,text}});await until(()=>events.some(x=>x.version===1));assert.equal(events.at(-1).diagnostics.length,0);
 const edits=await c.sendRequest('textDocument/formatting',{textDocument:{uri},options:{tabSize:2,insertSpaces:true}});assert(edits.length);
 await c.sendNotification('textDocument/didChange',{textDocument:{uri,version:2},contentChanges:[{text:'<mapper namespace="n"><select>'}]});await until(()=>events.some(x=>x.version===2));assert(events.at(-1).diagnostics.length);
 await c.sendNotification('textDocument/didClose',{textDocument:{uri}});await until(()=>events.at(-1).diagnostics.length===0);
 await c.sendRequest('shutdown');const exited=new Promise(r=>child.once('exit',r));await c.sendNotification('exit');assert.equal(await exited,0);
 }finally{c.dispose();child.kill();fs.rmSync(dir,{recursive:true,force:true});}
});
