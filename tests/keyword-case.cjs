const {test}=require('node:test'),assert=require('node:assert/strict'),c=require('../build/core/src');
test('SQL keyword casing reuses tokenizer, preserving identifiers, strings and parameters',async()=>{
 const doc={uri:'case',text:'<mapper namespace="n"><select id="a">select MixedId, \'keep Select\', #{myId} from MyTable</select></mapper>'};
 for(const [mode,word] of [[undefined,'SELECT'],['upper','SELECT'],['lower','select'],['preserve','select']]){const config={dialects:['oracle'],databaseIds:{},keywordCase:mode};const r=await c.formatDocument(doc,config);const text=c.applyEdits(doc.text,r.edits);assert(text.includes(word));for(const keep of ['MixedId','MyTable',"'keep Select'",'#{myId}'])assert(text.includes(keep));assert.equal((await c.formatDocument({...doc,text},config)).edits.length,0);}
});
