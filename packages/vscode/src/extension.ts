import * as vscode from 'vscode';
import {join} from 'node:path';
import {analyzeAsync,format,Config,loadConfig} from '../../core/src';
export function activate(context:vscode.ExtensionContext):void{
 const collection=vscode.languages.createDiagnosticCollection('mybatis-syntax');context.subscriptions.push(collection);
 const config=(uri:vscode.Uri):Config=>{const folder=vscode.workspace.getWorkspaceFolder(uri);const loaded=loadConfig(folder?join(folder.uri.fsPath,'mybatis-syntax.json'):undefined);return {...loaded,dialects:[vscode.workspace.getConfiguration('mybatis-syntax',uri).get<Config['dialects'][number]>('dialect','oracle')]};};
 const executable=context.asAbsolutePath(join('runtime',`${process.platform}-${process.arch}`,'engine-dir'));
 let controller:AbortController|undefined;
 let generation=0;
 const check=async(d:vscode.TextDocument):Promise<void>=>{if(d.languageId!=='mybatis')return;const current=++generation;controller?.abort();const active=new AbortController();controller=active;try{const uris=await vscode.workspace.findFiles('**/*.xml','**/node_modules/**');const docs=await Promise.all(uris.map(uri=>vscode.workspace.openTextDocument(uri)));if(!docs.some(x=>x.uri.toString()===d.uri.toString()))docs.push(d);if(current!==generation)return;const rows=await analyzeAsync(docs.filter(x=>x.getText().includes('<mapper')).map(x=>({uri:x.uri.toString(),text:x.getText()})),config(d.uri),executable,active.signal);if(current!==generation||active.signal.aborted)return;collection.clear();for(const source of docs){const own=rows.filter(r=>r.uri===source.uri.toString());collection.set(source.uri,own.map(r=>new vscode.Diagnostic(new vscode.Range(source.positionAt(r.start),source.positionAt(r.end)),r.message,r.severity==='error'?vscode.DiagnosticSeverity.Error:vscode.DiagnosticSeverity.Warning)));}}catch(e){if(current===generation&&!active.signal.aborted)void vscode.window.showErrorMessage(String(e));}};
 let timer:ReturnType<typeof setTimeout>|undefined;
 const schedule=(d:vscode.TextDocument):void=>{
  if(d.languageId!=='mybatis')return;
  ++generation;controller?.abort();
  if(timer)clearTimeout(timer);
  timer=setTimeout(()=>{timer=undefined;void check(d);},350);
 };
 context.subscriptions.push({dispose(){++generation;controller?.abort();if(timer)clearTimeout(timer);}});
 context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('mybatis-syntax')){const d=vscode.workspace.textDocuments.find(d=>d.languageId==='mybatis');if(d)schedule(d);}}),vscode.workspace.onDidOpenTextDocument(schedule),vscode.workspace.onDidChangeTextDocument(e=>schedule(e.document)),vscode.languages.registerDocumentFormattingEditProvider('mybatis',{provideDocumentFormattingEdits(d){return format({uri:d.uri.toString(),text:d.getText()},config(d.uri)).edits.map(e=>vscode.TextEdit.replace(new vscode.Range(d.positionAt(e.start),d.positionAt(e.end)),e.text));}}));
 for(const d of vscode.workspace.textDocuments)schedule(d);
}
