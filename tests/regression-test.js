// 回归测试：标题样本 + 词典重复键审计
const fs = require('fs');
const resp = fs.readFileSync(__dirname + '/../Script/spot-search-zh-resp.js', 'utf8');
const req = fs.readFileSync(__dirname + '/../Script/spot-search-zh.js', 'utf8');
let fail = 0;
function check(name, cond) { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fail++; }
// 重复键审计
for (const [label, src] of [['请求词典', req], ['响应词典', resp]]) {
  const keys = [...src.matchAll(/"([^"]+)":\s*"/g)].map(m => m[1]);
  const seen = {}, dups = [];
  for (const k of keys) { if (seen[k]) dups.push(k); seen[k] = 1; }
  console.log(label + ' 重复键 ' + dups.length + ' 个: ' + [...new Set(dups)].slice(0, 10).join(', '));
}
// 标题样本
global.$persistentStore = { read: () => null, write: () => {} };
const cases = [
  ["Nocturne No. 2 in C Minor", "C小调第二夜曲"],
  ["Piano Concerto No. 2 in C Minor, Op. 18", "C小调第二钢琴协奏曲"],
  ["Symphony No. 9 in E Minor, Op. 95, B. 178", "自新世界"],
  ["The Blue Danube", "蓝色多瑙河"],
  ["Pavane pour une infante défunte", "悼念公主的帕凡舞曲"],
  ["A Prelude to the Holiday Season", "A Prelude to the Holiday Season"],
  ["spotify:track:4uLU6hMCjMI75M1A2tKUQC", "spotify:track:4uLU6hMCjMI75M1A2tKUQC"],
];
global.$response = { body: new TextEncoder().encode(JSON.stringify({ t: cases.map(c => c[0]) })) };
global.$done = o => {
  const out = JSON.parse(new TextDecoder().decode(o.body)).t;
  cases.forEach((c, i) => check(c[0] + ' -> ' + out[i], out[i].includes(c[1])));
  console.log(fail ? fail + ' 项失败' : '全部通过');
  process.exit(fail ? 1 : 0);
};
eval(resp);
