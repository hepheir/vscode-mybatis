import {format as prettierFormat} from 'prettier/standalone';
import xmlPlugin from '@prettier/plugin-xml';
export {defaultConfig,loadConfig} from './config';
import {parse} from '@xml-tools/parser';
import {CstNode, IToken} from 'chevrotain';
import {execFile,spawnSync} from 'node:child_process';
import {format as sqlFormat} from 'sql-formatter';
export type Dialect='oracle'|'mysql'|'postgres'|'sqlite';
export interface Document {uri:string;text:string}
export interface Diagnostic {uri:string;start:number;end:number;code:string;message:string;severity:'error'|'warning'}
export interface Config {dialects:Dialect[];databaseIds:Record<string,Dialect>;keywordCase?:'upper'|'lower'|'preserve'}
export interface SqlResult {ok:boolean;error?:string;line?:number;col?:number}
export type SqlEngine=(sql:string,dialect:Dialect)=>SqlResult;
export interface Edit {start:number;end:number;text:string}
interface Element {name:string;attrs:Record<string,string>;start:number;end:number;bodyStart:number;bodyEnd:number;children:Element[]}
const tokens=(n:CstNode,k:string):IToken[] => (n.children[k]??[]).filter((x):x is IToken=>'image' in x);
const nodes=(n:CstNode,k:string):CstNode[] => (n.children[k]??[]).filter((x):x is CstNode=>'children' in x);
function element(n:CstNode):Element {
 const attrs:Record<string,string>={};
 for(const a of nodes(n,'attribute')) attrs[tokens(a,'Name')[0].image]=tokens(a,'STRING')[0].image.slice(1,-1);
 const open=tokens(n,'START_CLOSE')[0]; const close=tokens(n,'SLASH_OPEN')[0];
 return {name:tokens(n,'Name')[0].image,attrs,start:n.location!.startOffset,end:n.location!.endOffset!+1,bodyStart:open?open.endOffset!+1:n.location!.endOffset!,bodyEnd:close?.startOffset??n.location!.endOffset!,children:nodes(n,'content').flatMap(c=>nodes(c,'element').map(element))};
}
type Parsed={root?:Element;diagnostics:Diagnostic[]};
const parsedDocuments=new Map<string,{text:string;parsed:Parsed}>();
function read(doc:Document):Parsed {
 const cached=parsedDocuments.get(doc.uri);
 if(cached?.text===doc.text)return cached.parsed;
 const parsed=readUncached(doc);
 parsedDocuments.delete(doc.uri);
 if(doc.text.length<=2*1024*1024)parsedDocuments.set(doc.uri,{text:doc.text,parsed});
 while(parsedDocuments.size>8)parsedDocuments.delete(parsedDocuments.keys().next().value!);
 return parsed;
}
function readUncached(doc:Document):Parsed {
 const p=parse(doc.text); const diagnostics:Diagnostic[]=[];
 for(const e of p.lexErrors) diagnostics.push({uri:doc.uri,start:e.offset,end:e.offset+e.length,code:'xml',message:e.message,severity:'error'});
 for(const e of p.parseErrors) diagnostics.push({uri:doc.uri,start:Number.isFinite(e.token.startOffset)?e.token.startOffset:doc.text.length,end:Number.isFinite(e.token.endOffset)?e.token.endOffset!+1:doc.text.length,code:'xml',message:e.message,severity:'error'});
 if(diagnostics.length) return {diagnostics};
 function validate(n:CstNode):void {if(n.name==='element'){const a=tokens(n,'Name')[0];const b=tokens(n,'END_NAME')[0];if(b&&a.image!==b.image)diagnostics.push({uri:doc.uri,start:b.startOffset,end:b.endOffset!+1,code:'xml',message:'Closing tag does not match',severity:'error'});}for(const group of Object.values(n.children))for(const child of group??[])if('children' in child)validate(child);}
 validate(p.cst);if(diagnostics.length)return {diagnostics};
 const rootNode=nodes(p.cst,'element')[0];
 if(!rootNode)return {diagnostics:[{uri:doc.uri,start:0,end:doc.text.length,code:'xml',message:'Mapper XML root is required',severity:'error'}]};
 return {root:element(rootNode),diagnostics};
}
function all(e:Element):Element[]{return [e,...e.children.flatMap(all)];}
// 투영된 UTF-16 코드 단위마다 원문 위치를 보존합니다.
function projection(text:string,start:number):{sql:string;map:number[]} {
 let sql='';const map:number[]=[];
 const re=/<!\[CDATA\[([\s\S]*?)\]\]>|&(?:lt|gt|amp|quot|apos|#\d+|#x[\da-fA-F]+);|#\{[^}]*\}/g;
 const append=(s:string,p:number,linear:boolean):void=>{sql+=s;for(let i=0;i<s.length;i++)map.push(p+(linear?i:0));};
 let cursor=0;for(const m of text.matchAll(re)){append(text.slice(cursor,m.index),start+cursor,true);const raw=m[0];if(m[1]!==undefined)append(m[1],start+m.index!+9,true);else if(raw.startsWith('#{'))append('?',start+m.index!,false);else {const key=raw.slice(1,-1);const named:Record<string,string>={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"};const value=named[key]??String.fromCodePoint(parseInt(key.startsWith('#x')?key.slice(2):key.slice(1),key.startsWith('#x')?16:10));append(value,start+m.index!,false);}cursor=m.index!+raw.length;}append(text.slice(cursor),start+cursor,true);return {sql,map};
}
export function pythonEngine(executable:string,script?:string):SqlEngine {
 return (sql,dialect)=>{const r=spawnSync(executable,script?[script]:[],{input:JSON.stringify({sql,dialect})+'\n',encoding:'utf8',timeout:10000,maxBuffer:1024*1024});if(r.error||r.status!==0)throw new Error(`SQL engine unavailable: ${r.error?.message??r.stderr}`);return JSON.parse(r.stdout.trim()) as SqlResult;};
}
export async function analyzeAsync(documents:Document[],config:Config,executable:string,signal:AbortSignal):Promise<Diagnostic[]> {
 const requests:{sql:string;dialect:Dialect}[]=[];
 analyze(documents,config,(sql,dialect)=>{requests.push({sql,dialect});return {ok:true};});
 if(signal.aborted)throw new Error('Analysis cancelled');
 if(!requests.length)return analyze(documents,config,()=>({ok:true}));
 const results=await new Promise<SqlResult[]>((resolve,reject)=>{
  const child=execFile(executable,[],{signal,timeout:10000,maxBuffer:16*1024*1024},(error,stdout)=>{
   if(error){reject(error);return;}
   try {const rows=stdout.trim().split('\n').map((line:string)=>JSON.parse(line) as SqlResult);if(rows.length!==requests.length)throw new Error('Invalid SQL engine response count');resolve(rows);}catch(e){reject(e);}
  });
  child.stdin!.on('error',()=>{});
  child.stdin!.end(requests.map(r=>JSON.stringify(r)).join('\n')+'\n');
 });
 if(signal.aborted)throw new Error('Analysis cancelled');
 let cursor=0;return analyze(documents,config,()=>results[cursor++]);
}
export function analyze(documents:Document[],config:Config,engine:SqlEngine):Diagnostic[]{
 const diagnostics:Diagnostic[]=[];const loaded=documents.map(doc=>({doc,...read(doc)}));
 const add=(doc:Document,e:Element,code:string,message:string,severity:'error'|'warning'='error'):void=>{diagnostics.push({uri:doc.uri,start:e.start,end:e.end,code,message,severity});};
 type Definition={doc:Document;ns:string;e:Element;kind:string};
 const index=new Map<string,Definition[]>();
 const key=(kind:string,qualified:string):string=>JSON.stringify([kind,qualified]);
 for(const item of loaded){diagnostics.push(...item.diagnostics);const {doc,root}=item;if(!root)continue;if(root.name!=='mapper'||!root.attrs.namespace){add(doc,root,'mapper','mapper namespace is required');continue;}for(const e of root.children){if(!e.attrs.id)continue;const kind=e.name==='resultMap'?'resultMap':e.name==='sql'?'sql':'statement';const k=key(kind,`${root.attrs.namespace}.${e.attrs.id}`);const entries=index.get(k)??[];if(entries.some(d=>d.e.attrs.databaseId===e.attrs.databaseId))add(doc,e,'duplicate','Duplicate definition');entries.push({doc,ns:root.attrs.namespace,e,kind});index.set(k,entries);}}
 const select=(kind:string,ref:string,ns:string,dialect:Dialect)=>{const qualified=ref.includes('.')?ref:`${ns}.${ref}`;const choices=(index.get(key(kind,qualified))??[]);return choices.find(d=>d.e.attrs.databaseId&&config.databaseIds[d.e.attrs.databaseId]===dialect)??choices.find(d=>!d.e.attrs.databaseId);};
 type Piece={sql:string;locations:{uri:string;offset:number}[]};
 const expand=(doc:Document,e:Element,ns:string,dialect:Dialect,stack:Element[]):Piece|undefined=>{
  if(stack.includes(e)||stack.length>32){add(doc,e,'include-cycle','Cyclic or excessive include expansion');return;}
  let result:Piece={sql:'',locations:[]};
  const text=(a:number,b:number):boolean=>{const raw=doc.text.slice(a,b);if(raw.includes('${')||raw.includes('<!--'))return false;const part=projection(raw,a);result.sql+=part.sql;result.locations.push(...part.map.map(offset=>({uri:doc.uri,offset})));return true;};
  let cursor=e.bodyStart;
  for(const child of e.children){if(!text(cursor,child.start))return;let piece:Piece|undefined;
   if(child.name==='include'){if(child.children.length||!child.attrs.refid||child.attrs.refid.includes('${'))return;const target=select('sql',child.attrs.refid,ns,dialect);if(!target){add(doc,child,'reference',`[${dialect}] Unresolved sql: ${child.attrs.refid}`);return;}piece=expand(target.doc,target.e,target.ns,dialect,[...stack,e]);}
   else if(child.name==='if'&&['true','false'].includes(child.attrs.test)){piece=child.attrs.test==='true'?expand(doc,child,ns,dialect,[...stack,e]):{sql:'',locations:[]};}
   else if(child.name==='choose'){
    let chosen:Element|undefined;let uncertain=false;
    for(const branch of child.children){if(branch.name==='when'){if(branch.attrs.test==='false')continue;if(branch.attrs.test==='true'){chosen=branch;break;}uncertain=true;break;}if(branch.name==='otherwise'){chosen=branch;break;}uncertain=true;break;}
    if(uncertain)return;piece=chosen?expand(doc,chosen,ns,dialect,[...stack,e]):{sql:'',locations:[]};
   }
   else return;
   if(!piece)return;result.sql+=piece.sql;result.locations.push(...piece.locations);cursor=child.end;
  }
  if(!text(cursor,e.bodyEnd))return;return result;
 };
 for(const {doc,root} of loaded){if(!root)continue;const ns=root.attrs.namespace;
  for(const e of root.children){const db=e.attrs.databaseId;const dialects=db?[config.databaseIds[db]]:config.dialects;if(dialects.some(d=>!d)){add(doc,e,'databaseId',`Unknown databaseId: ${db}`);continue;}
   for(const dialect of dialects){for(const refNode of all(e)){for(const ref of (refNode.attrs.resultMap??'').split(',').map(x=>x.trim()).filter(Boolean)){if(!ref.includes('${')&&!select('resultMap',ref,ns,dialect))add(doc,refNode,'reference',`[${dialect}] Unresolved resultMap: ${ref}`);}}
    if(!['select','insert','update','delete'].includes(e.name))continue;
    if(!db&&e.attrs.id&&select('statement',e.attrs.id,ns,dialect)?.e!==e)continue;
    const projected=expand(doc,e,ns,dialect,[]);if(!projected){add(doc,e,'unchecked-sql',`[${dialect}] Runtime-dependent SQL preserved; check skipped`,'warning');continue;}
    const r=engine(projected.sql,dialect);if(!r.ok){let offset=0;if(r.line&&r.col){const lines=projected.sql.split('\n');offset=lines.slice(0,r.line-1).reduce((n,s)=>n+s.length+1,0)+Array.from(lines[r.line-1]??'').slice(0,r.col-1).join('').length;}const loc=projected.locations[offset]??{uri:doc.uri,offset:e.bodyStart};diagnostics.push({uri:loc.uri,start:loc.offset,end:loc.offset+1,code:'sql',message:`[${dialect}] ${r.error??'Invalid SQL'}`,severity:'error'});}
   }
  }
 }return diagnostics;
}
export function format(document:Document,config:Config):{edits:Edit[];diagnostics:Diagnostic[]} {
 const parsed=read(document);const edits:Edit[]=[];if(!parsed.root)return {edits,diagnostics:parsed.diagnostics};
 for(const e of all(parsed.root)){const tag=document.text.slice(e.start).match(/^<(?:[^>"']|"[^"]*"|'[^']*')*>/)?.[0]??'';const finish=e.start+tag.length;if(tag.includes('>')&&!tag.slice(0,-1).includes('<',1)){const parts=tag.match(/"[^"]*"|'[^']*'|[^"']+/g)??[];const normalized=parts.map((p,i)=>p.startsWith('"')||p.startsWith("'")?p:p.replace(/\s+/g,' ').replace(/\s*([=])\s*/g,'$1')).join('').replace(/\s+(\/?>)$/,'$1');if(normalized!==tag)edits.push({start:e.start,end:finish,text:normalized});}}

 // 완전한 SQL인 리프 본문만 포맷하고 동적 태그 경계는 유지합니다.
 for(const e of all(parsed.root)){if(e.children.length||!['select','insert','update','delete','sql','if','when','otherwise'].includes(e.name))continue;
 const owner=parsed.root.children.find(x=>x.start<=e.start&&x.end>=e.end);if(!owner)continue;
 const dialect=owner.attrs.databaseId?config.databaseIds[owner.attrs.databaseId]:config.dialects.length===1?config.dialects[0]:undefined;if(!dialect)continue;
 let start=e.bodyStart,end=e.bodyEnd;let raw=document.text.slice(start,end);const cdata=raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);if(cdata){start+=raw.indexOf('<![CDATA[')+9;end=start+cdata[1].length;raw=cdata[1];}
 if(/[&]|<!|--|\/\*/.test(raw)||!/^\s*(select|insert|update|delete)\b/i.test(raw))continue;
 try {const text='\n'+sqlFormat(raw,{keywordCase:config.keywordCase??'upper',language:dialect==='oracle'?'plsql':dialect==='postgres'?'postgresql':dialect,paramTypes:{custom:[{regex:'[#\\$]\\{[^}]*\\}'}]}})+'\n';if(!cdata&&text.includes('<'))continue;if(text!==raw)edits.push({start,end,text});}catch{}}

 // 부분 SQL은 줄바꿈과 토큰 사이 공백을 유지하고 기존 들여쓰기만 교정합니다.
 const indentFragments=(e:Element,depth:number,dynamic:boolean):void=>{
  const active=dynamic||['where','set','foreach','trim'].includes(e.name);
  if(active){const bounds=[e.bodyStart,...e.children.flatMap(c=>[c.start,c.end]),e.bodyEnd];
   for(let i=0;i+1<bounds.length;i+=2){const start=bounds[i],end=bounds[i+1];const raw=document.text.slice(start,end);
    // 방언별 인용, 주석, CDATA, 치환이 있으면 추측하지 않습니다.
    if(/[\x27"`&]|--|#|\$|<!|\/\*|\[|\]/.test(raw))continue;
    if(edits.some(x=>x.start<end&&x.end>start))continue;
    const text=raw.replace(/(\r?\n)[ \t]+(?=\S)/g,(_,newline:string)=>newline+'  '.repeat(depth+1));
    if(text!==raw)edits.push({start,end,text});
   }
  }
  for(const child of e.children)indentFragments(child,depth+1,active);
 };indentFragments(parsed.root,0,false);

 return {edits,diagnostics:parsed.diagnostics};
}
export function applyEdits(text:string,edits:Edit[]):string {for(const e of [...edits].sort((a,b)=>b.start-a.start))text=text.slice(0,e.start)+e.text+text.slice(e.end);return text;}

// Keep each mapper child body opaque while XML layout is formatted. SQL and
// dynamic-tag boundaries are restored byte-for-byte before conservative SQL edits.
export async function formatDocument(document:Document,config:Config):Promise<{edits:Edit[];diagnostics:Diagnostic[]}> {
 const parsed=read(document);
 if(!parsed.root||parsed.diagnostics.length)return {edits:[],diagnostics:parsed.diagnostics};
 if(parsed.root.name!=='mapper')return {edits:[],diagnostics:[]};
 try {
  let masked=document.text;const bodies:{marker:string;text:string}[]=[];
  for(const e of [...parsed.root.children].reverse()){
   if(e.bodyEnd<=e.bodyStart)continue;
   const marker=`MYBATIS_OPAQUE_BODY_${bodies.length}_END`;
   if(document.text.includes(marker))throw Error('Marker collision');
   bodies.push({marker,text:document.text.slice(e.bodyStart,e.bodyEnd)});
   masked=masked.slice(0,e.bodyStart)+marker+masked.slice(e.bodyEnd);
  }
  let xml=await prettierFormat(masked,{parser:'xml',plugins:[xmlPlugin],xmlWhitespaceSensitivity:'strict',xmlQuoteAttributes:'preserve'});
  for(const {marker,text} of bodies){if(xml.split(marker).length!==2)throw Error('Body marker changed');xml=xml.replace(marker,()=>text);}
  const intermediate={uri:document.uri,text:xml};
  const sql=format(intermediate,config);
  if(sql.diagnostics.some(d=>d.severity==='error'))return {edits:[],diagnostics:sql.diagnostics};
  const text=applyEdits(xml,sql.edits);
  return {edits:text===document.text?[]:[{start:0,end:document.text.length,text}],diagnostics:sql.diagnostics};
 }catch{return {edits:[],diagnostics:[{uri:document.uri,start:0,end:0,code:'format',message:'XML formatting failed; original document preserved',severity:'error'}]};}
}
