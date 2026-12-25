const BUILD_REQ = "010"; 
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

const DICT = {
  "泰勒·斯威夫特": "Taylor Swift", "蔡珂宜": "Chloe Chua",
  // 作曲家
  "穆索尔斯基": "Mussorgsky", "柴可夫斯基": "Tchaikovsky", "拉赫玛尼诺夫": "Rachmaninoff",
  "普罗科菲耶夫": "Prokofiev", "斯特拉文斯基": "Stravinsky",
  "里姆斯基": "Rimsky-Korsakov", "鲍罗丁": "Borodin", "斯克里亚宾": "Scriabin",
  "格拉祖诺夫": "Glazunov", "哈恰图良": "Khachaturian", "卡巴列夫斯基": "Kabalevsky",
  "勃拉姆斯": "Brahms", "贝多芬": "Beethoven", "莫扎特": "Mozart", "巴赫": "Bach",
  "海顿": "Haydn", "舒伯特": "Schubert", "舒曼": "Schumann", "门德尔松": "Mendelssohn",
  "瓦格纳": "Wagner", "马勒": "Mahler", "布鲁克纳": "Bruckner", "理查施特劳斯": "Richard Strauss",
  "约翰施特劳斯": "Johann Strauss", "施特劳斯": "Strauss", "亨德尔": "Handel",
  "泰勒曼": "Telemann", "帕赫贝尔": "Pachelbel", "韦伯": "Weber", "韦伯恩": "Webern",
  "勋伯格": "Schoenberg", "贝尔格": "Berg", "欣德米特": "Hindemith", "奥尔夫": "Orff",
  "李斯特": "Liszt", "德彪西": "Debussy", "拉威尔": "Ravel",
  "福雷": "Faure", "圣桑": "Saint-Saens", "柏辽兹": "Berlioz", "比才": "Bizet",
  "古诺": "Gounod", "马斯奈": "Massenet", "弗兰克": "Franck", "萨蒂": "Satie",
  "普朗克": "Poulenc", "梅西安": "Messiaen", "布列兹": "Boulez", "吕利": "Lully",
  "拉莫": "Rameau", "库普兰": "Couperin", "德沃夏克": "Dvorak", "斯美塔那": "Smetana",
  "亚纳切克": "Janacek", "马尔蒂努": "Martinu", "西贝柳斯": "Sibelius", "格里格": "Grieg",
  "尼尔森": "Nielsen", "埃尔加": "Elgar", "沃恩威廉斯": "Vaughan Williams",
  "霍尔斯特": "Holst", "布里顿": "Britten", "沃尔顿": "Walton", "珀塞尔": "Purcell",
  "威尔第": "Verdi", "普契尼": "Puccini", "罗西尼": "Rossini", "多尼采蒂": "Donizetti",
  "贝利尼": "Bellini", "维瓦尔第": "Vivaldi", "科雷利": "Corelli", "阿尔比诺尼": "Albinoni",
  "帕格尼尼": "Paganini", "雷斯庇基": "Respighi", "阿尔贝尼斯": "Albeniz",
  "格拉纳多斯": "Granados", "法雅": "Falla", "罗德里戈": "Rodrigo", "萨拉萨蒂": "Sarasate",
  "巴托克": "Bartok", "柯达伊": "Kodaly", "李盖蒂": "Ligeti", "肖斯塔科维奇": "Shostakovich",
  "格什温": "Gershwin", "科普兰": "Copland", "巴伯": "Barber",
  "凯奇": "John Cage", "格拉斯": "Philip Glass", "赖克": "Steve Reich",
  "帕特": "Arvo Part", "古雷茨基": "Gorecki", "潘德列茨基": "Penderecki",
  "卢托斯拉夫斯基": "Lutoslawski", "肖邦": "Chopin", "帕德雷夫斯基": "Paderewski",
  "维尼亚夫斯基": "Wieniawski", "西曼诺夫斯基": "Szymanowski", "埃内斯库": "Enescu",
  "卡普莱": "Caplet", "伊贝尔": "Ibert", "米约": "Milhaud",
  "奥涅格": "Honegger", "肖松": "Chausson", "迪帕克": "Duparc", "拉洛": "Lalo",
  "维厄当": "Vieuxtemps", "伊萨伊": "Ysaye", "克莱斯勒": "Kreisler",
  // 指挥 / 演奏家
  "卡拉扬": "Karajan", "伯恩斯坦": "Bernstein", "阿巴多": "Abbado", "小泽征尔": "Seiji Ozawa",
  "夏伊": "Chailly", "蒂勒曼": "Thielemann", "拉特尔": "Rattle", "杜达梅尔": "Dudamel",
  "捷杰耶夫": "Gergiev", "穆蒂": "Muti", "巴伦博伊姆": "Barenboim", "海廷克": "Haitink",
  "杨松斯": "Jansons", "马泽尔": "Maazel", "索尔蒂": "Solti", "富特文格勒": "Furtwangler",
  "克伦佩勒": "Klemperer", "托斯卡尼尼": "Toscanini", "切利比达克": "Celibidache",
  "阿格里奇": "Argerich", "郎朗": "Lang Lang", "王羽佳": "Yuja Wang", "李云迪": "Yundi Li",
  "霍洛维茨": "Horowitz", "鲁宾斯坦": "Rubinstein", "基辛": "Kissin", "齐默尔曼": "Zimerman",
  "波利尼": "Pollini", "席夫": "Andras Schiff", "布伦德尔": "Brendel", "古尔德": "Glenn Gould",
  "里赫特": "Richter", "吉列尔斯": "Gilels", "索科洛夫": "Sokolov", "特里福诺夫": "Trifonov",
  "穆特": "Anne-Sophie Mutter", "哈恩": "Hilary Hahn", "帕尔曼": "Perlman",
  "海菲茨": "Heifetz", "奥伊斯特拉赫": "Oistrakh", "梅纽因": "Menuhin", "斯特恩": "Isaac Stern",
  "文格洛夫": "Vengerov", "卡瓦科斯": "Kavakos", "哈德利希": "Hadelich",
  "马友友": "Yo-Yo Ma", "罗斯特罗波维奇": "Rostropovich", "杜普蕾": "Du Pre",
  "卡萨尔斯": "Casals", "富尼埃": "Fournier", "米沙麦斯基": "Mischa Maisky",
  "帕瓦罗蒂": "Pavarotti", "多明戈": "Placido Domingo", "卡雷拉斯": "Carreras",
  "卡拉斯": "Maria Callas", "弗莱明": "Renee Fleming", "内特雷布科": "Netrebko",
  "巴托莉": "Bartoli", "菲舍尔迪斯考": "Fischer-Dieskau",
  // 乐团
  "柏林爱乐": "Berliner Philharmoniker", "维也纳爱乐": "Wiener Philharmoniker",
  "莱比锡布商大厦": "Gewandhausorchester Leipzig", "德累斯顿国家管弦乐团": "Staatskapelle Dresden",
  "阿姆斯特丹皇家音乐厅": "Royal Concertgebouw Orchestra", "伦敦交响乐团": "London Symphony Orchestra",
  "纽约爱乐": "New York Philharmonic", "芝加哥交响乐团": "Chicago Symphony Orchestra",
  "波士顿交响乐团": "Boston Symphony Orchestra", "克利夫兰管弦乐团": "Cleveland Orchestra",
  "费城管弦乐团": "Philadelphia Orchestra", "洛杉矶爱乐": "Los Angeles Philharmonic",
  "圣彼得堡爱乐": "St Petersburg Philharmonic", "马林斯基": "Mariinsky",
  "上海交响乐团": "Shanghai Symphony Orchestra", "新加坡交响乐团": "Singapore Symphony Orchestra",
  "启蒙时代管弦乐团": "Orchestra of the Age of Enlightenment",
  // 常见作品
  "图画展览会": "Pictures at an Exhibition", "荒山之夜": "Night on Bald Mountain",
  "天鹅湖": "Swan Lake", "睡美人": "Sleeping Beauty", "胡桃夹子": "Nutcracker",
  "自新世界": "New World Symphony", "田园交响曲": "Pastoral Symphony",
  "英雄交响曲": "Eroica", "命运交响曲": "Symphony No. 5 Beethoven",
  "合唱交响曲": "Symphony No. 9 Beethoven", "月光奏鸣曲": "Moonlight Sonata",
  "悲怆奏鸣曲": "Pathetique Sonata", "热情奏鸣曲": "Appassionata",
  "春之祭": "Rite of Spring", "火鸟": "Firebird", "彼得鲁什卡": "Petrushka",
  "牧神午后": "Prelude to the Afternoon of a Faun", "大海": "La Mer Debussy",
  "波莱罗": "Bolero Ravel", "悼念公主的帕凡舞曲": "Pavane pour une infante defunte",
  "达芙妮与克洛埃": "Daphnis et Chloe", "西班牙狂想曲": "Rhapsodie espagnole",
  "蓝色狂想曲": "Rhapsody in Blue", "一个美国人在巴黎": "An American in Paris",
  "行星组曲": "The Planets Holst", "四季": "Four Seasons Vivaldi",
  "哥德堡变奏曲": "Goldberg Variations", "平均律": "Well-Tempered Clavier",
  "马太受难曲": "St Matthew Passion", "弥赛亚": "Messiah Handel",
  "安魂曲": "Requiem", "茶花女": "La Traviata", "卡门": "Carmen Bizet",
  "图兰朵": "Turandot", "托斯卡": "Tosca", "蝴蝶夫人": "Madama Butterfly",
  "魔笛": "Die Zauberflote", "费加罗的婚礼": "Le Nozze di Figaro",
  "唐璜": "Don Giovanni", "玫瑰骑士": "Der Rosenkavalier",
  "查拉图斯特拉如是说": "Also sprach Zarathustra", "唐吉诃德": "Don Quixote Strauss",
  "阿尔卑斯交响曲": "Alpine Symphony", "大地之歌": "Das Lied von der Erde",
  "巨人交响曲": "Mahler Symphony No. 1", "复活交响曲": "Mahler Symphony No. 2",
  "悲剧序曲": "Tragic Overture Brahms", "大学庆典序曲": "Academic Festival Overture",
  "匈牙利舞曲": "Hungarian Dances Brahms", "斯拉夫舞曲": "Slavonic Dances Dvorak",
  "我的祖国": "Ma Vlast Smetana", "沃尔塔瓦河": "Vltava Smetana",
  "芬兰颂": "Finlandia Sibelius", "佩尔金特": "Peer Gynt Grieg",
  "舍赫拉查达": "Scheherazade Rimsky-Korsakov", "波罗维茨舞曲": "Polovtsian Dances",
  "1812序曲": "1812 Overture", "罗密欧与朱丽叶": "Romeo and Juliet Tchaikovsky",
  "悲怆交响曲": "Pathetique Symphony Tchaikovsky", "小星星变奏曲": "Twinkle Twinkle Little Star Mozart variations",
  // 流行乐头部
  "比伯": "Justin Bieber",
  "蕾哈娜": "Rihanna",
  "碧昂丝": "Beyonce", "阿黛尔": "Adele", "酷玩乐队": "Coldplay",
  "梦龙乐队": "Imagine Dragons", "魔力红": "Maroon 5", "共和时代": "OneRepublic",
  "林肯公园": "Linkin Park", "电台司令": "Radiohead", "披头士": "The Beatles",
  "皇后乐队": "Queen", "滚石乐队": "The Rolling Stones", "迈克尔杰克逊": "Michael Jackson",
  "鲍勃迪伦": "Bob Dylan", "大卫鲍伊": "David Bowie",
  "防弹少年团": "BTS", "少女时代": "Girls' Generation", "权志龙": "G-Dragon",
  "李知恩": "IU", "宇多田光": "Hikaru Utada", "米津玄师": "Kenshi Yonezu",
  "坂本龙一": "Ryuichi Sakamoto", "久石让": "Joe Hisaishi",
  "周杰伦": "Jay Chou", "陈奕迅": "Eason Chan", "邓紫棋": "G.E.M.",
  "林俊杰": "JJ Lin", "蔡依林": "Jolin Tsai", "孙燕姿": "Stefanie Sun",
  "张学友": "Jacky Cheung", "刘德华": "Andy Lau", "王菲": "Faye Wong",
  "陶喆": "David Tao", "方大同": "Khalil Fong", "五月天": "Mayday",
  // 通用体裁词
  "钢琴协奏曲": "Piano Concerto", "小提琴协奏曲": "Violin Concerto",
  "大提琴协奏曲": "Cello Concerto", "交响曲": "Symphony", "奏鸣曲": "Sonata",
  "弦乐四重奏": "String Quartet", "钢琴三重奏": "Piano Trio", "序曲": "Overture",
  "组曲": "Suite", "变奏曲": "Variations", "夜曲": "Nocturne", "练习曲": "Etudes",
  "前奏曲": "Preludes", "赋格": "Fugue", "狂想曲": "Rhapsody", "谐谑曲": "Scherzo",
  "间奏曲": "Intermezzo", "随想曲": "Capriccio", "回旋曲": "Rondo",
  "小夜曲": "Serenade", "嬉游曲": "Divertimento", "芭蕾": "Ballet", "歌剧": "Opera",
};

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
const PINYIN_DATA = "a:啊嗄锕阿;ai:哀哎唉嗌嗳埃嫒挨捱暧爱瑷癌皑矮砹碍艾蔼锿隘霭;an:俺埯安岸庵按揞暗案桉氨犴胺谙铵鞍鹌黯;ang:昂盎肮;ao:傲凹嗷坳奥媪岙廒懊拗敖澳熬獒翱聱螯袄遨鏊鏖骜鳌;ba:八叭吧坝岜巴扒把拔捌灞爸疤笆粑罢耙芭茇菝跋钯霸靶魃鲅;bai:佰拜捭掰摆擘柏白百稗败;ban:伴办半坂扮扳拌搬斑板版班瓣瘢癍绊舨般钣阪颁;bang:傍帮梆棒榜浜磅绑膀蒡蚌谤邦镑;bao:保勹包堡孢宝报抱暴煲爆胞苞葆薄褒褓豹趵雹饱鲍鸨龅;bei:倍北卑呗备孛悖悲惫杯焙狈碑碚背蓓被褙贝辈邶鐾钡陂鞴鹎;ben:坌奔本畚笨苯贲锛;beng:嘣崩泵甏甭绷蹦迸;bi:俾匕吡哔壁妣婢嬖币庇庳弊弼彼必愎敝比毕毖毙滗濞狴璧畀痹碧秕笔筚箅篦臂舭荜荸萆蓖蔽薜裨襞跸逼避鄙铋闭陛髀鼻;bian:便匾卞变弁忭扁汴煸砭碥窆笾缏编苄蝙褊贬辨辩辫边遍鞭鳊;biao:婊彪杓标灬瘭膘表裱镖镳飑飙飚骠髟鳔;bie:别憋瘪蹩鳖;bin:傧宾彬摈斌槟殡滨濒玢缤膑豳镔髌鬓;bing:丙兵冫冰并摒柄炳病禀秉邴饼;bo:亳伯剥勃博卜啵帛拨搏播檗波渤玻礴箔簸脖膊舶菠跛踣钵钹铂饽驳鹁;bu:不卟哺埠布怖捕晡步瓿簿补逋部醭钚钸;ca:嚓擦礤;cai:彩才材猜睬菜蔡裁财踩采;can:参孱惨惭掺残灿璨粲蚕餐骖黪;cang:仓伧沧舱苍藏;cao:嘈操曹槽漕糙艚艹草螬;ce:侧册厕恻测策;cen:岑涔;ceng:噌层曾蹭;cha:叉姹察岔差插搽杈查槎檫汊猹碴茬茶衩诧锸镲馇;chai:侪拆柴瘥虿豺钗;chan:产冁婵廛忏搀潺澶禅缠羼蒇蝉蟾觇谄谗躔铲镡阐颤馋骣;chang:伥倡偿厂唱场娼嫦尝常徜怅惝敞昌昶氅猖畅肠苌菖阊鬯鲳;chao:吵嘲巢怊抄晁朝潮炒焯耖超钞;che:坼屮彻扯掣撤澈砗车;chen:嗔宸尘忱抻晨榇沉琛碜臣衬谌谶趁辰郴陈龀;cheng:丞乘呈城埕塍惩成承撑晟枨柽橙澄瞠秤称程蛏裎诚逞酲铖骋;chi:侈傺叱吃哧啻嗤坻墀媸尺弛彳持敕斥池炽痴瘛眵笞篪翅耻茌蚩螭褫赤踟迟饬驰魑鸱齿;chong:充冲宠崇忡憧舂艟茺虫铳;chou:丑仇俦帱惆愁抽畴瘳瞅稠筹绸臭踌酬雠;chu:亍储出刍初厨处怵憷搐杵楚楮樗橱滁畜矗础绌蜍褚触蹰躇锄除雏黜;chuai:啜嘬揣搋膪踹;chuan:串传喘巛川椽氚穿舛舡船遄钏;chuang:创幢床怆疮窗闯;chui:吹垂捶棰椎槌炊锤陲;chun:唇春椿淳纯莼蝽蠢醇鹑;chuo:戳绰踔辍辶龊;ci:伺刺呲慈次此瓷疵磁祠糍茈茨词赐辞雌鹚;cong:丛从匆囱枞淙琮璁聪苁葱骢;cou:凑腠辏;cu:促徂殂猝簇粗蔟蹙蹴酢醋;cuan:撺汆爨窜篡蹿镩;cui:催啐崔悴摧榱毳淬璀瘁粹翠脆萃;cun:存寸忖村皴;cuo:厝嵯挫措搓撮痤矬磋脞蹉锉错鹾;da:哒嗒大妲怛打搭沓瘩笪答耷褡达靼鞑;dai:代傣呆呔埭岱带待怠戴歹殆玳甙绐袋贷迨逮骀黛;dan:丹但儋单啖弹惮担掸旦殚氮淡澹疸瘅眈箪耽聃胆萏蛋诞赕郸;dang:党凼宕当挡档砀荡菪裆谠铛;dao:倒刀刂到叨导岛忉悼捣氘焘盗祷稻纛蹈道;de:得德的锝;deng:凳噔嶝戥灯登瞪磴等簦蹬邓镫;di:低嘀地堤娣嫡帝底弟抵敌柢棣氐涤滴狄睇砥碲笛第籴缔羝翟荻蒂觌诋谛迪递邸镝骶;dian:佃典坫垫奠巅店惦掂殿淀滇点玷电甸癜癫碘簟踮钿阽靛颠;diao:凋刁叼吊掉碉调貂钓铞铫雕鲷;die:叠喋嗲垤堞揲爹牒瓞碟耋蝶谍跌蹀迭鲽;ding:丁仃叮啶定玎疔盯碇耵腚订酊钉铤锭顶鼎;diu:丢铥;dong:东侗冬冻动咚垌岽峒恫懂栋氡洞硐胨胴董鸫;dou:兜抖斗痘窦篼蔸蚪豆逗都陡;du:嘟堵妒度杜椟毒渎渡牍犊独督睹碡笃肚芏蠹读赌镀髑黩;duan:断椴段煅短端簖缎锻;dui:兑堆对怼憝碓镦队;dun:吨囤墩敦沌炖盹盾砘礅趸蹲遁钝顿;duo:剁咄哆哚垛堕多夺惰掇朵柁缍舵裰跺踱躲铎;e:俄厄呃噩垩娥婀屙峨恶愕扼腭苊莪萼蛾讹谔轭遏鄂锇锷阏颚额饿鳄鹅鹗;ei:诶;en:恩摁蒽;er:二佴儿尔洱珥而耳贰迩铒饵鲕鸸;fa:乏伐发垡法珐砝筏罚阀;fan:凡反帆幡梵樊泛烦燔犯畈番矾繁翻范蕃藩蘩贩蹯返钒饭;fang:仿匚坊妨房放方枋纺肪舫芳访邡钫防鲂;fei:匪吠啡妃废悱扉斐榧沸淝狒痱篚绯翡肥肺腓芾菲蜚诽费镄霏非飞鲱;fen:份偾分吩坟奋忿愤棼氛汾瀵焚粉粪纷芬酚鲼鼢;feng:丰俸冯凤唪奉封峰枫沣烽疯砜缝葑蜂讽逢酆锋风;fou:否缶;fu:付伏佛俘俯傅凫副匐呋咐复夫妇孚孵富幅幞府弗怫扶抚拂拊敷斧服桴氟浮涪滏父甫砩祓福稃符绂绋缚罘肤腐腑腹艴芙苻茯莩菔蚨蜉蝠蝮袱覆讣负赋赙赴趺跗辅辐郛釜阜阝附馥驸鲋鳆麸黻黼;ga:伽呷嘎噶尕尜尬旮钆;gai:丐垓戤改概溉盖该赅钙陔;gan:坩尴干感擀敢旰杆柑橄泔淦澉甘疳矸秆竿绀肝苷赣赶酐;gang:冈刚岗戆杠港筻纲缸罡肛钢;gao:告搞杲槁槔皋睾稿篙糕缟羔膏藁诰郜锆镐高;ge:个仡割各咯哥哿嗝圪塥戈搁搿格歌疙硌纥胳膈舸葛虼袼铬镉阁隔革骼鬲鸽;gei:给;gen:亘哏根艮茛跟;geng:哽埂庚更梗绠羹耕耿赓鲠;gong:供公共功宫工巩廾弓恭拱攻汞珙肱蚣觥贡躬龚;gou:佝勾垢够媾岣彀构枸沟狗笱篝缑苟觏诟购遘钩鞲;gu:估古呱咕嘏固姑孤崮故梏毂汩沽牯牿痼瞽箍罟股臌菇菰蛄蛊觚诂谷轱辜酤钴锢雇顾骨鲴鸪鹄鹘鼓;gua:刮剐卦寡挂栝瓜聒胍褂诖鸹;guai:乖怪拐掴;guan:倌关冠官惯掼棺涫灌盥管罐莞观贯馆鳏鹳;guang:光咣广桄犷胱逛;gui:傀刽刿匦圭妫宄庋归晷柜桂桧瑰癸皈硅簋规诡贵跪轨闺鬼鲑鳜龟;gun:丨棍滚磙绲衮辊鲧;guo:呙国埚崞帼果椁猓虢蜾蝈裹过郭锅馘;ha:哈蛤铪;hai:亥嗨孩害氦海胲还醢骇骸;han:函含喊寒悍憨憾捍撖撼旱晗汉汗涵瀚焊焓罕翰菡蚶邗邯酣阚韩顸颔鼾;hang:夯杭沆珩绗航颃;hao:号嗥嚆嚎壕好昊毫浩濠灏皓耗蒿薅蚝豪貉郝颢;he:何劾合呵和喝嗬壑曷核河涸盍盒禾翮荷菏蚵褐诃贺赫阂阖颌鹤;hei:嘿黑;hen:很恨狠痕;heng:亨哼恒桁横蘅衡;hong:哄宏弘泓洪烘红荭蕻薨虹訇讧轰闳鸿黉;hou:侯候厚后吼喉堠後猴瘊篌糇逅骺鲎;hu:乎互冱呼唬唿囫壶岵弧忽怙惚户戽扈护斛槲沪浒湖滹烀煳狐猢琥瑚瓠祜笏糊胡葫虍虎蝴觳轷醐鹕鹱;hua:划化华哗桦滑猾画花话铧骅;huai:坏徊怀槐淮踝;huan:唤圜奂宦寰幻患换擐桓欢洹浣涣漶焕獾环痪缓缳萑豢逭郇锾鬟鲩;huang:凰幌徨恍惶慌晃湟潢煌璜癀皇磺篁簧肓荒蝗蟥谎遑隍鳇黄;hui:会卉咴哕喙回彗徽恚恢悔惠慧挥晖晦毁汇洄浍灰烩珲秽绘缋茴荟蕙虺蛔蟪讳诙诲贿辉隳麾;hun:婚昏浑混溷荤诨阍馄魂;huo:伙劐嚯夥惑或攉活火砉祸耠获藿蠖豁货钬锪镬霍;ji:丌乩亟伎佶偈冀几击剂剞即及叽吉咭哜唧圾基墼妓姬嫉季寂寄屐岌嵇嵴己彐忌急悸戟戢技挤掎既暨机极棘楫殛汲洎济激犄玑畸畿疾瘠矶祭积稷稽笄笈箕籍级纪继绩缉羁肌脊芨芰荠蒺蓟蕺藉虮觊计讥记诘赍跻跽辑迹际集霁饥骥髻鲚鲫鸡麂齑;jia:价佳假加嘉夹嫁家岬恝戛架枷浃珈甲痂瘕稼笳胛茄荚葭蛱袈袷贾跏迦郏钾铗镓颊驾;jian:件俭健僭兼减剑剪囝坚奸尖建戋戬拣捡搛枧柬检楗歼毽涧渐湔溅煎牮犍监睑硷碱笕笺简箭缄缣翦肩腱舰艰茧荐菅蒹裥见謇谏谫贱趼践踺蹇鉴锏键间鞯饯鲣鹣;jiang:僵匠奖姜将桨江洚浆犟疆礓糨绛缰耩茳蒋讲豇酱降;jiao:交佼侥僬剿叫噍姣娇峤徼挢搅教敫椒浇湫焦狡皎矫礁窖绞缴胶脚艽茭蕉蛟角跤轿较郊酵醮铰饺骄鲛鹪;jie:介借劫卩喈嗟姐婕孑届戒截拮捷接揭杰桀洁界疖疥皆睫碣秸竭结羯节芥蚧街解讦诫阶颉骱鲒;jin:仅今劲卺噤堇妗尽巾廑斤晋槿津浸烬瑾矜禁筋紧缙荩衿襟觐谨赆近进金钅锦靳馑;jing:井京儆兢净刭境婧弪径惊憬敬旌景晶泾獍痉睛竞竟粳精经肼胫腈茎荆菁警迳镜阱靓靖静颈鲸;jiong:冂扃炅炯窘迥;jiu:久九僦厩咎啾就揪救旧柩桕灸玖疚究纠臼舅赳酒阄韭鬏鸠鹫;ju:举俱倨具剧句咀局居屦巨惧拒拘据掬桔椐榉榘橘沮炬犋狙琚疽矩窭聚苣苴莒菊菹裾讵趄距踞踽遽醵钜锔锯雎鞠鞫飓驹龃;juan:倦卷娟捐桊涓狷眷绢蠲鄄锩镌隽鹃;jue:倔决劂厥噘噱嚼孓崛抉掘撅攫桷橛爝爵獗珏矍绝蕨觉觖诀谲蹶镢;jun:俊军君均峻捃浚皲竣菌郡钧骏麇;ka:佧卡咔咖喀胩;kai:凯剀垲开忾恺慨揩楷蒈铠锎锴;kan:侃刊勘坎堪戡槛看瞰砍莰龛;kang:亢伉康慷扛抗炕糠钪闶;kao:尻拷栲烤犒考铐靠;ke:克刻可咳嗑坷壳客岢恪柯棵氪渴溘珂疴瞌磕科稞窠缂苛蝌课轲钶锞颏颗骒髁;ken:啃垦恳肯裉龈;keng:吭坑铿;kong:倥孔崆恐控空箜;kou:口叩寇扣抠眍筘芤蔻;ku:刳哭喾堀库枯窟绔苦裤酷骷;kua:侉垮夸挎胯跨;kuai:侩哙块快狯筷脍蒯郐;kuan:宽款髋;kuang:况匡哐圹夼旷框狂眶矿筐纩诓诳贶邝;kui:亏匮喟喹夔奎岿悝愦愧揆暌溃盔睽窥篑聩葵蒉蝰跬逵隗馈馗魁;kun:困坤悃捆昆琨醌锟阃髡鲲;kuo:廓扩括蛞阔;la:剌啦喇垃拉旯瘌砬腊蜡辣邋;lai:崃徕来涞濑癞睐籁莱赉赖铼;lan:兰婪岚懒拦揽斓栏榄滥漤澜烂篮缆罱蓝褴览谰镧阑;lang:啷廊朗榔浪狼琅稂莨蒗螂郎锒阆;lao:佬劳唠姥崂捞栳涝潦烙牢痨老耢酪醪铑铹;le:乐了仂叻泐肋鳓;lei:儡勒嘞垒嫘擂檑泪磊类累缧羸耒蕾诔酹镭雷;leng:冷塄愣棱楞;li:丽例俐俚俪傈利力励历厉厘吏呖哩唳喱坜娌嫠戾李枥栎栗梨沥溧漓澧犁狸猁理璃疠疬痢砺砾礼离立笠篥篱粒粝缡罹苈荔莅莉蓠藜蛎蜊蠡詈跞轹逦郦醴里锂隶雳骊鲡鲤鳢鹂黎黧;lia:俩;lian:奁帘廉怜恋敛楝殓涟潋濂炼琏练联脸臁莲蔹蠊裢裣连链镰鲢;liang:两亮凉墚晾梁椋粮粱良谅踉辆量魉;liao:僚嘹寥寮尥廖撂撩料燎獠疗缭聊蓼辽钌镣鹩;lie:冽列劣咧埒捩洌烈猎裂趔躐鬣;lin:临凛吝啉嶙廪懔拎林檩淋琳瞵磷粼膦蔺赁躏辚遴邻霖鳞麟;ling:令伶凌另呤囹岭柃棂泠灵玲瓴绫羚翎聆苓菱蛉酃铃陵零领鲮龄;liu:六刘旒柳榴流浏溜熘琉留瘤硫绺遛鎏锍镏馏骝鹨;long:咙垄垅拢栊泷珑癃砻窿笼聋胧茏陇隆龙;lou:偻喽娄嵝搂楼漏瘘篓耧蒌蝼镂陋髅;lu:卢卤噜垆庐录戮掳撸栌橹氇泸渌漉潞炉璐碌禄簏胪舻芦虏赂路轳辂辘逯镥陆露颅鲁鲈鸬鹭鹿麓;luan:乱卵娈孪峦挛栾滦脔銮鸾;lun:仑伦囵抡沦纶论轮;luo:倮摞椤泺洛漯猡珞瘰箩络罗脶荦萝落螺蠃裸逻锣镙雒骆骡;lv:侣吕屡履律捋旅榈氯滤率稆绿缕膂虑褛铝闾驴;lve:掠略锊;ma:吗唛嘛妈嬷杩犸玛码蚂蟆马骂麻;mai:买劢卖埋脉荬迈霾麦;man:墁幔慢曼满漫熳瞒缦蔓蛮螨谩镘鞔颟馒鳗;mang:忙氓漭盲硭芒茫莽蟒邙;mao:冒卯峁帽懋旄昴毛泖牦猫瑁瞀矛耄茂茅茆蝥蟊袤貌贸铆锚髦;me:么;mei:妹媒媚寐嵋昧枚梅楣每没浼湄煤猸玫眉美莓袂酶镁镅霉魅鹛;men:们懑扪焖钔门闷;meng:勐孟懵朦梦檬猛甍盟瞢礞艋艨萌蒙虻蜢蠓锰;mi:冖咪嘧宓密幂弥弭敉汨泌猕眯祢秘米糜糸縻脒芈蘼蜜觅谜谧迷醚靡麋;mian:免冕勉娩宀棉沔渑湎眄眠绵缅腼面;miao:喵妙庙描杪淼渺眇瞄秒缈苗藐邈鹋;mie:乜咩灭篾蔑蠛;min:岷悯愍抿敏民泯珉皿缗苠闵闽鳘黾;ming:冥名命明暝溟瞑茗螟酩铭鸣;miu:谬;mo:墨嫫寞抹摩摸摹末模殁沫漠瘼磨秣耱膜茉莫蓦蘑谟貊貘镆陌馍魔麽默;mou:侔哞某牟眸缪蛑谋鍪;mu:亩仫募坶墓姆幕慕拇暮木母毪沐牡牧目睦穆苜钼;n:嗯;na:呐哪娜拿捺纳肭衲那钠镎;nai:乃奈奶柰氖耐艿萘鼐;nan:南喃囡楠男腩蝻赧难;nang:囊囔攮曩馕;nao:呶垴孬恼挠淖猱瑙硇脑蛲铙闹;ne:呢疒讷;nei:内馁;nen:嫩恁;neng:能;ni:伲你倪匿坭妮尼怩拟旎昵泥溺猊睨腻逆铌霓鲵;nian:埝年廿念拈捻撵碾蔫辇辗鲇鲶黏;niang:娘酿;niao:嬲尿脲茑袅鸟;nie:啮嗫孽捏涅聂臬蘖蹑镊镍陧颞;nin:您;ning:佞凝咛宁拧柠泞狞甯聍;niu:妞忸扭牛狃纽钮;nong:侬农哝弄浓脓;nou:耨;nu:努奴孥弩怒胬驽;nuan:暖;nuo:傩喏懦挪搦糯诺锘;nv:女恧衄钕;nve:疟虐;o:哦喔噢;ou:偶呕怄欧殴沤瓯耦藕讴鸥;pa:啪帕怕杷爬琶筢葩趴;pai:俳哌徘拍排派湃牌蒎;pan:判叛拚攀泮潘爿畔盘盼磐蟠袢襻蹒;pang:乓庞彷旁滂耪胖螃逄;pao:刨匏咆庖抛泡炮狍疱脬袍跑;pei:佩呸培帔旆沛胚裴赔辔配醅锫陪霈;pen:喷湓盆;peng:嘭堋彭怦抨捧朋棚澎烹砰硼碰篷膨蓬蟛鹏;pi:丕仳僻劈匹啤噼圮坯埤媲屁庀批披擗枇毗淠琵甓疋疲痞癖皮睥砒纰罴脾芘蚍蜱譬貔辟邳郫铍陴霹鼙;pian:偏片犏篇翩胼谝蹁骈骗;piao:剽嘌嫖殍漂瓢瞟票缥螵飘;pie:丿撇氕瞥苤;pin:品姘嫔拼榀牝聘贫频颦;ping:乒俜凭坪娉屏平枰瓶苹萍评鲆;po:叵坡婆泊泼珀皤破笸粕迫鄱钋钷颇魄;pou:剖掊裒;pu:仆匍噗圃埔扑攴攵普曝朴氆浦溥濮瀑璞脯莆菩葡蒲谱蹼铺镤镨;qi:七乞亓企俟其凄启嘁器圻奇契妻屺岂岐崎弃憩戚旗期杞柒栖桤棋槭欺歧气汔汽沏泣淇漆琦琪畦砌碛祁祈祺綦綮绮耆脐芑芪萁萋葺蕲蛴蜞讫起蹊迄颀骐骑鳍麒齐;qia:恰掐洽葜髂;qian:乾仟佥倩凵前千堑岍嵌悭愆慊扦掮搴椠欠歉浅潜牵签箝缱肷芊芡茜虔褰谦谴迁遣钎钤钱钳铅阡骞黔;qiang:丬呛墙嫱强戕戗抢枪樯炝羌羟腔蔷蜣襁跄锖锵镪;qiao:乔侨俏劁峭巧悄愀憔撬敲桥樵橇瞧硗窍缲翘荞诮谯跷锹鞒鞘;qie:且切妾怯惬挈窃箧郄锲;qin:亲侵勤吣嗪噙寝揿擒檎沁溱琴禽秦芩芹螓衾钦锓;qing:倾卿圊庆情擎晴檠氢氰清磬箐罄苘蜻謦请轻青顷鲭黥;qiong:琼穷穹筇芎茕蛩跫邛銎;qiu:丘俅囚巯楸求泅犰球秋糗虬蚯蝤裘赇逑遒邱酋鳅鼽;qu:劬区去取娶屈岖曲朐氍渠璩癯瞿磲祛蕖蘧蛆蛐蠼衢觑诎趋趣躯阒驱鸲麴黢龋;quan:全券劝圈悛拳权泉犬犭畎痊筌绻荃蜷诠辁醛铨颧鬈;que:却悫榷炔瘸确缺阕阙雀鹊;qun:群裙逡;ran:冉染然燃苒蚺髯;rang:嚷壤攘瓤禳穰让;rao:娆扰桡绕荛饶;re:惹热;ren:人亻仁仞任刃壬妊忍稔纫荏葚衽认轫韧饪;reng:仍扔;ri:日;rong:冗容嵘戎榕溶熔狨绒肜茸荣蓉蝾融;rou:揉柔糅肉蹂鞣;ru:乳儒入嚅如孺汝洳溽濡缛茹蓐薷蠕褥襦辱铷颥;ruan:朊软阮;rui:枘瑞睿芮蕊蕤蚋锐;run:润闰;ruo:偌弱箬若;sa:仨卅挲撒洒脎萨飒;sai:噻塞腮赛鳃;san:三伞叁散毵糁馓;sang:丧嗓搡桑磉颡;sao:埽嫂扫搔瘙缫臊骚鳋;se:啬涩瑟穑色铯;sen:森;seng:僧;sha:傻刹厦唼啥杀歃沙煞痧砂纱莎裟铩霎鲨;shai:晒筛酾;shan:删剡善埏姗嬗山彡扇擅杉汕潸煽珊疝缮膳膻舢芟苫蟮衫讪赡跚鄯钐闪陕骟鳝;shang:上伤商垧墒尚晌殇熵绱裳觞赏;shao:劭勺哨少捎梢潲烧稍筲绍艄芍苕蛸邵韶;she:佘厍奢射慑摄歙涉滠猞畲社舌舍蛇设赊赦麝;shen:什伸呻哂娠婶审慎椹沈深渖渗甚申矧砷神绅肾胂莘蜃诜谂身;sheng:剩升圣声嵊牲生甥盛省眚笙绳胜;shi:世事仕似使侍势匙十史嗜噬埘士失始实室尸屎市师式弑恃拭拾施时是柿氏湿炻狮矢石示礻筮舐莳蓍虱蚀螫视誓识试诗谥豉豕贳轼适逝释铈食饣饰驶鲥鲺;shou:兽受售守寿手扌授收狩瘦绶艏首;shu:书倏叔塾墅姝孰属庶恕戍抒摅数暑曙术束枢树梳殊殳毹沭淑漱澍熟疏秫竖纾署腧舒菽蔬薯蜀赎输述黍鼠;shua:刷唰耍;shuai:帅摔甩蟀衰;shuan:拴栓涮闩;shuang:双孀爽霜;shui:水氵睡税谁;shun:吮瞬舜顺;shuo:妁搠朔槊烁硕蒴说铄;si:丝兕厮厶司咝嗣嘶四姒寺巳思撕斯死汜泗澌祀私笥纟缌耜肆蛳锶饲驷鸶;song:凇宋崧嵩忪怂悚松淞竦耸菘讼诵送颂;sou:叟嗖嗽嗾搜擞溲瞍艘薮螋锼飕馊;su:俗僳嗉塑夙宿愫涑溯稣簌粟素肃苏蔌觫诉谡速酥;suan:狻算蒜酸;sui:岁濉燧眭睢碎祟穗绥荽虽谇遂邃隋随隧髓;sun:孙损榫狲笋荪隼飧;suo:唆唢嗍嗦娑所桫梭琐睃索缩羧蓑锁;ta:他塌塔她它挞榻溻獭趿踏蹋遢铊闼鳎;tai:台太态抬汰泰炱肽胎苔薹跆邰酞钛鲐;tan:叹坍坛坦忐探摊昙檀毯滩潭炭痰瘫碳袒覃谈谭贪郯钽锬;tang:倘傥唐堂塘帑搪棠樘汤淌溏烫瑭糖羰耥膛螗螳趟躺醣铴镗饧;tao:啕套掏桃洮涛淘滔绦萄讨逃陶韬饕鼗;te:忑忒慝特铽;teng:滕疼腾藤誊;ti:体倜剃剔啼嚏屉悌惕提替梯涕绨缇荑裼踢蹄逖醍锑题鹈;tian:填天忝恬掭殄添甜田畋腆舔阗;tiao:佻挑条眺祧窕笤粜蜩跳迢髫鲦龆;tie:帖萜贴铁餮;ting:亭停厅听婷庭廷挺梃汀烃町艇莛葶蜓霆;tong:仝佟僮同嗵彤恸捅桐桶潼痛瞳砼童筒统茼通酮铜;tou:亠偷头投透钭骰;tu:兔凸吐图土堍屠徒涂秃突荼菟途酴钍;tuan:团彖抟湍疃;tui:推煺腿蜕褪退颓;tun:吞屯暾氽臀豚饨;tuo:乇佗唾坨妥庹托拓拖柝椭橐沱沲砣箨脱跎酡陀驮驼鸵鼍;wa:佤哇娃娲挖洼瓦腽蛙袜;wai:外崴歪;wan:万丸剜婉完宛弯惋挽晚湾烷玩琬畹皖碗纨绾脘腕芄菀蜿豌顽;wang:亡妄往忘惘旺望枉汪王网罔辋魍;wei:为伟伪位偎卫危味唯喂囗围圩委威娓尉尾嵬巍帏帷微惟慰未桅沩洧涠渭潍炜煨猥猬玮畏痿纬维胃艉苇萎葳蔚薇诿谓軎违逶闱隈韦韪魏鲔;wen:刎吻文汶温玟璺瘟稳紊纹蚊问闻阌雯;weng:嗡瓮翁蓊蕹;wo:倭卧幄我挝握斡沃涡渥硪窝肟莴蜗龌;wu:乌五仵伍侮兀务勿午吴吾呒呜唔圬坞妩婺寤屋巫庑忤怃悟戊捂无晤杌梧武毋污浯焐物牾痦舞芜芴蜈诬误迕邬鋈钨阢雾骛鹉鹜鼯;xi:习僖兮吸唏喜嘻夕奚媳嬉屣希席徙息悉惜戏昔晰曦析樨檄欷汐洗浠淅溪烯熄熙熹牺犀玺皙矽硒禊禧稀穸粞系细羲翕膝舄舾菥葸蓰蜥螅蟋袭西觋郗醯铣锡阋隙隰饩鼷;xia:下侠匣吓夏峡暇柙狎狭瑕瞎硖罅虾辖遐霞黠;xian:仙先冼县咸娴嫌宪岘弦掀显暹氙涎燹猃献现痫祆筅籼纤线羡腺舷苋莶藓蚬衔贤跣跹酰锨闲限险陷霰馅鲜鹇;xiang:乡享像厢向响巷庠想橡湘相祥箱缃翔芗葙蟓襄详象镶项飨饷香骧鲞;xiao:哓哮啸嚣孝宵小崤效晓枭枵校消淆潇硝笑筱箫绡肖萧逍销霄骁魈;xie:些亵偕写勰协卸屑廨懈挟携撷斜械楔榍榭歇泄泻渫瀣燮獬绁缬胁薤蝎蟹谐谢躞邂邪鞋;xin:信囟心忄忻新昕欣歆芯薪衅辛鑫锌馨;xing:兴刑型姓幸形性悻惺擤星杏猩硎腥荇荥行邢醒陉;xiong:兄凶匈汹熊胸雄;xiu:休修咻嗅岫庥朽溴秀绣羞袖貅锈馐髹鸺;xu:勖叙吁嘘墟婿序徐恤戌旭栩洫溆煦盱糈絮绪续胥蓄蓿虚许诩酗醑需须顼;xuan:儇喧宣悬揎旋暄楦泫渲漩炫煊玄璇痃癣眩碹绚萱谖轩选铉镟;xue:削学泶穴薛血谑踅雪靴鳕;xun:勋埙寻峋巡巽徇循恂旬曛殉汛洵浔熏獯窨荀荨蕈薰训讯询迅逊醺驯鲟;ya:丫亚伢压吖呀哑垭娅岈崖押揠桠氩涯牙琊痖睚砑芽蚜衙讶轧迓雅鸦鸭;yan:严俨偃兖厌厣咽唁堰奄妍嫣宴岩崦延彦恹掩晏檐沿淹湮滟演炎烟焉焰焱燕琰盐眼研砚筵罨胭腌艳芫菸蜒衍言讠谚谳赝郾鄢酽闫阉阎雁颜餍验魇鼹;yang:仰佯养央徉怏恙扬杨样殃氧泱洋漾炀烊疡痒秧羊蛘阳鞅鸯;yao:吆咬夭妖姚尧崾幺徭摇曜杳爻珧瑶窈窑繇耀肴腰舀药要谣轺遥邀钥鳐鹞;ye:业也冶叶噎夜掖揶晔曳椰液烨爷耶腋谒邺野铘靥页;yi:一义乙亦亿以仪伊佚佾依倚刈劓医呓咦咿噫圯埸壹夷奕姨宜屹峄嶷已异弈弋彝役忆怡怿悒意懿抑挹揖旖易椅欹殪毅沂溢漪熠猗疑疫痍瘗癔益眙矣移绎缢羿翊翌翳翼肄胰臆舣艺苡薏蚁蜴衣衤裔议译诒诣谊贻轶迤逸遗邑酏钇铱镒镱颐饴驿黟;yin:印吟吲喑因垠堙夤姻寅尹廴引殷氤洇淫狺瘾胤茚茵荫蚓鄞铟银阴隐霪音饮;ying:嘤婴媵嬴应影撄映楹樱滢潆瀛瑛璎瘿盈硬缨罂膺英茔荧莹莺萤营萦蓥蝇赢迎郢颍颖鹦鹰;yo:哟唷;yong:佣俑勇咏喁墉壅庸恿慵拥永泳涌用甬痈臃蛹踊邕镛雍饔鳙;you:优佑侑卣又友右呦囿宥尢尤幼幽忧悠攸有柚油游牖犹猷由疣莜莠莸蚰蚴蝣诱邮酉釉铀铕鱿黝鼬;yu:与予于伛余俞俣喻圄圉域妤妪娱宇寓屿峪嵛庾御愈愉愚揄於昱榆欤欲毓浴淤渔渝煜燠狱狳玉瑜瘀瘐盂禹禺窬窳竽纡羽聿肀育腴臾舁舆芋萸蓣虞蜮蝓裕觎誉语谀谕豫迂逾遇郁钰阈隅雨雩预饫馀驭鬻鱼鹆鹬龉;yuan:元冤原员园圆垣垸塬媛怨愿掾援橼沅渊源爰猿瑗眢箢缘苑螈袁辕远院鸢鸳鼋;yue:刖岳悦曰月樾瀹粤约越跃钺阅龠;yun:云允匀孕恽愠昀晕殒氲熨狁筠纭耘芸蕴运郓郧酝陨韫韵;za:匝咂咋拶杂砸;zai:仔再哉在宰崽栽灾甾载;zan:咱攒昝暂瓒簪糌赞趱錾;zang:奘脏臧葬赃驵;zao:凿唣噪早枣澡灶燥皂糟藻蚤躁造遭;ze:仄则啧帻择昃泽笮箦舴责赜迮;zei:贼;zen:怎谮;zeng:增憎甑缯罾赠锃;zha:乍吒咤哳喳扎揸札柞栅楂榨渣炸痄眨砟蚱诈铡闸齄;zhai:债宅寨摘斋瘵砦窄;zhan:占展崭战搌斩旃栈毡沾湛盏瞻站粘绽蘸詹谵;zhang:丈仉仗嫜嶂帐幛张彰掌杖樟涨漳獐璋瘴章胀蟑账鄣长障;zhao:兆召啁找招昭棹沼照爪笊罩肇诏赵钊;zhe:哲折摺柘浙着磔者蔗蛰蜇褶谪赭辄辙这遮锗鹧;zhen:侦圳帧振斟朕枕桢榛浈珍甄畛疹真砧祯稹箴缜胗臻蓁诊贞赈轸针镇阵震鸩;zheng:争峥征徵怔拯挣政整正狰症睁筝蒸证诤郑钲铮;zhi:之侄值制卮只吱咫址埴夂峙帙帜彘志忮执指挚掷摭支旨智枝枳栀栉桎植止殖汁治滞炙痔痣直知祉祗秩稚窒絷纸织置职肢胝脂膣至致芝芷蛭蜘觯豸质贽趾跖踬踯轵轾郅酯陟雉骘鸷黹;zhong:中仲众冢忠盅种终肿舯螽衷踵重钟锺;zhou:周咒妯宙州帚昼洲皱籀粥纣绉肘胄舟荮诌轴酎骤;zhu:丶主伫住侏助嘱拄朱杼柱株槠橥注洙渚潴炷烛煮猪珠疰瘃瞩祝竹竺筑箸翥舳苎茱著蛀蛛诛诸贮躅逐邾铢铸驻麈;zhua:抓;zhuai:拽;zhuan:专啭撰砖篆赚转颛馔;zhuang:壮妆庄撞桩状装;zhui:坠惴缀缒赘追锥隹骓;zhun:准窀肫谆;zhuo:倬卓啄拙捉擢斫桌浊浞涿濯灼禚茁诼酌镯;zi:兹咨姊姿子字孜孳嵫恣梓淄渍滋滓眦秭笫籽粢紫缁耔自觜訾谘赀资趑辎锱髭鲻龇;zong:偬宗总棕粽纵综腙踪鬃;zou:奏揍楱诹走邹鄹陬驺鲰;zu:俎卒族祖租组诅足镞阻;zuan:攥纂缵躜钻;zui:嘴最罪蕞醉;zun:尊撙樽遵鳟;zuo:佐作做唑坐左座怍昨琢祚胙阼";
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
