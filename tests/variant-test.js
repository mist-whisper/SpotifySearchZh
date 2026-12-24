// 变体自测：标准标题自动生成变体，跑解析器看覆盖
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../Script/spot-search-zh-resp.js', 'utf8');
global.$persistentStore = { read: () => null, write: () => {} };
const bases = [
  "Piano Concerto No. 2 in C Minor, Op. 18",
  "Symphony No. 9 in E Minor, Op. 95, B. 178",
  "Violin Concerto No. 5 in A Major, K. 219",
  "String Quartet No. 14 in D Minor, D. 810",
  "Prelude in C-Sharp Minor, Op. 3, No. 2",
  "Sinfonia Concertante for Violin, Viola & Orchestra in E-flat Major, K. 364",
  "钢琴协奏曲 第2号 C 小调, Op. 18",
];
const variants = [];
for (const b of bases) {
  variants.push(b, b + ": I. Allegro", b + " - Remastered", "Composer: " + b);
}
variants.push(bases[0] + " & " + bases[1], bases[2] + "; " + bases[3]);
global.$response = { body: new TextEncoder().encode(JSON.stringify({ t: variants })) };
global.$done = o => {
  const out = JSON.parse(new TextDecoder().decode(o.body)).t;
  variants.forEach((v, i) => console.log((/[A-Za-z]{4,}/.test(out[i].replace(/Op\.|K\.|B\.|D\.|Allegro|Composer/g, '')) ? 'MISS ' : 'OK   ') + v + ' -> ' + out[i]));
};
eval(src);
