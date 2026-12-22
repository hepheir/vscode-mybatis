const {test}=require('node:test');
const assert=require('node:assert/strict');
const {bump,version,ensureRelease}=require('./run.cjs');
test('Conventional Commits and versions',()=>{
 for(const [m,n] of [['feat: x',2],['fix: x',1],['perf(db): x',1],['docs: x',0],['feat!: x',3],['refactor: x\n\nBREAKING CHANGE: x',3]]) assert.equal(bump([m]),n);
 assert.equal(version(undefined,3),'1.0.0');
 assert.equal(version('v1.2.3',1),'1.2.4');
 assert.equal(version('v1.2.3',2),'1.3.0');
 assert.equal(version('v1.2.3',3),'2.0.0');
});
test('retry repairs missing release and duplicate is no-op',async()=>{
 let exists=false, posts=0;
 const api=async(method)=>{if(method==='GET') return {status:exists?200:404};posts++;exists=true;return {status:201};};
 await ensureRelease('v1.0.0','abc','notes',api);
 await ensureRelease('v1.0.0','abc','notes',api);
 assert.equal(posts,1);
});
test('lookup errors cannot create releases',async()=>{
 await assert.rejects(ensureRelease('v1.0.0','abc','notes',async()=>({status:403})),/403/);
});
test('asset retry distinguishes completed and interrupted upload',()=>{
 const {hasUploadedAsset}=require('./run.cjs');
 assert.equal(hasUploadedAsset([{name:'a.vsix',state:'uploaded'}],'a.vsix'),true);
 assert.equal(hasUploadedAsset([{name:'a.vsix',state:'starter'}],'a.vsix'),false);
 assert.equal(hasUploadedAsset([],'a.vsix'),false);
});
