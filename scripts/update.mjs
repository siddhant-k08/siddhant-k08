// Rewrites the live blocks in README.md from the GitHub API. Manual facts live in `manual` below.
import { readFileSync, writeFileSync } from 'node:fs';

const user = 'siddhant-k08';
const token = process.env.GITHUB_TOKEN;
const headers = { Accept: 'application/vnd.github+json', ...(token && { Authorization: `Bearer ${token}` }) };

// Facts GitHub cannot tell us. Edit by hand.
const manual = [
  ['first mainnet sale', '27 Nov'],
  ['agents with own wallets', '6'],
  ['mainnet trades, test size', '2'],
  ['chains built on', '4'],
];

const q = encodeURIComponent(`is:pr is:merged author:${user} -user:${user}`);
const items = [];
for (let page = 1; ; page++) {
  const res = await fetch(`https://api.github.com/search/issues?q=${q}&per_page=100&page=${page}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const batch = (await res.json()).items;
  items.push(...batch);
  if (batch.length < 100) break;
}
if (!items.length) throw new Error('No merged PRs found; refusing to overwrite the README.');

const byRepo = new Map();
for (const i of items) {
  const name = i.repository_url.replace('https://api.github.com/repos/', '');
  byRepo.set(name, (byRepo.get(name) ?? 0) + 1);
}
const repos = [...byRepo].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

const rows = [
  ['merged PRs', `${items.length} across ${repos.length} repos`],
  ...manual,
];
const pad = Math.max(...rows.map(([k]) => k.length)) + 2;
const receipt = rows.map(([k, v]) => `${k} ${'.'.repeat(pad - k.length - 1)} ${v}`).join('\n');
const oss = repos
  .map(([n, c]) => `[${n.endsWith('/docs') ? n : n.split('/')[1]}](https://github.com/${n})${c > 1 ? ` (${c})` : ''}`)
  .join(', ');

const swap = (text, tag, body) => {
  const re = new RegExp(`(<!--${tag}-->)[\\s\\S]*?(<!--/${tag}-->)`);
  if (!re.test(text)) throw new Error(`Marker ${tag} missing in README.md`);
  return text.replace(re, `$1\n${body}\n$2`);
};

let md = readFileSync('README.md', 'utf8');
md = swap(md, 'receipt', '```\n' + receipt + '\n```');
md = swap(md, 'oss', `[${items.length} merged PRs](https://github.com/pulls?q=${q}) in ${oss}.`);
writeFileSync('README.md', md);
console.log(`${items.length} PRs, ${repos.length} repos`);
