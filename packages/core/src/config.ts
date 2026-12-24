import {readFileSync} from 'node:fs';
import type {Config, Dialect} from './index';
const dialects:Dialect[]=['oracle','mysql','postgres','sqlite'];
export function defaultConfig():Config {
 return {keywordCase:'upper',dialects:[...dialects],databaseIds:{oracle:'oracle',mysql:'mysql',postgres:'postgres',postgresql:'postgres',sqlite:'sqlite'}};
}
// 두 호스트에서 동일하게 검증하고 누락된 파일만 기본값으로 처리합니다.
export function loadConfig(path?:string):Config {
 if(!path)return defaultConfig();
 let value:unknown;
 try {value=JSON.parse(readFileSync(path,'utf8'));}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return defaultConfig();throw error;}
 if(!value||typeof value!=='object')throw new Error('Invalid mybatis-syntax config');
 const candidate=value as Record<string,unknown>;
 if(!Array.isArray(candidate.dialects)||!candidate.dialects.length||!candidate.dialects.every(x=>dialects.includes(x as Dialect))||!candidate.databaseIds||typeof candidate.databaseIds!=='object'||Array.isArray(candidate.databaseIds)||!Object.values(candidate.databaseIds).every(x=>dialects.includes(x as Dialect)))throw new Error('Invalid mybatis-syntax config: dialects and databaseIds are required');
 if(candidate.keywordCase!==undefined&&!['upper','lower','preserve'].includes(String(candidate.keywordCase)))throw new Error('Invalid SQL keywordCase');
 return {keywordCase:(candidate.keywordCase??'upper') as Config['keywordCase'],dialects:candidate.dialects as Dialect[],databaseIds:candidate.databaseIds as Record<string,Dialect>};
}
