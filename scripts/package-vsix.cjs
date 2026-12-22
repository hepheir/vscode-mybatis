const fs=require('node:fs');
const {execFileSync:run}=require('node:child_process');
if(process.platform!=='darwin'||process.arch!=='arm64') throw Error('VSIX packaging requires macOS arm64');
const manifest=fs.readFileSync('package.json');
try {
 const p=JSON.parse(manifest);p.version=process.env.RELEASE_VERSION||p.version; delete p.files;
 fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');
 run('npm',['run','build'],{stdio:'inherit'});
 run('sh',['scripts/build-runtime.sh',process.env.PYTHON||'python3'],{stdio:'inherit'});
 fs.mkdirSync('artifacts',{recursive:true});
 run('npx',['--no-install','vsce','package','--no-dependencies','--allow-missing-repository','--target','darwin-arm64','--out',`artifacts/mybatis-syntax-${p.version}-darwin-arm64.vsix`],{stdio:'inherit'});
} finally {fs.writeFileSync('package.json',manifest);}
