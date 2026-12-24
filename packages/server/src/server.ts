import {createConnection,ProposedFeatures,TextDocuments,TextDocumentSyncKind,DiagnosticSeverity,TextEdit} from 'vscode-languageserver/node';
import {TextDocument} from 'vscode-languageserver-textdocument';
import {analyzeAsync,formatDocument,Config,Document} from '../../core/src';
const connection=createConnection(ProposedFeatures.all);
const documents=new TextDocuments(TextDocument);
let targetUri:string|undefined;let executable='';let generation=0;let controller:AbortController|undefined;let timer:ReturnType<typeof setTimeout>|undefined;let stopped=false;
type Context={config:Config;documents:Document[]};
function cancel():void{++generation;controller?.abort();if(timer)clearTimeout(timer);timer=undefined;}
connection.onInitialize(p=>{executable=(p.initializationOptions as {executable:string}).executable;return {capabilities:{textDocumentSync:TextDocumentSyncKind.Incremental,documentFormattingProvider:true}};});
function schedule(uri?:string):void{if(uri)targetUri=uri;cancel();if(stopped)return;timer=setTimeout(()=>{timer=undefined;void check();},350);}
async function check():Promise<void>{
 const target=(targetUri?documents.get(targetUri):undefined)??documents.all()[0];if(!target)return;
 const current=generation;const active=new AbortController();controller=active;
 try{
  const context=await connection.sendRequest<Context>('mybatis/context',{uri:target.uri,documents:true});
  if(current!==generation||stopped)return;
  const inputs=new Map(context.documents.map(d=>[d.uri,d]));for(const d of documents.all())inputs.set(d.uri,{uri:d.uri,text:d.getText()});
  const rows=await analyzeAsync([...inputs.values()],context.config,executable,active.signal);
  if(current!==generation||stopped||active.signal.aborted)return;
  for(const d of documents.all())connection.sendDiagnostics({uri:d.uri,version:d.version,diagnostics:rows.filter(r=>r.uri===d.uri).map(r=>({range:{start:d.positionAt(r.start),end:d.positionAt(r.end)},message:r.message,code:r.code,source:'mybatis-syntax',severity:r.severity==='error'?DiagnosticSeverity.Error:DiagnosticSeverity.Warning}))});
  connection.console.info(`Diagnostics completed documents=${inputs.size} diagnostics=${rows.length}`);
 }catch{if(!active.signal.aborted&&current===generation)connection.console.error('Diagnostics failed; verify runtime and configuration. Contents omitted.');}
}
documents.onDidOpen(e=>schedule(e.document.uri));documents.onDidChangeContent(e=>schedule(e.document.uri));
documents.onDidClose(e=>{cancel();connection.sendDiagnostics({uri:e.document.uri,diagnostics:[]});schedule();});
connection.onNotification('mybatis/invalidate',()=>schedule());
connection.onInitialized(()=>connection.console.info('Local language server ready'));
connection.onDocumentFormatting(async(p,token)=>{
 connection.console.info('Document formatting requested');const d=documents.get(p.textDocument.uri);if(!d)return [];const version=d.version;
 try{const context=await connection.sendRequest<Context>('mybatis/context',{uri:d.uri,documents:false});if(token.isCancellationRequested)return [];
 const result=await formatDocument({uri:d.uri,text:d.getText()},context.config);
 if(token.isCancellationRequested||documents.get(d.uri)?.version!==version)return [];
 if(result.diagnostics.some(r=>r.severity==='error'))connection.console.warn('Formatting skipped; original contents preserved.');
 connection.console.info(`Document formatting completed edits=${result.edits.length}`);return result.edits.map(e=>TextEdit.replace({start:d.positionAt(e.start),end:d.positionAt(e.end)},e.text));
 }catch{connection.console.error('Formatting failed; original contents preserved.');return [];}
});
connection.onShutdown(()=>{stopped=true;cancel();connection.console.info('Local language server shutdown');});
connection.onExit(()=>{stopped=true;cancel();});
documents.listen(connection);connection.listen();
