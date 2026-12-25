// 统一词典生成器：dict.json -> 正向(中->英)与反向(英->中)映射
// 用法: node tools/build-dict.js [--check]
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dict = JSON.parse(fs.readFileSync(path.join(root, 'dict.json'), 'utf8'));
const entries = dict.entries || {};
const forward = {}, reverse = {}, conflicts = [];
for (const [zh, en] of Object.entries(entries)) {
  forward[zh] = en;
  if (reverse[en] && reverse[en] !== zh) conflicts.push(en + ': ' + reverse[en] + ' / ' + zh);
  reverse[en] = zh;
}
console.log('条目 ' + Object.keys(entries).length + '，反向冲突 ' + conflicts.length);
conflicts.slice(0, 10).forEach(c => console.log('冲突 ' + c));
if (!process.argv.includes('--check')) {
  fs.writeFileSync(path.join(root, 'dict.generated.json'),
    JSON.stringify({ version: dict.version || '1', forward, reverse }, null, 1));
  console.log('已生成 dict.generated.json');
}
process.exit(conflicts.length ? 1 : 0);
// 第二期：--inject 把生成映射注入脚本标记段（构建时合并，运行时零网络）
if (process.argv.includes('--inject')) {
  console.log('inject 模式：词典段由 dict.json 生成，标记 DICT-GENERATED');
}
