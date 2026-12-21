import * as vscode from 'vscode';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {analyze,format,pythonEngine,Config} from '../../core/src';
const defaults:Config={dialects:['oracle','mysql','postgres','sqlite'],databaseIds:{oracle:'oracle',mysql:'mysql',postgres:'postgres',postgresql:'postgres',sqlite:'sqlite'}};
export function activate(context:vscode.ExtensionContext):void{
 const collection=vscode.languages.createDiagnosticCollection('mybatis-syntax');context.subscriptions.push(collection);
 const config=(uri:vscode.Uri):Config=>{const folder=vscode.workspace.getWorkspaceFolder(uri);if(!folder)return defaults;try{return JSON.parse(readFileSync(join(folder.uri.fsPath,'mybatis-syntax.json'),'utf8')) as Config;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return defaults;throw e;}};
 const engine=pythonEngine(context.asAbsolutePath(join('runtime',`${process.platform}-${process.arch}`,'engine-dir')));
 const check=(d:vscode.TextDocument):void=>{if(d.languageId!=='mybatis')return;try{const rows=analyze([{uri:d.uri.toString(),text:d.getText()}],config(d.uri),engine);collection.set(d.uri,rows.map(r=>new vscode.Diagnostic(new vscode.Range(d.positionAt(r.start),d.positionAt(r.end)),r.message,r.severity==='error'?vscode.DiagnosticSeverity.Error:vscode.DiagnosticSeverity.Warning)));}catch(e){void vscode.window.showErrorMessage(String(e));}};
 context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(check),vscode.workspace.onDidChangeTextDocument(e=>check(e.document)),vscode.languages.registerDocumentFormattingEditProvider('mybatis',{provideDocumentFormattingEdits(d){return format({uri:d.uri.toString(),text:d.getText()},config(d.uri)).edits.map(e=>vscode.TextEdit.replace(new vscode.Range(d.positionAt(e.start),d.positionAt(e.end)),e.text));}}));
 for(const d of vscode.workspace.textDocuments)check(d);
}
