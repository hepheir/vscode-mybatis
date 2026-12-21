import {parse} from '@xml-tools/parser';
import {CstNode, IToken} from 'chevrotain';
import {spawnSync} from 'node:child_process';
import {format as sqlFormat} from 'sql-formatter';
export type Dialect='oracle'|'mysql'|'postgres'|'sqlite';
export interface Document {uri:string;text:string}
export interface Diagnostic {uri:string;start:number;end:number;code:string;message:string;severity:'error'|'warning'}
export interface Config {dialects:Dialect[];databaseIds:Record<string,Dialect>}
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
function read(doc:Document):{root?:Element;diagnostics:Diagnostic[]} {
 const p=parse(doc.text); const diagnostics:Diagnostic[]=[];
 for(const e of p.lexErrors) diagnostics.push({uri:doc.uri,start:e.offset,end:e.offset+e.length,code:'xml',message:e.message,severity:'error'});
 for(const e of p.parseErrors) diagnostics.push({uri:doc.uri,start:Number.isFinite(e.token.startOffset)?e.token.startOffset:doc.text.length,end:Number.isFinite(e.token.endOffset)?e.token.endOffset!+1:doc.text.length,code:'xml',message:e.message,severity:'error'});
 if(diagnostics.length) return {diagnostics};
 function validate(n:CstNode):void {if(n.name==='element'){const a=tokens(n,'Name')[0];const b=tokens(n,'END_NAME')[0];if(b&&a.image!==b.image)diagnostics.push({uri:doc.uri,start:b.startOffset,end:b.endOffset!+1,code:'xml',message:'Closing tag does not match',severity:'error'});}for(const group of Object.values(n.children))for(const child of group??[])if('children' in child)validate(child);}
 validate(p.cst);if(diagnostics.length)return {diagnostics};
 const root=element(nodes(p.cst,'element')[0]);
 function check(e:Element):void { for(const c of e.children) check(c); }
 check(root); return {root,diagnostics};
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
export function analyze(documents:Document[],config:Config,engine:SqlEngine):Diagnostic[]{
 const diagnostics:Diagnostic[]=[];const loaded=documents.map(doc=>({doc,...read(doc)}));const definitions=new Set<string>();
 const add=(doc:Document,e:Element,code:string,message:string,severity:'error'|'warning'='error'):void=>{diagnostics.push({uri:doc.uri,start:e.start,end:e.end,code,message,severity});};
 for(const {doc,root,diagnostics:xml} of loaded){diagnostics.push(...xml);if(!root)continue;const ns=root.attrs.namespace;if(root.name!=='mapper'||!ns){add(doc,root,'mapper','mapper namespace is required');continue;}for(const e of root.children){if(!e.attrs.id)continue;const kind=e.name==='resultMap'?'resultMap':e.name==='sql'?'sql':'statement';const key=`${kind}|${ns}.${e.attrs.id}|${e.attrs.databaseId??''}`;if(definitions.has(key))add(doc,e,'duplicate','Duplicate definition');definitions.add(key);}}
 for(const {doc,root} of loaded){if(!root)continue;const ns=root.attrs.namespace;for(const e of all(root)){
  for(const [attr,kind] of [['refid','sql'],['resultMap','resultMap']] as const){for(const ref of (e.attrs[attr]??'').split(',').map(x=>x.trim()).filter(Boolean)){if(ref.includes('${')){add(doc,e,'unchecked-reference','Dynamic reference cannot be resolved','warning');continue;}const qualified=ref.includes('.')?ref:`${ns}.${ref}`;if(![...definitions].some(k=>k.startsWith(`${kind}|${qualified}|`)))add(doc,e,'reference',`Unresolved ${kind}: ${ref}`);}}
  if(!['select','insert','update','delete'].includes(e.name))continue;
  const raw=doc.text.slice(e.bodyStart,e.bodyEnd);
  if(e.children.length||raw.includes('${')||raw.includes('<!--')){add(doc,e,'unchecked-sql','Dynamic SQL or comments require runtime context; SQL check skipped','warning');continue;}
  const db=e.attrs.databaseId;const dialects=db?[config.databaseIds[db]]:config.dialects;
  if(dialects.some(x=>!x)){add(doc,e,'databaseId',`Unknown databaseId: ${db}`);continue;}
  const projected=projection(raw,e.bodyStart);
  for(const dialect of dialects){const result=engine(projected.sql,dialect);if(!result.ok){let offset=0;if(result.line&&result.col){const lines=projected.sql.split('\n');offset=lines.slice(0,result.line-1).reduce((n,s)=>n+s.length+1,0)+Array.from(lines[result.line-1]??'').slice(0,result.col-1).join('').length;}const start=projected.map[offset]??e.bodyStart;diagnostics.push({uri:doc.uri,start,end:Math.min(start+1,doc.text.length),code:'sql',message:`[${dialect}] ${result.error??'Invalid SQL'}`,severity:'error'});}}
 }}return diagnostics;
}
export function format(document:Document,config:Config):{edits:Edit[];diagnostics:Diagnostic[]} {
 const parsed=read(document);const edits:Edit[]=[];if(!parsed.root)return {edits,diagnostics:parsed.diagnostics};
 for(const e of parsed.root.children){if(!['select','insert','update','delete'].includes(e.name))continue;const raw=document.text.slice(e.bodyStart,e.bodyEnd);if(e.children.length||/[&]|<!|#\{|\$\{|--|\/\*/.test(raw))continue;const dialect=e.attrs.databaseId?config.databaseIds[e.attrs.databaseId]:config.dialects.length===1?config.dialects[0]:undefined;if(!dialect)continue;try {const text='\n'+sqlFormat(raw,{language:dialect==='oracle'?'plsql':dialect==='postgres'?'postgresql':dialect})+'\n';if(text!==raw)edits.push({start:e.bodyStart,end:e.bodyEnd,text});}catch{}}
 return {edits,diagnostics:parsed.diagnostics};
}
export function applyEdits(text:string,edits:Edit[]):string {for(const e of [...edits].sort((a,b)=>b.start-a.start))text=text.slice(0,e.start)+e.text+text.slice(e.end);return text;}
