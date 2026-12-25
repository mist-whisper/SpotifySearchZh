const BUILD_RESP = "014"; 
// 远程词典加载器：异步预热，缓存优先，失败回退内置
const DICT_URL = "https://raw.githubusercontent.com/mist-whisper/SpotifySearchZh/test/dict.generated.json";
const DICT_CACHE_KEY = "spot-search-zh-dict-cache-v1";
let remoteDict = null;
try { remoteDict = JSON.parse($persistentStore.read(DICT_CACHE_KEY) || "null"); } catch (e) {}
function refreshRemoteDict() {
  try {
    $httpClient.get({ url: DICT_URL, timeout: 5 }, (err, resp, data) => {
      try {
        const parsed = JSON.parse(data);
        if (parsed && parsed.forward && parsed.reverse) {
          remoteDict = parsed;
          $persistentStore.write(JSON.stringify(parsed), DICT_CACHE_KEY);
          console.log("[SpotifySearchZh] dict updated " + (parsed.version || ""));
        }
      } catch (e) { console.log("[SpotifySearchZh] dict refresh failed, keep cache"); }
    });
  } catch (e) {}
}
refreshRemoteDict();
console.log("[SpotifySearchZh] BUILD_RESP " + BUILD_RESP);
// SpotifySearchZh 响应汉化脚本
// 代码结构：词典数据区（勿格式化）/ 文法层 / 上下文判定 / Protobuf 处理 / 主流程
// 维护规矩：改脚本同步 bump 插件日期；改词典先跑 tests/regression-test.js 重复键审计
// Spotify 搜索结果汉化：把搜索响应 protobuf 里的英文人名/作品名/体裁词换成中文。
// 挂 searchview（搜索）、extended-metadata（专辑/曲目元数据）、albumview、artistview 的响应。
// 通用遍历 protobuf：文本字段做词典替换并按新长度重新编码，ID/链接类字符串不动，
// 任何异常放行原响应。乐团与指挥一并汉化，繁体统一转简体。词典外的英文原样保留。

const REV = (remoteDict && remoteDict.reverse) || {}; // 手工映射已剥离至 dict.json，远程/缓存引用

// 首字母大写变体（Pictures At An Exhibition 这类标题式大小写）
for (const k of Object.keys(REV)) {
  const tc = k.replace(/\b[a-z]/g, c => c.toUpperCase());
  if (tc !== k && !(tc in REV)) REV[tc] = REV[k];
}
const KEYS = Object.keys(REV).sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(
  "(^|[^A-Za-zÀ-ÿ])(" + KEYS.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![A-Za-zÀ-ÿ])",
  "gi"
);
const LOWER = {};
for (const k of KEYS) LOWER[k.toLowerCase()] = REV[k];


// 繁转简兜底：OpenCC 字表压缩（繁简成对排列），约 27KB。
// Spotify 自带的中文名常是繁体（如倫敦交響樂團），统一转简体。
let GRAMMAR={}; try{GRAMMAR=JSON.parse($persistentStore.read("spot-search-zh-grammar-cache-v1")||"{}").grammar||{};}catch(e){}
try{$httpClient.get({url:"https://raw.githubusercontent.com/mist-whisper/SpotifySearchZh/test/dict.grammar.json",timeout:8},(err,resp,data)=>{try{const p=JSON.parse(data); if(p.grammar){$persistentStore.write(JSON.stringify(p),"spot-search-zh-grammar-cache-v1");}}catch(e){}});}catch(e){}
const T2S_DATA = (GRAMMAR.T2S_DATA || "");
let t2sMap = null;
const T2S_PHRASES = {"蕭邦": "肖邦", "莫札特": "莫扎特", "韓德爾": "亨德尔", "海頓": "海顿", "舒伯特": "舒伯特", "李斯特": "李斯特", "華格納": "瓦格纳", "布拉姆斯": "勃拉姆斯", "孟德爾頌": "门德尔松", "德布西": "德彪西", "拉威爾": "拉威尔", "史特拉汶斯基": "斯特拉文斯基", "蕭士塔高維契": "肖斯塔科维奇", "普羅高菲夫": "普罗科菲耶夫", "德弗札克": "德沃夏克", "西貝流士": "西贝柳斯", "葛利格": "格里格", "威爾第": "威尔第", "普契尼": "普契尼", "羅西尼": "罗西尼", "韋瓦第": "维瓦尔第", "巴哈": "巴赫"};
function toSimplified(text) {
  let out = text;
  for (const k of Object.keys(T2S_PHRASES)) out = out.split(k).join(T2S_PHRASES[k]);
  if (!t2sMap) {
    t2sMap = {};
    const chars = [...T2S_DATA]; for (let i = 0; i < chars.length; i += 2) t2sMap[chars[i]] = chars[i + 1];
  }
  return [...out].map(ch => t2sMap[ch] || ch).join("");
}


// 大词典（Wikidata 预生成，sitelinks>=20 的音乐人/乐团中英文名，2026-12-24）
const BIG_DATA = ""; // 大词典已全部剥离至 dict.big.json
let BIG_REMOTE=""; try{BIG_REMOTE=JSON.parse($persistentStore.read("spot-search-zh-big-cache-v1")||"{}").data||"";}catch(e){}
try{$httpClient.get({url:"https://raw.githubusercontent.com/mist-whisper/SpotifySearchZh/test/dict.big.json",timeout:8},(err,resp,data)=>{try{const p=JSON.parse(data); if(p.data){$persistentStore.write(JSON.stringify(p),"spot-search-zh-big-cache-v1");}}catch(e){}});}catch(e){}
let bigMap = null;
function bigLookup(name) {
  if (!bigMap) {
    bigMap = new Map();
    for (const line of (BIG_DATA+"\n"+BIG_REMOTE).split("\n")) {
      const i = line.indexOf("=");
      bigMap.set(line.slice(0, i), line.slice(i + 1));
    }
  }
  return bigMap.get(name);
}
// 在线反查缓存（Wikidata 英文名 -> 中文名），查不到记空串防重复查
const REV_CACHE_KEY = "spot-search-zh-rev-cache-v2";
let revCache = null;
function saveRevCache() {
  const cache = loadRevCache();
  const keys = Object.keys(cache);
  if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete cache[k];
  try { $persistentStore.write(JSON.stringify(cache), REV_CACHE_KEY); } catch (e) {}
}
function loadRevCache() {
  if (revCache) return revCache;
  try { revCache = JSON.parse($persistentStore.read(REV_CACHE_KEY) || "{}"); }
  catch (e) { revCache = {}; }
  return revCache;
}
const unknownNames = new Set();
const unknownWorks = new Set();
let CTX_COMPOSER = null;
const COMPOSER_SURNAMES = [["Dvořák","德沃夏克"],["Beethoven","贝多芬"],["Mozart","莫扎特"],["Bach","巴赫"],["Brahms","勃拉姆斯"],["Chopin","肖邦"],["Ravel","拉威尔"],["Debussy","德彪西"],["Tchaikovsky","柴可夫斯基"],["Rachmaninoff","拉赫玛尼诺夫"],["Rachmaninov","拉赫玛尼诺夫"],["Schubert","舒伯特"],["Schumann","舒曼"],["Mendelssohn","门德尔松"],["Liszt","李斯特"],["Wagner","瓦格纳"],["Verdi","威尔第"],["Puccini","普契尼"],["Mahler","马勒"],["Sibelius","西贝柳斯"],["Grieg","格里格"],["Handel","亨德尔"],["Vivaldi","维瓦尔第"],["Haydn","海顿"],["Strauss","施特劳斯"],["Prokofiev","普罗科菲耶夫"],["Shostakovich","肖斯塔科维奇"],["Stravinsky","斯特拉文斯基"],["Mussorgsky","穆索尔斯基"],["Field","菲尔德"]];
function detectContext(rawText) {
  const counts = COMPOSER_SURNAMES.map(([en, zh]) => [en, zh, rawText.split(en).length - 1]).filter(c => c[2] >= 3).sort((a,b)=>b[2]-a[2]);
  CTX_COMPOSER = counts.length && (counts.length === 1 || counts[0][2] >= counts[1][2] * 3) ? counts[0] : null;
}
function localizeBig(text) {
  // 抽取首字母大写的词组，逐个查大词典/缓存（不用巨型正则）
  return text.replace(/[A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.-]+(?: [A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.-]+){0,3}/g, (phrase) => {
    const words = phrase.split(" ");
    for (let n = words.length; n >= 2; n--) {
      const cand = words.slice(0, n).join(" ");
      const zh = bigLookup(cand) || loadRevCache()[cand];
      if (zh && !text.includes(zh)) { replaced++; return zh + (n < words.length ? " " + words.slice(n).join(" ") : ""); }
      if (zh) return phrase;
    }
    const cached = loadRevCache()[phrase];
    if (words.length >= 2 && words.length <= 3 && (cached === undefined || (cached === "" && Math.random() < 0.05))) unknownNames.add(phrase);
    return phrase;
  });
}
function fetchRevNames(names, done) {
  // 最多查 2 个，单个超时放行；结果进缓存，下次响应生效
  const queue = names.slice(0, 4);
  if (!queue.length) return done();
  let pending = queue.length;
  const finish = () => { if (--pending === 0) done(); };
  for (const name of queue) {
    const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&uselang=en&type=item&limit=3&search=" + encodeURIComponent(name);
    $httpClient.get({ url, timeout: 3 }, (err, resp, data) => {
      try {
        const hits = JSON.parse(data).search || [];
        const musicHits = hits.filter(h => /music|composer|singer|band|orchestra|pianist|violinist|conductor|composition|work|opera|ballet|song/i.test(h.description || ""));
        const hit = musicHits.length > 2 ? null : hits.find(h => h.label === name && /music|composer|singer|band|orchestra|pianist|violinist|conductor|rapper|guitarist|composition|work|opera|ballet|song/i.test(h.description || ""));
        if (!hit) { loadRevCache()[name] = ""; }
        else {
          const u2 = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=zh-hans|zh-cn|zh&ids=" + hit.id;
          $httpClient.get({ url: u2, timeout: 3 }, (e2, r2, d2) => {
            try {
              const labels = JSON.parse(d2).entities[hit.id].labels || {};
              const zh = (labels["zh-hans"] || labels["zh-cn"] || labels["zh"] || {}).value || "";
              loadRevCache()[name] = /[\u4e00-\u9fff]/.test(zh) ? zh : "";
            } catch (e) { loadRevCache()[name] = ""; }
            saveRevCache();
            finish();
          });
          return;
        }
      } catch (e) { loadRevCache()[name] = ""; }
      saveRevCache();
      finish();
    });
  }
}

// 有名作品层：有公认中文名的名曲（文法层管无名曲，此层管有名曲）
const WORKS = (GRAMMAR.WORKS || {});
function localizeWorks(text) {
  let out = text;
  for (const k of Object.keys(WORKS).sort((a, b) => b.length - a.length)) {
    if (out.includes(k) && !out.includes(WORKS[k])) out = out.split(k).join(WORKS[k]);
  }
  return out;
}

// 别名层：按作品号识别名曲别名，无作曲家上下文不乱加
const ALIASES = (GRAMMAR.ALIASES || []);
function addAlias(text) {
  for (const a of ALIASES) {
    if (!a.alias) continue;
    if (text.includes(a.opus) && text.includes(a.genre) && !text.includes(a.alias) && (!a.composer || !CTX_COMPOSER || CTX_COMPOSER[0] === a.composer))
      return text.replace(a.genre, a.genre + "「" + a.alias + "」");
  }
  return text;
}

// 曲名文法层：古典标题模板解析重排，匹配失败返回 null 交逐词替换
const INSTRUMENTS = { "Violin": "小提琴", "Viola": "中提琴", "Cello": "大提琴", "Piano": "钢琴",
  "Flute": "长笛", "Oboe": "双簧管", "Clarinet": "单簧管", "Bassoon": "巴松", "Horn": "圆号",
  "Trumpet": "小号", "Harp": "竖琴", "Guitar": "吉他", "Organ": "管风琴", "Voice": "声乐",
  "Double Bass": "低音提琴", "Trombone": "长号", "Tuba": "大号", "Percussion": "打击乐",
  "Harpsichord": "羽管键琴", "Mandolin": "曼陀林", "Saxophone": "萨克斯", "Recorder": "竖笛",
  "English Horn": "英国管", "Cor Anglais": "英国管", "Piccolo": "短笛", "Timpani": "定音鼓" };
const GENRES = (GRAMMAR.GENRES || {});
function parseKey(s) {
  const m = s.match(/^([A-G])(?:[- ](flat|sharp))? (Major|Minor)$/i);
  if (!m) return null;
  const acc = m[2] ? (m[2].toLowerCase() === "flat" ? "降" : "升") : "";
  return acc + m[1].toUpperCase() + (m[3].toLowerCase() === "major" ? "大调" : "小调");
}
const NUM_ZH = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
function numZh(n) { return n <= 10 ? NUM_ZH[n] : String(n); }

// 服务端中文标题重排：钢琴协奏曲 第2号 C小调, Op. 18 -> C小调第二钢琴协奏曲：拉二
function localizeZhTitle(text) {
  const pm = text.match(/^([^:：]{2,30})[:：]\s*(.+)$/);
  if (pm && /[\u4e00-\u9fff]/.test(pm[2])) {
    const inner = localizeZhTitle(pm[2]);
    if (inner) return pm[1] + ": " + inner;
  }
  const m = text.match(/^(小提琴|钢琴|大提琴|长笛|单簧管|双簧管)?(协奏曲|交响曲|奏鸣曲|小夜曲|组曲|序曲)\s*第(\d+)号\s*([A-G]\s*(?:大调|小调)|降[A-G]\s*大调|升[A-G]\s*小调)?,?\s*((?:Op\.|K\.|RV|BWV|B\.)\s*\d+)?(.*)$/);
  if (!m) return null;
  const [, ins, genre, num, key, opus, rest] = m;
  let title = ((key || "").replace(/\s+/g, "")) + "第" + numZh(+num) + (ins || "") + genre;
  let alias = "";
  if (opus) for (const a of ALIASES) {
    if (a.alias && opus.replace(/\s+/g, " ").includes(a.opus) && a.genre === (ins || "") + genre && (!a.composer || !CTX_COMPOSER || CTX_COMPOSER[0] === a.composer)) { alias = a.alias; break; }
  }
  if (alias) title += "：" + alias;
  else if (opus) title += ", " + opus;
  return title + (rest || "");
}

const CATALOG_COMPOSER = { "K.": "莫扎特", "KV": "莫扎特", "RV": "维瓦尔第", "BWV": "巴赫",
  "Hob.": "海顿", "D.": "舒伯特", "B.": "德沃夏克", "WoO": "贝多芬", "Sz.": "巴托克",
  "S.": "李斯特", "HWV": "亨德尔", "TWV": "泰勒曼", "Z.": "珀塞尔", "WWV": "瓦格纳", "L.": "德彪西", "M.": "拉威尔" };
function localizeGrammar(text) {
  text = text.replace(/\s*-\s*(Remastered|Remaster|Live|Mono|Stereo)(\s+\d{4})?\s*$/i, "");
  let prefix = "", body = text;
  const colon = text.match(/^([^:：]{2,40})[:：]\s*(.+)$/);
  if (colon && /[A-Za-zÀ-ÿ]/.test(colon[1]) && !/Concerto|Symphony|Sonata|Bagatelle|Op\.|No\./.test(colon[1])) {
    prefix = colon[1]; body = colon[2];
  }
  let movement = "";
  const mv = body.match(/^(.+?)(?:,|:)\s*([IVX]+\..*)$/);
  if (mv) { body = mv[1]; movement = ": " + mv[2]; }
  let quotedAlias = "";
  const qa = body.match(/"([^"]+)"/);
  if (qa) { quotedAlias = qa[1]; body = body.replace(qa[0], ""); }
  const catalogs = [];
  body = body.replace(/\b(Op\.|KV|K\.|RV|BWV|HWV|TWV|WWV|Hob\.|WoO|Sz\.|B\.|D\.|S\.|Z\.|L\.|M\.)\s*(\d+(?:\s*No\.\s*\d+)?)/g,
    (m, pre, num) => { catalogs.push({ pre, full: pre + " " + num.replace(/\s+/g, " ") }); return " "; });
  let key = "";
  body = body.replace(/\bin ([A-G](?:[- ](?:flat|sharp))? (?:Major|Minor))\b/i,
    (m, k) => { key = parseKey(k.replace(/-/g, "-")) || ""; return " "; });
  if (!key) body = body.replace(/\b([A-G](?:[- ](?:flat|sharp))? (?:Major|Minor))\b/i,
    (m, k) => { key = parseKey(k) || ""; return " "; });
  let num = "";
  body = body.replace(/\bNo\.\s*(\d+)/, (m, n) => { num = n; return " "; });
  let genre = "", instrument = "";
  for (const g of Object.keys(GENRES).sort((a, b) => b.length - a.length)) {
    if (new RegExp("\\b" + g + "s?\\b", "i").test(body)) { genre = GENRES[g]; body = body.replace(new RegExp("\\b" + g + "s?\\b", "i"), " "); break; }
  }
  if (/Bagatelle/i.test(body)) { genre = "小品"; body = body.replace(/Bagatelle/i, " "); }
  if (/Humoresques?/i.test(body)) { genre = "幽默曲"; body = body.replace(/Humoresques?/i, " "); }
  if (/Vocalise/i.test(body)) { genre = "练声曲"; body = body.replace(/Vocalise/i, " "); }
  if (/Prélude|Prelude/i.test(body)) { genre = "前奏曲"; body = body.replace(/Prélude|Prelude/i, " "); }
  if (/Romantic Pieces?/i.test(body)) { genre = "浪漫小品"; body = body.replace(/Romantic Pieces?/i, " "); }
  if (/\bSongs\b/i.test(body)) { genre = "歌曲"; body = body.replace(/\bSongs\b/i, " "); }
  if (/Rhapsody on a Theme of/i.test(body)) { genre = "主题狂想曲"; body = body.replace(/Rhapsody on a Theme of/i, " "); }
  let count = "";
  const cm = body.match(/^\s*(\d+)\s+/);
  if (cm && genre) { count = cm[1]; body = body.replace(/^\s*\d+\s+/, " "); }
  const foundIns = [];
  for (const ins of Object.keys(INSTRUMENTS)) {
    if (new RegExp("\\b" + ins + "\\b", "i").test(body)) { foundIns.push(INSTRUMENTS[ins]); body = body.replace(new RegExp("\\b" + ins + "\\b", "i"), " "); }
  }
  instrument = foundIns.join("与");
  if (/for Strings/i.test(body)) { instrument = "弦乐"; body = body.replace(/for Strings/i, " "); }
  body = body.replace(/\bfor\b|\band Orchestra\b|\bOrchestra\b|&/gi, " ");
  const rest = body.replace(/[,，]/g, " ").replace(/\s+/g, " ").trim();
  if (!genre && !key) return null;
  if (rest && /[A-Za-z]{3,}/.test(rest)) return null;
  const workName = rest && /[\u4e00-\u9fff]/.test(rest) ? rest : "";
  const opusStr = catalogs.map(c => c.full).join(", ");
  let alias = "";
  for (const a of ALIASES) {
    if (a.alias && opusStr.includes(a.opus) && (instrument + genre).endsWith(a.genre) && (!a.composer || !CTX_COMPOSER || CTX_COMPOSER[0] === a.composer)) { alias = a.alias; break; }
  }
  if (!alias && quotedAlias) {
    const qaZh = { "American": "美国", "Eroica": "英雄", "Pathétique": "悲怆", "Kreutzer": "克鲁采", "Moonlight": "月光", "Appassionata": "热情", "Pastoral": "田园", "Choral": "合唱", "Surprise": "惊愕", "Farewell": "告别", "Clock": "时钟", "Military": "军队", "London": "伦敦", "Paris": "巴黎", "Prague": "布拉格" }[quotedAlias];
    if (qaZh) alias = qaZh;
    else if (/[\u4e00-\u9fff]/.test(quotedAlias)) alias = quotedAlias;
  }
  let composer = prefix;
  if (!composer) {
    for (const c of catalogs) if (CATALOG_COMPOSER[c.pre]) { composer = CATALOG_COMPOSER[c.pre]; break; }
  }
  let title = (workName ? workName + " " : "") + (count ? count + "首" : "") + key + (num ? "第" + numZh(+num) : "") + instrument + genre;
  if (alias && !title.includes(alias)) title += "：" + alias;
  if (opusStr && !alias) title += ", " + opusStr;
  if (composer && !title.startsWith(composer)) title = composer + ": " + title;
  return title + movement;
}

function localizeText(text) {
  if (CTX_COMPOSER) {
    const pm = text.match(/^([^:：]{2,40})[:：]\s*(.+)$/);
    if (pm && (pm[1].includes(CTX_COMPOSER[0]) || pm[1].includes(CTX_COMPOSER[1]))) text = pm[2];
    else if (/^[A-Z][A-Za-zÀ-ÿ'’ -]{4,60}$/.test(text) && !(text in loadRevCache()) && !Object.keys(GENRES).some(g => text.includes(g)))
      unknownWorks.add(text);
  }
  let userDict = {};
  try { userDict = JSON.parse($persistentStore.read("spot-search-zh-user-dict") || "{}"); } catch (e) {}
  if (userDict[text]) return userDict[text];
  if (remoteDict && remoteDict.reverse && remoteDict.reverse[text]) return remoteDict.reverse[text];
  const cachedWork = loadRevCache()[text];
  if (cachedWork) return cachedWork;
  // 长英文散文（艺人简介）整段豁免，只做繁转简，避免个别词被替换
  if (text.length > 200 && (text.match(/[A-Za-z]/g) || []).length / text.length > 0.6)
    return toSimplified(text);
  // 复合标题按 & / ; 分段逐段处理
  if (/[&;]/.test(text) && !/^https?:/.test(text) && !/for [^&]*&/.test(text)) {
    return text.split(/\s*([&;])\s*/).map(seg =>
      (seg === "&" || seg === ";") ? " " + seg + " " : localizeText(seg)).join("");
  }
  if ((text.match(/[A-Za-z]+/g) || []).length >= 6 && !/Op\.|K\.|BWV|RV|D\.|B\.|S\.|WWV|WoO/.test(text)) {
    const w = localizeWorks(text);
    return toSimplified(w.replace(PATTERN, (m, pre, name) => { const zh = LOWER[name.toLowerCase()]; return zh && !Object.values(GENRES).includes(zh) ? pre + zh : m; }));
  }
  const grammar = localizeGrammar(text) || localizeZhTitle(text);
  if (grammar) text = grammar;
  else text = localizeWorks(text);
  // 文本里已有中文名时不替换英文名，避免歌单标题重复（Jay Chou ... 周杰伦最佳精选）
  let out = text.replace(PATTERN, (m, pre, name) => {
    const zh = LOWER[name.toLowerCase()];
    if (!zh || text.includes(zh)) return m;
    return pre + zh;
  });
  // 调性：in E-flat Major / in C-sharp Minor（大调/小调已由词典替换时处理剩余形式）
  out = out.replace(/\bin ([A-G])-flat\b/g, "降$1").replace(/\bin ([A-G])-sharp\b/g, "升$1")
           .replace(/\bin ([A-G])\b(?=\s*(大调|小调))/g, "$1");
  // 编号：No. 1 -> 第1号
  out = out.replace(/\bNos?\.\s*(\d+)/g, "第$1号");
  out = localizeBig(out);
  // 英文名+中文名混排标准化：Jolin 蔡依林 -> 蔡依林（整段恰为英文词组加中文名时）
  const mixed = out.match(/^([A-Za-z][A-Za-z.'-]{2,})\s?([\u4e00-\u9fff]{2,6})$/) || out.match(/^[\u4e00-\u9fff]{2,6}\s?[A-Za-z][A-Za-z.'-]{2,}$/);
  if (mixed) out = mixed[2] || mixed[1];
  out = out.replace(/\bSymphony No\. ?(\d+)/g, "第$1交响曲").replace(/\bSymphony (\d+)/g, "第$1交响曲"); return toSimplified(out.replace(/([\u4e00-\u9fff])\s+and\s+([\u4e00-\u9fff])/g, "$1、$2").replace(/([\u4e00-\u9fff])和([\u4e00-\u9fff]{2,4})$/g, "$1、$2"));
}

function readVarint(buf, pos) {
  let value = 0, shift = 0;
  for (;;) {
    if (pos >= buf.length) throw new Error("truncated varint");
    const byte = buf[pos++];
    value += (byte & 0x7f) * Math.pow(2, shift);
    if ((byte & 0x80) === 0) return { value, pos };
    shift += 7;
    if (shift > 63) throw new Error("varint too long");
  }
}
function writeVarint(value) {
  const out = [];
  while (value >= 0x80) { out.push((value % 0x80) | 0x80); value = Math.floor(value / 0x80); }
  out.push(value);
  return out;
}
function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
let replaced = 0;

const CONFIG = { maxProtoDepth: 12, maxFields: 60000, maxContextScan: 65536, maxUnknownQueries: 4, debug: false };
function logError(scope, e) { if (CONFIG.debug) console.log("[SpotifySearchZh] " + scope + ": " + e); }
function tryDecodeText(payload) {
  if (payload.length < 3) return null;
  try {
    const t = decoder.decode(payload);
    if (!t || ![...t].every(ch => ch >= " " || ch === "\n" || ch === "\t")) return null;
    if (!/[ \u4e00-\u9fff]/.test(t) && !/^[A-Z][A-Za-zÀ-ÿ'’.-]+$/.test(t)) return null;
    return t;
  } catch (e) { logError("decode", e); }
  return null;
}
function isProtectedText(text) {
  return /spotify:|https?:|^[A-Za-z0-9_\-+/=]{16,}$/.test(text);
}
function processLengthDelimited(payload, depth) {
  const text = tryDecodeText(payload);
  if (text !== null && !isProtectedText(text)) {
    const localized = localizeText(text);
    if (localized !== text) { replaced++; return encoder.encode(localized); }
  }
  if (payload.length > 1) {
    try { return processMessage(payload, depth + 1); }
    catch (e) { logError("nested", e); return payload; }
  }
  return payload;
}
function encodeField(no, payload) {
  return concat([
    Uint8Array.from(writeVarint(no * 8 + 2)),
    Uint8Array.from(writeVarint(payload.length)),
    payload,
  ]);
}
let fieldCount = 0;
function processMessage(buf, depth) {
  if (depth > CONFIG.maxProtoDepth) throw new Error("too deep");
  const parts = [];
  let pos = 0;
  while (pos < buf.length) {
    if (++fieldCount > CONFIG.maxFields) throw new Error("too many fields");
    const start = pos;
    const key = readVarint(buf, pos);
    const no = Math.floor(key.value / 8), wire = key.value % 8;
    if (no === 0) throw new Error("field 0");
    pos = key.pos;
    if (wire === 0) { pos = readVarint(buf, pos).pos; parts.push(buf.subarray(start, pos)); }
    else if (wire === 1) { pos += 8; if (pos > buf.length) throw new Error("truncated"); parts.push(buf.subarray(start, pos)); }
    else if (wire === 5) { pos += 4; if (pos > buf.length) throw new Error("truncated"); parts.push(buf.subarray(start, pos)); }
    else if (wire === 2) {
      const len = readVarint(buf, pos);
      const payload = buf.subarray(len.pos, len.pos + len.value);
      if (payload.length !== len.value) throw new Error("truncated field");
      pos = len.pos + len.value;
      parts.push(encodeField(no, processLengthDelimited(payload, depth)));
    } else throw new Error("wire " + wire);
  }
  if (pos !== buf.length) throw new Error("trailing bytes");
  return concat(parts);
}

try {
  const body = $response.body;
  const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
  replaced = 0; fieldCount = 0;
  const scanBytes = bytes.subarray(0, 65536);
  try { detectContext(decoder.decode(scanBytes)); } catch (e) {
    let raw = ""; for (let i = 0; i < scanBytes.length; i++) raw += String.fromCharCode(scanBytes[i]);
    detectContext(raw);
  }
  let result = {};
  // GraphQL (pathfinder) 等 JSON 响应：整段文本替换，词典边界保护 ID 与链接
  if (bytes[0] === 0x7b) {
    const text = decoder.decode(bytes);
    // 逐个字符串值替换，避免整段文本的防重复规则跨字段误判
    const walk = (v) => {
      if (typeof v === "string") return isProtectedText(v) ? v : localizeText(v);
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === "object") { for (const k of Object.keys(v)) v[k] = walk(v[k]); }
      return v;
    };
    const localized = JSON.stringify(walk(JSON.parse(text)));
    if (localized !== text) result = { body: encoder.encode(localized) };
  } else {
    const out = processMessage(bytes, 0);
    if (replaced > 0) result = { body: out };
  }
  console.log(`Spotify汉化: ${replaced} 处，未知人名 ${unknownNames.size} 个`);
  // 未知人名在线反查进缓存（最多 2 个），本次响应先按现有词典返回
  const queue = [...unknownNames, ...[...unknownWorks].slice(0, 2)];
  if (queue.length && typeof $httpClient !== "undefined") {
    fetchRevNames(queue, () => $done(result));
  } else $done(result);
} catch (e) {
  console.log(`Spotify汉化: 放行原响应 (${e})`);
  $done({});
}
