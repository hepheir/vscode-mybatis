const {execFileSync} = require('node:child_process');
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
function bump(messages) {
  let level = 0;
  for (const message of messages) {
    const header = message.split('\n')[0];
    if (!/^[a-z]+(?:\([^\r\n]+\))?!?: .+/.test(header)) continue;
    if (/^[a-z]+(?:\([^\r\n]+\))?!: /.test(header) || /^BREAKING[ -]CHANGE: /m.test(message)) level = 3;
    else if (/^feat(?:\([^\r\n]+\))?: /.test(header)) level = Math.max(level, 2);
    else if (/^(fix|perf)(?:\([^\r\n]+\))?: /.test(header)) level = Math.max(level, 1);
  }
  return level;
}
function version(previous, level) {
  if (!previous) return '1.0.0';
  const parts = previous.slice(1).split('.').map(Number);
  const index = 3 - level;
  parts[index]++;
  for (let i = index+1; i<3; i++) parts[i] = 0;
  return parts.join('.');
}
async function ensureRelease(tag, sha, notes, api) {
  const existing = await api('GET', `/repos/${process.env.GITHUB_REPOSITORY}/releases/tags/${tag}`);
  if (existing.status === 200) return;
  if (existing.status !== 404) throw new Error(`Release lookup: ${existing.status}`);
  const result = await api('POST', `/repos/${process.env.GITHUB_REPOSITORY}/releases`, {tag_name:tag,target_commitish:sha,name:tag,body:notes});
  if (result.status !== 201) throw new Error(`Release creation: ${result.status}`);
}
async function main() {
  const sha = git('rev-parse','HEAD');
  const tags = git('tag','--merged','HEAD','--sort=-version:refname').split('\n').filter(t=>/^v\d+\.\d+\.\d+$/.test(t));
  const api = async(method,path,body) => {
    const response = await fetch(`https://api.github.com${path}`, {method,headers:{Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},body:body ? JSON.stringify(body):undefined});
    return {status:response.status};
  };
  // Repair tags left behind by an interrupted earlier run before choosing a new version.
  for (const tag of tags) await ensureRelease(tag,git('rev-list','-n','1',tag),`Release ${tag}`,api);
  const previous = tags[0];
  const range = previous ? `${previous}..HEAD` : 'HEAD';
  const messages = git('log','--format=%B%x00',range).split('\0').map(x=>x.trim()).filter(Boolean);
  const level = bump(messages);
  if (!level) return;
  const tag = `v${version(previous,level)}`;
  git('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','tag','-a',tag,'-m',`Release ${tag}`,sha);
  git('push','origin',`refs/tags/${tag}`);
  await ensureRelease(tag,sha,messages.map(x=>`- ${x.split('\n')[0]}`).join('\n'),api);
}
module.exports = {bump,version,ensureRelease};
if (require.main === module) main().catch(e=>{console.error(e);process.exitCode=1;});
