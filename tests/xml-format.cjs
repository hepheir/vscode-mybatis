const {test}=require('node:test'),assert=require('node:assert/strict');
const {formatDocument,applyEdits,analyze}=require('../build/core/src');
const config={keywordCase:'preserve',dialects:['oracle'],databaseIds:{oracle:'oracle'}};
for(const body of ['select #{first} from dual where id = #{second}','select * from t<if test="true"> where a=#{a}</if> and b=#{b}','<![CDATA[select #{a} from dual where 1 < 2]]>','select /*+ INDEX(t ix) */ #{a} from t -- keep\nwhere x &lt; #{b}'])test('XML+SQL is idempotent and preserves bindings: '+body,async()=>{
 const doc={uri:'format.xml',text:`<mapper namespace="n"><select  id = "a">${body}</select></mapper>`};
 const first=await formatDocument(doc,config);assert.deepEqual(first.diagnostics,[]);const text=applyEdits(doc.text,first.edits);
 assert.deepEqual(text.match(/[#\$]\{[^}]*\}/g),doc.text.match(/[#\$]\{[^}]*\}/g));
 const next=await formatDocument({...doc,text},config);assert.deepEqual(next.edits,[]);
 const sql=t=>{const out=[];analyze([{...doc,text:t}],config,s=>{out.push(s.replace(/\s+/g,' ').trim());return {ok:true}});return out};
 assert.deepEqual(sql(text),sql(doc.text));
 if(body.includes('<if'))assert(text.includes(body));
 if(body.includes('/*+'))assert(text.includes(body));
});
test('malformed XML preserves original document',async()=>{const r=await formatDocument({uri:'bad',text:'<mapper><select>'},config);assert.equal(r.edits.length,0);assert(r.diagnostics.length)});
test('dynamic foreach boundaries and substitution remain byte-identical',async()=>{const body='select * from t where id in<foreach collection="ids" item="id" open="(" close=")" separator=",">#{id}</foreach>and status=${status}<!-- keep -->';const doc={uri:'dynamic',text:`<mapper namespace="n"><select id="x">${body}</select></mapper>`};const r=await formatDocument(doc,config);assert(applyEdits(doc.text,r.edits).includes(body));});
