const BUILD_REQ = "015"; 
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
console.log("[SpotifySearchZh] BUILD_REQ " + BUILD_REQ);
// Spotify 搜索汉化：把中文古典乐人名/作品名在发出前换成 Spotify 曲库用的英文名。
// 接口（2026-12-23 真机抓包确认）：
//   GET *-spclient.spotify.com/searchview/v3/autocomplete?query=穆索尔斯基&locale=zh-Hans&...
//   GET *-spclient.spotify.com/searchview/v3/search?query=穆索尔斯基&query_complete=submit&...
// 查询词就在 URL 的 query 参数里，明文百分号编码，不用碰 protobuf 响应。
// 三层：本地头部词典（联想即时）→ 提交时 Wikidata 在线兜底并缓存学到的映射
// → 仍查不到的中文转拼音。拼音输入过程中的联想请求（query 是拼音碎片）不处理。
// 在线兜底只在提交搜索时触发，查询词会发给 Wikidata；失败一律放行原请求。

const DICT = ((remoteDict&&remoteDict.forward)||{} || {});

let GRAMMAR={}; try{GRAMMAR=JSON.parse($persistentStore.read("spot-search-zh-grammar-cache-v1")||"{}").grammar||{};}catch(e){}
try{$httpClient.get({url:"https://raw.githubusercontent.com/mist-whisper/SpotifySearchZh/test/dict.grammar.json",timeout:8},(err,resp,data)=>{try{const p=JSON.parse(data); if(p.grammar){$persistentStore.write(JSON.stringify(p),"spot-search-zh-grammar-cache-v1");}}catch(e){}});}catch(e){}
const CACHE_KEY = "spot-search-zh-cache-v2";
const MUSIC_DESC = /singer|composer|musician|band|rapper|pianist|violinist|conductor|songwriter|musical group|orchestra|guitarist|cellist|vocalist|musical composition|concerto|symphony|opera|album/i;

function loadCache() {
  try { return JSON.parse($persistentStore.read(CACHE_KEY) || "{}"); } catch (e) { return {}; }
}
function saveCache(cache) {
  try { $persistentStore.write(JSON.stringify(cache), CACHE_KEY); } catch (e) {}
}

function translateLocal(q, cache) {
  if (!/[\u4e00-\u9fff]/.test(q)) return q;
  const dict = Object.assign({}, cache, DICT); // 手工词典优先于在线缓存
  // 规范化匹配：泰勒斯威夫特 / 泰勒·斯威夫特 / 泰勒 斯威夫特 都命中
  const variants = [];
  for (const k of Object.keys(dict)) {
    variants.push([k, dict[k]]);
    const stripped = k.replace(/[·・\s]/g, "");
    if (stripped !== k && stripped.length >= 3) variants.push([stripped, dict[k]]);
  }
  variants.sort((a, b) => b[0].length - a[0].length);
  let out = q;
  for (const [k, v] of variants) {
    if (out.includes(k)) out = out.split(k).join(" " + v + " ");
  }
  const NUM = {"一":"1","二":"2","三":"3","四":"4","五":"5","六":"6","七":"7","八":"8","九":"9","十":"10"};
  out = out.replace(/第([一二三四五六七八九十])/g, (s, n) => " No. " + NUM[n] + " ");
  return out.replace(/\s+/g, " ").trim();
}

// 拼音表：音节:汉字串，GB2312 常用字，约 22KB
const PINYIN_DATA = (GRAMMAR.PINYIN_DATA || "");
let pinyinMap = null;
function toPinyin(text) {
  if (!pinyinMap) {
    pinyinMap = {};
    for (const part of PINYIN_DATA.split(";")) {
      const i = part.indexOf(":");
      const py = part.slice(0, i);
      for (const ch of part.slice(i + 1)) pinyinMap[ch] = py;
    }
  }
  return text.replace(/[\u4e00-\u9fff]+/g, run =>
    " " + [...run].map(ch => pinyinMap[ch] || ch).join(" ") + " "
  ).replace(/\s+/g, " ").trim();
}

function wikidataLookup(term, cb) {
  const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&limit=5"
    + "&language=zh&uselang=en&search=" + encodeURIComponent(term);
  $httpClient.get({ url, timeout: 3, headers: { "User-Agent": "SpotifySearchZh/2.0 (KelvinLab plugin)" } },
    (err, resp, data) => {
      if (err || !data) return cb(null);
      try {
        const hits = JSON.parse(data).search || [];
        for (const h of hits) {
          const label = h.label || "";
          if (!label || /[\u4e00-\u9fff]/.test(label)) continue;
          if (/discography|list of/i.test(label)) continue;
          if (!MUSIC_DESC.test(h.description || "")) continue;
          return cb(label);
        }
      } catch (e) {}
      cb(null);
    });
}

try {
  const url = $request.url;
  // diff 接口 revision 归零，逼服务器回全量，旧实体被汉化名覆盖
  if (/\/playlist\/v\d+\/list\/.*\/diff\?/.test(url)) {
    const zeroed = url.replace(/([?&]revision=)[^&]*/, "$10%2C0000000000000000000000000000000000000000");
    if (zeroed !== url) console.log("Spotify汉化: diff revision 归零");
    $done(zeroed !== url ? { url: zeroed } : {});
  } else {
  const m = url.match(/([?&]query=)([^&]*)/);
  if (!m) { $done({}); }
  else {
    const raw = decodeURIComponent(m[2].replace(/\+/g, " "));
    const cache = loadCache();
    let translated = translateLocal(raw, cache);
    const finish = () => {
      if (translated === raw) { $done({}); }
      else {
        console.log(`Spotify搜索汉化: ${raw} -> ${translated}`);
        $done({ url: url.replace(m[0], m[1] + encodeURIComponent(translated)) });
      }
    };
    const isSubmit = /\/searchview\/v\d+\/search\?/.test(url);
    const leftover = translated.match(/[\u4e00-\u9fff]{2,}/g) || [];
    if (!isSubmit || leftover.length === 0) {
      finish();
    } else {
      // 提交时在线兜底：逐个查剩余中文词，查到的进缓存，查不到的转拼音
      let pending = leftover.length;
      for (const term of leftover) {
        wikidataLookup(term, label => {
          if (label) {
            cache[term] = label;
            translated = translated.split(term).join(" " + label + " ");
          }
          if (--pending === 0) {
            saveCache(cache);
            translated = toPinyin(translated.replace(/\s+/g, " ").trim());
            finish();
          }
        });
      }
    }
  }
  }
} catch (e) {
  console.log(`Spotify搜索汉化: 放行原请求 (${e})`);
  $done({});
}
