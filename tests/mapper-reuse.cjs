const test=require('node:test');
const assert=require('node:assert/strict');
const {analyze}=require('../build/core/src');
const config={dialects:['oracle'],databaseIds:{oracle:'oracle'}};
test('cached URI invalidates on text change and retains duplicate and dialect selection',()=>{
 const run=text=>analyze([{uri:'reuse.xml',text}],config,()=>({ok:true}));
 const good='<mapper namespace="n"><select id="a">select 1 from dual</select><select id="a" databaseId="oracle">select 2 from dual</select></mapper>';
 assert.deepEqual(run(good),[]);
 assert.deepEqual(run(good),[]);
 const bad=good.replace('</mapper>','<select id="a">select 3 from dual</select></mapper>');
 assert.equal(run(bad).filter(x=>x.code==='duplicate').length,1);
 assert.deepEqual(run(good),[]);
});
