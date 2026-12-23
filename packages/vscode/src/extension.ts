import * as vscode from 'vscode';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {analyzeAsync,formatDocument,Config,loadConfig} from '../../core/src';
export function activate(context:vscode.ExtensionContext):void{
 const log=vscode.window.createOutputChannel('MyBatis Syntax',{log:true});
 context.subscriptions.push(log);
 log.info('Extension activated');
 const collection=vscode.languages.createDiagnosticCollection('mybatis-syntax');context.subscriptions.push(collection);
 const config=(uri:vscode.Uri):Config=>{const folder=vscode.workspace.getWorkspaceFolder(uri);const loaded=loadConfig(folder?join(folder.uri.fsPath,'mybatis-syntax.json'):undefined);return {...loaded,dialects:[vscode.workspace.getConfiguration('mybatis-syntax',uri).get<Config['dialects'][number]>('dialect','oracle')]};};
 const configurations=new Map<string,Config>();
 const cachedConfig=(uri:vscode.Uri):Config=>{const key=uri.toString();let value=configurations.get(key);if(!value){value=config(uri);configurations.set(key,value);}return value;};
 let workspaceUris:Thenable<vscode.Uri[]>|undefined;
 const xmlWatcher=vscode.workspace.createFileSystemWatcher('**/*.xml');
 const configWatcher=vscode.workspace.createFileSystemWatcher('**/mybatis-syntax.json');
 const invalidate=():void=>{workspaceUris=undefined;};
 const invalidateConfig=():void=>{configurations.clear();};
 context.subscriptions.push(xmlWatcher,configWatcher,xmlWatcher.onDidCreate(invalidate),xmlWatcher.onDidDelete(invalidate),configWatcher.onDidCreate(invalidateConfig),configWatcher.onDidChange(invalidateConfig),configWatcher.onDidDelete(invalidateConfig),vscode.workspace.onDidChangeWorkspaceFolders(()=>{invalidate();invalidateConfig();}));
 const executable=context.asAbsolutePath(join('runtime',`${process.platform}-${process.arch}`,'engine-dir'));
 if(existsSync(executable))log.info('Bundled SQL runtime available');else log.warn('Bundled SQL runtime unavailable for this host platform');
 let controller:AbortController|undefined;
 let generation=0;
 const check=async(d:vscode.TextDocument):Promise<void>=>{if(d.languageId!=='mybatis')return;const started=Date.now();const current=++generation;log.debug(`Diagnostics started run=${current}`);controller?.abort();const active=new AbortController();controller=active;try{const uris=await (workspaceUris??=vscode.workspace.findFiles('**/*.xml','**/node_modules/**').then(uris=>uris,error=>{workspaceUris=undefined;throw error;}));const docs=await Promise.all(uris.map(uri=>vscode.workspace.openTextDocument(uri)));if(!docs.some(x=>x.uri.toString()===d.uri.toString()))docs.push(d);if(current!==generation){log.debug(`Diagnostics superseded run=${current}`);return;}const rows=await analyzeAsync(docs.filter(x=>x.getText().includes('<mapper')).map(x=>({uri:x.uri.toString(),text:x.getText()})),cachedConfig(d.uri),executable,active.signal);if(current!==generation||active.signal.aborted){log.debug(`Diagnostics cancelled run=${current}`);return;}log.debug(`Diagnostics completed run=${current} documents=${docs.length} diagnostics=${rows.length} elapsedMs=${Date.now()-started}`);collection.clear();for(const source of docs){const own=rows.filter(r=>r.uri===source.uri.toString());collection.set(source.uri,own.map(r=>new vscode.Diagnostic(new vscode.Range(source.positionAt(r.start),source.positionAt(r.end)),r.message,r.severity==='error'?vscode.DiagnosticSeverity.Error:vscode.DiagnosticSeverity.Warning)));}}catch{if(current===generation&&!active.signal.aborted){log.error('Diagnostics failed; check bundled runtime availability and workspace configuration');void vscode.window.showErrorMessage('MyBatis Syntax diagnostics failed. See Output: MyBatis Syntax.');}else log.debug(`Diagnostics cancelled run=${current}`);}};
 let timer:ReturnType<typeof setTimeout>|undefined;
 const schedule=(d:vscode.TextDocument):void=>{
  if(d.languageId!=='mybatis')return;
  ++generation;controller?.abort();
  if(timer)clearTimeout(timer);
  timer=setTimeout(()=>{timer=undefined;void check(d);},350);
 };
 context.subscriptions.push({dispose(){++generation;controller?.abort();if(timer)clearTimeout(timer);}});
 context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('mybatis-syntax')){invalidateConfig();const d=vscode.workspace.textDocuments.find(d=>d.languageId==='mybatis');if(d)schedule(d);}}),vscode.workspace.onDidOpenTextDocument(schedule),vscode.workspace.onDidChangeTextDocument(e=>schedule(e.document)),vscode.languages.registerDocumentFormattingEditProvider('mybatis',{async provideDocumentFormattingEdits(d){const started=Date.now();log.info('Format requested');try{const result=await formatDocument({uri:d.uri.toString(),text:d.getText()},cachedConfig(d.uri));log.info(`Format completed edits=${result.edits.length} elapsedMs=${Date.now()-started}${result.edits.length?'':' (no changes)'}`);if(result.diagnostics.length)log.warn('Format reported diagnostics; unsupported or unsafe SQL may remain unchanged');return result.edits.map(e=>vscode.TextEdit.replace(new vscode.Range(d.positionAt(e.start),d.positionAt(e.end)),e.text));}catch{log.error('Format failed; document contents and exception details omitted');void vscode.window.showErrorMessage('MyBatis Syntax formatting failed. See Output: MyBatis Syntax.');return [];}}}));
 for(const d of vscode.workspace.textDocuments)schedule(d);
}
