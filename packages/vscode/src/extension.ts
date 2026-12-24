import * as vscode from 'vscode';
import {join} from 'node:path';
import {Config,loadConfig,defaultConfig} from '../../core/src';
import {LanguageClient,TransportKind} from 'vscode-languageclient/node';
let client:LanguageClient|undefined;let output:vscode.LogOutputChannel|undefined;
export async function activate(context:vscode.ExtensionContext):Promise<void>{
 const log=vscode.window.createOutputChannel('MyBatis Syntax',{log:true});output=log;log.info('Local language server starting');context.subscriptions.push(log);
 const config=(uri:vscode.Uri):Config=>{const folder=vscode.workspace.getWorkspaceFolder(uri);const loaded=loadConfig(folder?join(folder.uri.fsPath,'mybatis-syntax.json'):undefined);const sqlSettings=vscode.workspace.getConfiguration('mybatis-syntax',uri);const inspected=sqlSettings.inspect<Config['keywordCase']>('keywordCase');const keywordCase=inspected?.workspaceFolderValue??inspected?.workspaceValue??inspected?.globalValue;return {...loaded,keywordCase:keywordCase??loaded.keywordCase,dialects:[vscode.workspace.getConfiguration('mybatis-syntax',uri).get<Config['dialects'][number]>('dialect','oracle')]};};
 const configurations=new Map<string,Config>();
 const cachedConfig=(uri:vscode.Uri):Config=>{const key=uri.toString();let value=configurations.get(key);if(!value){value=config(uri);configurations.set(key,value);}return value;};
 let workspaceUris:Thenable<vscode.Uri[]>|undefined;
 const xmlWatcher=vscode.workspace.createFileSystemWatcher('**/*.xml');
 const configWatcher=vscode.workspace.createFileSystemWatcher('**/mybatis-syntax.json');
 const invalidate=():void=>{workspaceUris=undefined;void client?.sendNotification('mybatis/invalidate');};
 const invalidateConfig=():void=>{configurations.clear();void client?.sendNotification('mybatis/invalidate');};
 context.subscriptions.push(xmlWatcher,configWatcher,xmlWatcher.onDidCreate(invalidate),xmlWatcher.onDidDelete(invalidate),configWatcher.onDidCreate(invalidateConfig),configWatcher.onDidChange(invalidateConfig),configWatcher.onDidDelete(invalidateConfig),vscode.workspace.onDidChangeWorkspaceFolders(()=>{invalidate();invalidateConfig();}));
 context.subscriptions.push(vscode.commands.registerCommand('mybatis-syntax.selectSqlDialect',async()=>{
  const editor=vscode.window.activeTextEditor;
  const uri=editor?.document.languageId==='mybatis'?editor.document.uri:undefined;
  const folder=uri?vscode.workspace.getWorkspaceFolder(uri):undefined;
  const settings=vscode.workspace.getConfiguration('mybatis-syntax',uri);
  const current=settings.get<string>('dialect','oracle');
  const manifest=context.extension.packageJSON as {contributes:{configuration:{properties:Record<string,{enum?:string[];enumDescriptions?:string[]}>}}};
  const property=manifest.contributes.configuration.properties['mybatis-syntax.dialect'];
  const supported=defaultConfig().dialects;
  const items=(property.enum??supported).filter(value=>supported.includes(value as Config['dialects'][number])).map((value,index)=>({label:property.enumDescriptions?.[index]??value,description:value===current?'Current selection':undefined,value}));
  const selected=await vscode.window.showQuickPick(items,{title:'MyBatis: Select SQL Dialect',placeHolder:`Current: ${current} · ${folder?'workspace folder':'user'} settings`});
  if(!selected)return;
  await settings.update('dialect',selected.value,folder?vscode.ConfigurationTarget.WorkspaceFolder:vscode.ConfigurationTarget.Global);
  log.info(`SQL dialect updated scope=${folder?'folder':'user'}`);
 }));
 const executable=context.asAbsolutePath(join('runtime',`${process.platform}-${process.arch}`,'engine-dir'));
 client=new LanguageClient('mybatis-syntax','MyBatis Syntax',{module:context.asAbsolutePath('build/server/src/server.js'),transport:TransportKind.ipc},{documentSelector:[{scheme:'file',language:'mybatis'}],outputChannel:log,initializationOptions:{executable}});
 client.onRequest('mybatis/context',async(p:{uri:string;documents:boolean})=>{
  try{const uri=vscode.Uri.parse(p.uri);const settings=cachedConfig(uri);
   if(!p.documents)return {config:settings,documents:[]};
   const uris=await(workspaceUris??=vscode.workspace.findFiles('**/*.xml','**/node_modules/**'));
   const docs=await Promise.all(uris.map(u=>vscode.workspace.openTextDocument(u)));
   return {config:settings,documents:docs.filter(d=>d.getText().includes('<mapper')).map(d=>({uri:d.uri.toString(),text:d.getText()}))};
  }catch{log.error('Workspace configuration/read failed; contents omitted');throw new Error('Workspace context unavailable');}
 });
 context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('mybatis-syntax'))invalidateConfig();}));
 await client.start();log.info('Local language server started');
}
export async function deactivate():Promise<void>{output?.info('Local language server stopping');await client?.stop();client=undefined;output?.info('Local language server stopped');}
