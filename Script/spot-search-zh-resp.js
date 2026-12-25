const BUILD_RESP = "013"; 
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
const T2S_DATA = "㑮𫝈㑯㑔㑳㑇㑶㐹㒓𠉂㓄𪠟㓨刾㔋𪟎㖮𪠵㗲𠵾㗿𪡛㘉𠰱㘓𪢌㘔𫬐㘚㘎㛝𫝦㜄㚯㜏㛣㜐𫝧㜗𡞋㜢𡞱㜷𡝠㞞𪨊㟺𪩇㠏㟆㠣𫵷㢗𪪑㢝𢋈㥮㤘㦎𢛯㦛𢗓㦞𪫷㨻𪮃㩋𪮋㩜㨫㩳㧐㩵擜㪎𪯋㯤𣘐㰙𣗙㵗𣳆㵾𪷍㶆𫞛㷍𤆢㷿𤈷㸇𤎺㹽𫞣㺏𤠋㺜𪺻㻶𪼋㿖𪽮㿗𤻊㿧𤽯䀉𥁢䀹𥅴䁪𥇢䁻䀥䂎𥎝䃮鿎䅐𫀨䅳𫀬䆉𫁂䉑𫁲䉙𥬀䉬𫂈䉲𥮜䉶𫁷䊭𥺅䊷䌶䊺𫄚䋃𫄜䋔𫄞䋙䌺䋚䌻䋦𫄩䋹䌿䋻䌾䋼𫄮䋿𦈓䌈𦈖䌋𦈘䌖𦈜䌝𦈟䌟𦈞䌥𦈠䌰𦈙䍤𫅅䍦䍠䍽𦍠䎙𫅭䎱䎬䓣𬜯䕤𫟕䕳𦰴䖅𫟑䗅𫊪䗿𧉞䙔𫋲䙡䙌䙱𧜭䚩𫌯䛄𫍠䛳𫍫䜀䜧䜖𫟢䝭𫎧䝻𧹕䝼䞍䞈𧹑䞋𫎪䞓𫎭䟃𫎺䟆𫎳䟐𫎱䠆𫏃䠱𨅛䡐𫟤䡩𫟥䡵𫟦䢨𨑹䤤𫟺䥄𫠀䥇䦂䥑鿏䥕𬭯䥗𫔋䥩𨱖䥯𫔆䥱䥾䦘𨸄䦛䦶䦟䦷䦯𫔵䦳𨷿䧢𨸟䪊𫖅䪏𩏼䪗𩐀䪘𩏿䪴𫖫䪾𫖬䫀𫖱䫂𫖰䫟𫖲䫴𩖗䫶𫖺䫻𫗇䫾𫠈䬓𫗊䬘𩙮䬝𩙯䬞𩙧䬧𫗟䭀𩠇䭃𩠈䭑𫗱䭔𫗰䭿𩧭䮄𫠊䮝𩧰䮞𩨁䮠𩧿䮫𩨇䮰𫘮䮳𩨏䮾𩧪䯀䯅䯤𩩈䰾鲃䱀𫚐䱁𫚏䱙𩾈䱧𫚠䱬𩾊䱰𩾋䱷䲣䱸𫠑䱽䲝䲁鳚䲅𫚜䲖𩾂䲘鳤䲰𪉂䳜𫛬䳢𫛰䳤𫛮䳧𫛺䳫𫛼䴉鹮䴋𫜅䴬𪎈䴱𫜒䴴𪎋䴽𫜔䵳𪑅䵴𫜙䶕𫜨䶲𫜳丟丢両两並并乾干亀龟亂乱亙亘亞亚佇伫佈布佔占併并來来侖仑侶侣侷局俁俣係系俓𠇹俔伣俠侠俥伡俬私倀伥倆俩倈俫倉仓個个們们倖幸倫伦倲㑈偉伟偑㐽側侧偵侦偽伪傌㐷傑杰傖伧傘伞備备傢家傭佣傯偬傳传傴伛債债傷伤傾倾僂偻僅仅僉佥僑侨僕仆僞伪僤𫢸僥侥僨偾僱雇價价儀仪儁俊儂侬億亿儈侩儉俭儎傤儐傧儔俦儕侪儘尽償偿儣𠆲優优儭𠋆儲储儷俪儸㑩儺傩儻傥儼俨兇凶兌兑兒儿兗兖內内兩两円圆冊册冑胄冪幂凈净凍冻凙𪞝凜凛凱凯別别刪删剄刭則则剋克剎刹剗刬剛刚剝剥剮剐剴剀創创剷铲剾𠛅劃划劇剧劉刘劊刽劌刿劍剑劏㓥劑剂劚㔉勁劲勑𠡠動动務务勛勋勝胜勞劳勢势勣𪟝勩勚勱劢勳勋勵励勸劝勻匀匭匦匯汇匱匮區区協协単单卹恤卻却卽即厙厍厠厕厤历厭厌厲厉厴厣參参叄叁叢丛吒咤吳吴吶呐呂吕咼呙員员哯𠯟唄呗唓𪠳唸念問问啓启啞哑啟启啢唡喎㖞喚唤喪丧喫吃喬乔單单喲哟嗆呛嗇啬嗊唝嗎吗嗚呜嗩唢嗰𠮶嗶哔嗹𪡏嘆叹嘍喽嘓啯嘔呕嘖啧嘗尝嘜唛嘩哗嘪𪡃嘮唠嘯啸嘰叽嘳𪡞嘵哓嘸呒嘺𪡀嘽啴噁恶噅𠯠噓嘘噚㖊噝咝噞𪡋噠哒噥哝噦哕噯嗳噲哙噴喷噸吨噹当嚀咛嚇吓嚌哜嚐尝嚕噜嚙啮嚛𪠸嚥咽嚦呖嚧𠰷嚨咙嚮向嚲亸嚳喾嚴严嚶嘤嚽𪢕囀啭囁嗫囂嚣囃𠱞囅冁囈呓囉啰囌苏囑嘱囒𪢠団团囪囱圇囵國国圍围園园圓圆圖图團团圞𪢮垻坝埡垭埨𫭢埬𪣆埰采執执堅坚堊垩堖垴堚𪣒堝埚堯尧報报場场塊块塋茔塏垲塒埘塗涂塚冢塢坞塤埙塵尘塸𫭟塹堑塿𪣻墊垫墜坠墠𫮃墮堕墰坛墲𪢸墳坟墶垯墻墙墾垦壇坛壈𡒄壋垱壎埙壓压壗𡋤壘垒壙圹壚垆壜坛壞坏壟垄壠垅壢坜壣𪤚壩坝壪塆壯壮売卖壺壶壼壸壽寿変变夠够夢梦夥伙夾夹奐奂奧奥奩奁奪夺奬奖奮奋奼姹妝妆姍姗姦奸娙𫰛娛娱婁娄婡𫝫婦妇婭娅媈𫝨媧娲媯妫媰㛀媼媪媽妈嫋袅嫗妪嫵妩嫺娴嫻娴嫿婳嬀妫嬃媭嬇𫝬嬈娆嬋婵嬌娇嬙嫱嬡嫒嬣𪥰嬤嬷嬦𫝩嬪嫔嬰婴嬸婶嬻𪥿孃娘孄𫝮孆𫝭孇𪥫孋㛤孌娈孎𡠟孫孙學学孻𡥧孾𪧀孿孪宮宫寀采寠𪧘寢寝實实寧宁審审寫写寬宽寵宠寶宝將将專专尋寻對对導导尷尴屆届屍尸屓屃屜屉屢屡層层屨屦屩𪨗屬属岡冈峯峰峴岘島岛峽峡崍崃崑昆崗岗崙仑崢峥崬岽嵐岚嵗岁嵼𡶴嵽𫶇嵾㟥嶁嵝嶄崭嶇岖嶈𡺃嶔嵚嶗崂嶘𡺄嶠峤嶢峣嶧峄嶨峃嶮崄嶸嵘嶹𫝵嶺岭嶼屿嶽岳巊𪩎巋岿巒峦巔巅巖岩巗𪨷巘𪩘巰巯巹卺帥帅師师帳帐帶带幀帧幃帏幓㡎幗帼幘帻幝𪩷幟帜幣币幩𪩸幫帮幬帱幹干幾几広广庫库廁厕廂厢廄厩廈厦廎庼廕荫廚厨廝厮廞𫷷廟庙廠厂廡庑廢废廣广廧𪪞廩廪廬庐廳厅弒弑弔吊弳弪張张強强彃𪪼彄𫸩彆别彈弹彌弥彎弯彔录彙汇彠彟彥彦彫雕彲彨彿佛後后徑径從从徠徕復复徵征徹彻徿𪫌恆恒恥耻悅悦悞悮悵怅悶闷悽凄惡恶惱恼惲恽惻恻愛爱愜惬愨悫愴怆愷恺愻𢙏愾忾慄栗態态慍愠慘惨慚惭慟恸慣惯慤悫慪怄慫怂慮虑慳悭慶庆慺㥪慼戚慾欲憂忧憊惫憐怜憑凭憒愦憖慭憚惮憢𢙒憤愤憫悯憮怃憲宪憶忆憸𪫺憹𢙐懀𢙓懇恳應应懌怿懍懔懎𢠁懞蒙懟怼懣懑懤㤽懨恹懲惩懶懒懷怀懸悬懺忏懼惧懾慑戀恋戇戆戔戋戧戗戩戬戰战戱戯戲戏戶户拋抛挩捝挱挲挾挟捨舍捫扪捱挨捲卷掃扫掄抡掆㧏掗挜掙挣掚𪭵掛挂採采揀拣揚扬換换揮挥揯搄損损搖摇搗捣搵揾搶抢摋𢫬摐𪭢摑掴摜掼摟搂摯挚摳抠摶抟摺折摻掺撈捞撊𪭾撏挦撐撑撓挠撝㧑撟挢撣掸撥拨撧𪮖撫抚撲扑撳揿撻挞撾挝撿捡擁拥擄掳擇择擊击擋挡擓㧟擔担據据擟𪭧擠挤擣捣擫𢬍擬拟擯摈擰拧擱搁擲掷擴扩擷撷擺摆擻擞擼撸擽㧰擾扰攄摅攆撵攋𪮶攏拢攔拦攖撄攙搀攛撺攜携攝摄攢攒攣挛攤摊攪搅攬揽敎教敓敚敗败敘叙敵敌數数斂敛斃毙斅𢽾斆敩斕斓斬斩斷断斸𣃁於于旂旗旣既昇升時时晉晋晛𬀪晝昼暈晕暉晖暐𬀩暘旸暢畅暫暂曄晔曆历曇昙曉晓曊𪰶曏向曖暧曠旷曥𣆐曨昽曬晒書书會会朥𦛨朧胧朮术東东枴拐柵栅柺拐査查桜樱桱𣐕桿杆梔栀梖𪱷梘枧梜𬂩條条梟枭梲棁棄弃棊棋棖枨棗枣棟栋棡㭎棧栈棲栖棶梾椏桠椲㭏楇𣒌楊杨楓枫楨桢業业極极楽乐榘矩榦干榪杩榮荣榲榅榿桤構构槍枪槓杠槤梿槧椠槨椁槫𣏢槮椮槳桨槶椢槼椝樁桩樂乐樅枞樑梁樓楼標标樞枢樠𣗊樢㭤樣样樤𣔌樧榝樫㭴樳桪樸朴樹树樺桦樿椫橈桡橋桥機机橢椭橫横橯𣓿檁檩檉柽檔档檜桧檟槚檢检檣樯檭𣘴檮梼檯台檳槟檵𪲛檸柠檻槛櫃柜櫅𪲎櫍𬃊櫓橹櫚榈櫛栉櫝椟櫞橼櫟栎櫠𪲮櫥橱櫧槠櫨栌櫪枥櫫橥櫬榇櫱蘖櫳栊櫸榉櫻樱欄栏欅榉欇𪳍權权欍𣐤欏椤欐𪲔欑𪴙欒栾欓𣗋欖榄欘𣚚欞棂欽钦歎叹歐欧歟欤歡欢歲岁歷历歸归歿殁殘残殞殒殢𣨼殤殇殨㱮殫殚殭僵殮殓殯殡殰㱩殲歼殺杀殻壳殼壳毀毁毆殴毊𪵑毿毵氂牦氈毡氌氇氣气氫氢氬氩氭𣱝氳氲氾泛汎泛汙污決决沒没沖冲沢泽況况泝溯洩泄洶汹浜滨浹浃浿𬇙涇泾涗涚涙泪涼凉淒凄淚泪淥渌淨净淩凌淪沦淵渊淶涞淺浅渙涣減减渢沨渦涡測测渾浑湊凑湋𣲗湞浈湧涌湯汤溈沩準准溝沟溡𪶄溫温溮浉溳涢溼湿滄沧滅灭滌涤滎荥滙汇滬沪滯滞滲渗滷卤滸浒滻浐滾滚滿满漁渔漊溇漍𬇹漚沤漢汉漣涟漬渍漲涨漵溆漸渐漿浆潁颍潑泼潔洁潕𣲘潙沩潚㴋潛潜潣𫞗潤润潯浔潰溃潷滗潿涠澀涩澅𣶩澆浇澇涝澐沄澗涧澠渑澤泽澦滪澩泶澫𬇕澬𫞚澮浍澱淀澾㳠濁浊濃浓濄㳡濆𣸣濕湿濘泞濚溁濛蒙濜浕濟济濤涛濧㳔濫滥濰潍濱滨濺溅濼泺濾滤濿𪵱瀂澛瀃𣽷瀅滢瀆渎瀇㲿瀉泻瀋沈瀏浏瀕濒瀘泸瀝沥瀟潇瀠潆瀦潴瀧泷瀨濑瀰弥瀲潋瀾澜灃沣灄滠灍𫞝灑洒灒𪷽灕漓灘滩灙𣺼灝灏灡㳕灣湾灤滦灧滟灩滟災灾為为烏乌烴烃無无煇𪸩煉炼煒炜煙烟煢茕煥焕煩烦煬炀煱㶽熂𪸕熅煴熉𤈶熌𤇄熒荧熓𤆡熗炝熚𤇹熡𤋏熰𬉼熱热熲颎熾炽燀𬊤燁烨燈灯燉炖燒烧燖𬊈燙烫燜焖營营燦灿燬毁燭烛燴烩燶㶶燻熏燼烬燾焘爃𫞡爄𤇃爇𦶟爍烁爐炉爖𤇭爛烂爥𪹳爧𫞠爭争爲为爺爷爾尔牀床牆墙牘牍牽牵犖荦犛牦犞𪺭犢犊犧牺狀状狹狭狽狈猌𪺽猙狰猶犹猻狲獁犸獃呆獄狱獅狮獊𪺷獎奖獨独獩𤞃獪狯獫猃獮狝獰狞獱㺍獲获獵猎獷犷獸兽獺獭獻献獼猕玀猡玁𤞤珼𫞥現现琱雕琺珐琿珲瑋玮瑒玚瑣琐瑤瑶瑩莹瑪玛瑲玱瑻𪻲瑽𪻐璉琏璊𫞩璕𬍤璗𬍡璝𪻺璡琎璣玑璦瑷璫珰璯㻅環环璵玙璸瑸璼𫞨璽玺璾𫞦璿璇瓄𪻨瓅𬍛瓊琼瓏珑瓔璎瓕𤦀瓚瓒瓛𤩽甌瓯甕瓮產产産产甦苏甯宁畝亩畢毕畫画異异畵画當当畼𪽈疇畴疊叠痙痉痠酸痮𪽪痾疴瘂痖瘋疯瘍疡瘓痪瘞瘗瘡疮瘧疟瘮瘆瘱𪽷瘲疭瘺瘘瘻瘘療疗癆痨癇痫癉瘅癐𤶊癒愈癘疠癟瘪癡痴癢痒癤疖癥症癧疬癩癞癬癣癭瘿癮瘾癰痈癱瘫癲癫發发皁皂皚皑皟𤾀皰疱皸皲皺皱盃杯盜盗盞盏盡尽監监盤盘盧卢盨𪾔盪荡眝𪾣眞真眥眦眾众睍𪾢睏困睜睁睞睐瞘眍瞜䁖瞞瞒瞤𥆧瞶瞆瞼睑矇蒙矉𪾸矑𪾦矓眬矚瞩矯矫硃朱硜硁硤硖硨砗硯砚碕埼碙𥐻碩硕碭砀碸砜確确碼码碽䂵磑硙磚砖磠硵磣碜磧碛磯矶磽硗磾䃅礄硚礆硷礎础礐𬒈礒𥐟礙碍礦矿礪砺礫砾礬矾礮𪿫礱砻祕秘祿禄禍祸禎祯禕祎禡祃禦御禪禅禮礼禰祢禱祷禿秃秈籼稅税稈秆稏䅉稜棱稟禀種种稱称穀谷穇䅟穌稣積积穎颖穠秾穡穑穢秽穩稳穫获穭穞窩窝窪洼窮穷窯窑窵窎窶窭窺窥竄窜竅窍竇窦竈灶竊窃竚𥩟竜龙竪竖竱𫁟競竞筆笔筍笋筧笕筴䇲箇个箋笺箏筝節节範范築筑篋箧篔筼篘𥬠篠筿篢𬕂篤笃篩筛篳筚篸𥮾簀箦簂𫂆簍篓簑蓑簞箪簡简簢𫂃簣篑簫箫簹筜簽签簾帘籃篮籅𥫣籋𥬞籌筹籔䉤籙箓籛篯籜箨籟籁籠笼籤签籩笾籪簖籬篱籮箩籲吁粵粤糉粽糝糁糞粪糧粮糰团糲粝糴籴糶粜糹纟糺𫄙糾纠紀纪紂纣紃𬘓約约紅红紆纡紇纥紈纨紉纫紋纹納纳紐纽紓纾純纯紕纰紖纼紗纱紘纮紙纸級级紛纷紜纭紝纴紞𬘘紟𫄛紡纺紬䌷紮扎細细紱绂紲绁紳绅紵纻紹绍紺绀紼绋紿绐絀绌絁𫄟終终絃弦組组絅䌹絆绊絍𫟃絎绗結结絕绝絙𫄠絛绦絝绔絞绞絡络絢绚絥𫄢給给絧𫄡絨绒絪𬘡絰绖統统絲丝絳绛絶绝絹绢絺𫄨綀𦈌綁绑綃绡綄𬘫綆绠綇𦈋綈绨綉绣綋𫟄綌绤綎𬘩綏绥綐䌼綑捆經经綖𫄧続续綜综綝𬘭綞缍綟𫄫綠绿綡𫟅綢绸綣绻綧𬘯綪𬘬綫线綬绶維维綯绹綰绾綱纲網网綳绷綴缀綵彩綸纶綹绺綺绮綻绽綽绰綾绫綿绵緄绲緇缁緊紧緋绯緍𦈏緑绿緒绪緓绬緔绱緗缃緘缄緙缂線线緝缉緞缎緟𫟆締缔緡缗緣缘緤𫄬緦缌編编緩缓緬缅緮𫄭緯纬緰𦈕緱缑緲缈練练緶缏緷𦈉緸𦈑緹缇緻致緼缊縈萦縉缙縊缢縋缒縍𫄰縎𦈔縐绉縑缣縕缊縗缞縛缚縝缜縞缟縟缛縣县縧绦縫缝縬𦈚縭缡縮缩縯𬙂縰𫄳縱纵縲缧縳䌸縴纤縵缦縶絷縷缕縸𫄲縹缥縺𦈐總总績绩繂𫄴繃绷繅缫繆缪繈𫄶繏𦈝繐𰬸繒缯繓𦈛織织繕缮繚缭繞绕繟𦈎繡绣繢缋繨𫄤繩绳繪绘繫系繬𫄱繭茧繮缰繯缳繰缲繳缴繶𫄷繷𫄣繸䍁繹绎繻𦈡繼继繽缤繾缱繿䍀纁𫄸纆𬙊纇颣纈缬纊纩續续纍累纏缠纓缨纔才纕𬙋纖纤纗𫄹纘缵纚𫄥纜缆缽钵罃䓨罈坛罌罂罎坛罰罚罵骂罷罢羅罗羆罴羈羁羋芈羣群羥羟羨羡義义羵𫅗羶膻習习翫玩翬翚翹翘翽翙耬耧耮耢聖圣聞闻聯联聰聪聲声聳耸聴听聵聩聶聂職职聹聍聻𫆏聽听聾聋肅肃脅胁脈脉脛胫脣唇脥𣍰脩修脫脱脹胀腎肾腖胨腡脶腦脑腪𣍯腫肿腳脚腸肠膃腽膕腘膚肤膞䏝膠胶膢𦝼膩腻膹𪱥膽胆膾脍膿脓臉脸臍脐臏膑臗𣎑臘腊臚胪臟脏臠脔臢臜臥卧臨临臺台與与興兴舉举舊旧舘馆艙舱艣𫇛艤舣艦舰艫舻艱艰艷艳芻刍苧苎茲兹荊荆莊庄莖茎莢荚莧苋菕𰰨華华菴庵菸烟萇苌萊莱萬万萴荝萵莴葉叶葒荭葝𫈎葤荮葦苇葯药葷荤蒍𫇭蒐搜蒓莼蒔莳蒕蒀蒞莅蒭𫇴蒼苍蓀荪蓆席蓋盖蓧𦰏蓮莲蓯苁蓴莼蓽荜蔄𬜬蔔卜蔘参蔞蒌蔣蒋蔥葱蔦茑蔭荫蔯𫈟蔿𫇭蕁荨蕆蒇蕎荞蕒荬蕓芸蕕莸蕘荛蕝𫈵蕢蒉蕩荡蕪芜蕭萧蕳𫈉蕷蓣蕽𫇽薀蕰薆𫉁薈荟薊蓟薌芗薑姜薔蔷薘荙薟莶薦荐薩萨薳䓕薴苧薵䓓薹苔薺荠藍蓝藎荩藝艺藥药藪薮藭䓖藴蕴藶苈藷𫉄藹蔼藺蔺蘀萚蘄蕲蘆芦蘇苏蘊蕴蘋苹蘚藓蘞蔹蘟𦻕蘢茏蘭兰蘺蓠蘿萝虆蔂虉𬟁處处虛虚虜虏號号虧亏虯虬蛺蛱蛻蜕蜆蚬蝀𬟽蝕蚀蝟猬蝦虾蝨虱蝸蜗螄蛳螞蚂螢萤螮䗖螻蝼螿螀蟂𫋇蟄蛰蟈蝈蟎螨蟘𫋌蟜𫊸蟣虮蟬蝉蟯蛲蟲虫蟳𫊻蟶蛏蟻蚁蠀𧏗蠁蚃蠅蝇蠆虿蠍蝎蠐蛴蠑蝾蠔蚝蠙𧏖蠟蜡蠣蛎蠦𫊮蠨蟏蠱蛊蠶蚕蠻蛮蠾𧑏衆众衊蔑術术衕同衚胡衛卫衝冲袞衮裊袅裏里補补裝装裡里製制複复褌裈褘袆褲裤褳裢褸褛褻亵襀𫌀襇裥襉裥襏袯襓𫋹襖袄襗𫋷襘𫋻襝裣襠裆襤褴襪袜襬摆襯衬襰𧝝襲袭襴襕襵𫌇覈核見见覎觃規规覓觅視视覘觇覛𫌪覡觋覥觍覦觎親亲覬觊覯觏覲觐観观覷觑覹𫌭覺觉覼𫌨覽览覿觌觀观觴觞觶觯觸触訁讠訂订訃讣計计訊讯訌讧討讨訏𬣙訐讦訑𫍙訒讱訓训訕讪訖讫託托記记訛讹訜𫍛訝讶訞𫍚訟讼訢䜣訣诀訥讷訨𫟞訩讻訪访設设許许訴诉訶诃診诊註注証证詀𧮪詁诂詆诋詊𫟟詎讵詐诈詑𫍡詒诒詓𫍜詔诏評评詖诐詗诇詘诎詛诅詝𬣞詞词詠咏詡诩詢询詣诣試试詩诗詪𬣳詫诧詬诟詭诡詮诠詰诘話话該该詳详詵诜詷𫍣詼诙詿诖誂𫍥誄诔誅诛誆诓誇夸誋𫍪誌志認认誑诳誒诶誕诞誘诱誚诮語语誠诚誡诫誣诬誤误誥诰誦诵誨诲說说誫𫍨説说誰谁課课誳𫍮誴𫟡誶谇誷𫍬誹诽誺𫍧誼谊誾訚調调諂谄諄谆談谈諉诿請请諍诤諏诹諑诼諒谅諓𬣡論论諗谂諛谀諜谍諝谞諞谝諟𬤊諡谥諢诨諣𫍩諤谔諥𫍳諦谛諧谐諫谏諭谕諮咨諯𫍱諰𫍰諱讳諲𬤇諳谙諴𫍯諶谌諷讽諸诸諺谚諼谖諾诺謀谋謁谒謂谓謄誊謅诌謆𫍸謉𫍷謊谎謎谜謏𫍲謐谧謔谑謖谡謗谤謙谦謚谥講讲謝谢謠谣謡谣謨谟謫谪謬谬謭谫謯𫍹謱𫍴謳讴謸𫍵謹谨謾谩譁哗譂𫟠譅𰶎譆𫍻證证譊𫍢譎谲譏讥譑𫍤譓𬤝譖谮識识譙谯譚谭譜谱譞𫍽譟噪譨𫍦譫谵譭毁譯译議议譴谴護护譸诪譽誉譾谫讀读讅谉變变讋詟讌䜩讎雠讒谗讓让讕谰讖谶讚赞讜谠讞谳豈岂豎竖豐丰豔艳豬猪豵𫎆豶豮貓猫貗𫎌貙䝙貝贝貞贞貟贠負负財财貢贡貧贫貨货販贩貪贪貫贯責责貯贮貰贳貲赀貳贰貴贵貶贬買买貸贷貺贶費费貼贴貽贻貿贸賀贺賁贲賂赂賃赁賄贿賅赅資资賈贾賊贼賑赈賒赊賓宾賕赇賙赒賚赉賜赐賝𫎩賞赏賟𧹖賠赔賡赓賢贤賣卖賤贱賦赋賧赕質质賫赍賬账賭赌賰䞐賴赖賵赗賺赚賻赙購购賽赛賾赜贃𧹗贄贽贅赘贇赟贈赠贉𫎫贊赞贋赝贍赡贏赢贐赆贑𫎬贓赃贔赑贖赎贗赝贚𫎦贛赣贜赃赬赪趕赶趙赵趨趋趲趱跡迹踐践踰逾踴踊蹌跄蹔𫏐蹕跸蹟迹蹠跖蹣蹒蹤踪蹳𫏆蹺跷蹻𫏋躂跶躉趸躊踌躋跻躍跃躎䟢躑踯躒跞躓踬躕蹰躘𨀁躚跹躝𨅬躡蹑躥蹿躦躜躪躏軀躯軉𨉗車车軋轧軌轨軍军軏𫐄軑轪軒轩軔轫軕𫐅軗𨐅軛轭軜𫐇軝𬨂軟软軤轷軨𫐉軫轸軬𫐊軲轱軷𫐈軸轴軹轵軺轺軻轲軼轶軾轼軿𫐌較较輄𨐈輅辂輇辁輈辀載载輊轾輋𪨶輒辄輓挽輔辅輕轻輖𫐏輗𫐐輛辆輜辎輝辉輞辋輟辍輢𫐎輥辊輦辇輨𫐑輩辈輪轮輬辌輮𫐓輯辑輳辏輶𬨎輷𫐒輸输輻辐輼辒輾辗輿舆轀辒轂毂轄辖轅辕轆辘轇𫐖轉转轊𫐕轍辙轎轿轐𫐗轔辚轗𫐘轟轰轠𫐙轡辔轢轹轣𫐆轤轳辦办辭辞辮辫辯辩農农迴回逕迳這这連连週周進进遊游運运過过達达違违遙遥遜逊遞递遠远遡溯適适遱𫐷遲迟遷迁選选遺遗遼辽邁迈還还邇迩邊边邏逻邐逦郟郏郵邮鄆郓鄉乡鄒邹鄔邬鄖郧鄟𫑘鄧邓鄩𬩽鄭郑鄰邻鄲郸鄳𫑡鄴邺鄶郐鄺邝酇酂酈郦醃腌醖酝醜丑醞酝醟蒏醣糖醫医醬酱醱酦醲𬪩醶𫑷釀酿釁衅釃酾釅酽釋释釐厘釒钅釓钆釔钇釕钌釗钊釘钉釙钋釚𫟲針针釟𫓥釣钓釤钐釦扣釧钏釨𫓦釩钒釲𫟳釳𨰿釴𬬩釵钗釷钍釹钕釺钎釾䥺釿𬬱鈀钯鈁钫鈃钘鈄钭鈅钥鈆𫓪鈇𫓧鈈钚鈉钠鈋𨱂鈍钝鈎钩鈐钤鈑钣鈒钑鈔钞鈕钮鈖𫟴鈗𫟵鈛𫓨鈞钧鈠𨱁鈡钟鈣钙鈥钬鈦钛鈧钪鈮铌鈯𨱄鈰铈鈲𨱃鈳钶鈴铃鈷钴鈸钹鈹铍鈺钰鈽钸鈾铀鈿钿鉀钾鉁𨱅鉅巨鉆钻鉈铊鉉铉鉊𬬿鉋铇鉍铋鉑铂鉔𫓬鉕钷鉗钳鉚铆鉛铅鉝𫟷鉞钺鉠𫓭鉢钵鉤钩鉥𬬸鉦钲鉧𬭁鉬钼鉭钽鉮𬬹鉳锫鉶铏鉷𫟹鉸铰鉺铒鉻铬鉽𫟸鉾𫓴鉿铪銀银銁𫓲銂𫟻銃铳銅铜銈𫓯銊𫓰銍铚銏𫟶銑铣銓铨銖铢銘铭銚铫銛铦銜衔銠铑銣铷銥铱銦铟銨铵銩铥銪铕銫铯銬铐銱铞銳锐銶𨱇銷销銹锈銻锑銼锉鋁铝鋂𰾄鋃锒鋅锌鋇钡鋉𨱈鋌铤鋏铗鋐𬭎鋒锋鋗𫓶鋙铻鋝锊鋟锓鋠𫓵鋣铘鋤锄鋥锃鋦锔鋨锇鋩铓鋪铺鋭锐鋮铖鋯锆鋰锂鋱铽鋶锍鋸锯鋹𬬮鋼钢錀𬬭錁锞錂𨱋錄录錆锖錇锫錈锩錏铔錐锥錒锕錕锟錘锤錙锱錚铮錛锛錜𫓻錝𫓽錞𬭚錟锬錠锭錡锜錢钱錤𫓹錥𫓾錦锦錨锚錩锠錫锡錮锢錯错録录錳锰錶表錸铼錼镎錽𫓸鍀锝鍁锨鍃锪鍄𨱉鍅钫鍆钔鍇锴鍈锳鍉𫔂鍊炼鍋锅鍍镀鍒𫔄鍔锷鍘铡鍚钖鍛锻鍠锽鍤锸鍥锲鍩锘鍬锹鍭𬭤鍮𨱎鍰锾鍵键鍶锶鍺锗鍼针鍾钟鎂镁鎄锿鎇镅鎈𫟿鎊镑鎌镰鎍𫔅鎓𬭩鎔镕鎖锁鎘镉鎙𫔈鎚锤鎛镈鎝𨱏鎞𫔇鎡镃鎢钨鎣蓥鎦镏鎧铠鎩铩鎪锼鎬镐鎭镇鎮镇鎯𨱍鎰镒鎲镋鎳镍鎵镓鎶鿔鎷𨰾鎸镌鎿镎鏃镞鏆𨱌鏇旋鏈链鏉𨱒鏌镆鏍镙鏏𬭬鏐镠鏑镝鏗铿鏘锵鏚𬭭鏜镗鏝镘鏞镛鏟铲鏡镜鏢镖鏤镂鏥𫔊鏦𫓩鏨錾鏰镚鏵铧鏷镤鏹镪鏺䥽鏻𬭸鏽锈鏾𫔌鐃铙鐄𨱑鐇𫔍鐈𫓱鐋铴鐍𫔎鐎𨱓鐏𨱔鐐镣鐒铹鐓镦鐔镡鐘钟鐙镫鐝镢鐠镨鐥䦅鐦锎鐧锏鐨镄鐩𬭼鐪𫓺鐫镌鐮镰鐯䦃鐲镯鐳镭鐵铁鐶镮鐸铎鐺铛鐼𫔁鐽𫟼鐿镱鑀𰾭鑄铸鑉𫠁鑊镬鑌镔鑑鉴鑒鉴鑔镲鑕锧鑞镴鑠铄鑣镳鑥镥鑪𬬻鑭镧鑰钥鑱镵鑲镶鑴𫔔鑷镊鑹镩鑼锣鑽钻鑾銮鑿凿钁镢钂镋長长門门閂闩閃闪閆闫閈闬閉闭開开閌闶閍𨸂閎闳閏闰閐𨸃閑闲閒闲間间閔闵閗𫔯閘闸閝𫠂閞𫔰閡阂閣阁閤合閥阀閨闺閩闽閫阃閬阆閭闾閱阅閲阅閵𫔴閶阊閹阉閻阎閼阏閽阍閾阈閿阌闃阒闆板闇暗闈闱闉𬮱闊阔闋阕闌阑闍阇闐阗闑𫔶闒阘闓闿闔阖闕阙闖闯關关闞阚闠阓闡阐闢辟闤阛闥闼陘陉陝陕陞升陣阵陰阴陳陈陸陆陽阳隉陧隊队階阶隑𬮿隕陨際际隤𬯎隨随險险隮𬯀隯陦隱隐隴陇隸隶隻只雋隽雖虽雙双雛雏雜杂雞鸡離离難难雲云電电霑沾霢霡霣𫕥霧雾霼𪵣霽霁靂雳靄霭靆叇靈灵靉叆靚靓靜静靝靔靦腼靧𫖃靨靥鞏巩鞝绱鞦秋鞽鞒鞾𫖇韁缰韃鞑韆千韉鞯韋韦韌韧韍韨韓韩韙韪韚𫠅韛𫖔韜韬韝鞲韞韫韠𫖒韻韵響响頁页頂顶頃顷項项順顺頇顸須须頊顼頌颂頍𫠆頎颀頏颃預预頑顽頒颁頓顿頔𬱖頗颇領领頜颌頠𬱟頡颉頤颐頦颏頫𫖯頭头頮颒頰颊頲颋頴颕頵𫖳頷颔頸颈頹颓頻频頽颓顂𩓋顃𩖖顅𫖶顆颗題题額额顎颚顏颜顒颙顓颛顔颜顗𫖮願愿顙颡顛颠類类顢颟顣𫖹顥颢顧顾顫颤顬颥顯显顰颦顱颅顳颞顴颧風风颭飐颮飑颯飒颰𩙥颱台颳刮颶飓颷𩙪颸飔颺飏颻飖颼飕颾𩙫飀飗飄飘飆飙飈飚飋𫗋飛飞飠饣飢饥飣饤飥饦飦𫗞飩饨飪饪飫饫飭饬飯饭飱飧飲饮飴饴飵𫗢飶𫗣飼饲飽饱飾饰飿饳餃饺餄饸餅饼餈糍餉饷養养餌饵餎饹餏饻餑饽餒馁餓饿餔𫗦餕馂餖饾餗𫗧餘余餚肴餛馄餜馃餞饯餡馅餦𫗠餧𫗪館馆餪𫗬餫𫗥餬糊餭𫗮餱糇餳饧餵喂餶馉餷馇餸𩠌餺馎餼饩餾馏餿馊饁馌饃馍饅馒饈馐饉馑饊馓饋馈饌馔饑饥饒饶饗飨饘𫗴饜餍饞馋饟𫗵饠𫗩饢馕馬马馭驭馮冯馯𫘛馱驮馳驰馴驯馹驲馼𫘜駁驳駃𫘝駉𬳶駊𫘟駎𩧨駐驻駑驽駒驹駓𬳵駔驵駕驾駘骀駙驸駚𩧫駛驶駝驼駞𫘞駟驷駡骂駢骈駤𫘠駧𩧲駩𩧴駪𬳽駫𫘡駭骇駰骃駱骆駶𩧺駸骎駻𫘣駼𬳿駿骏騁骋騂骍騃𫘤騄𫘧騅骓騉𫘥騊𫘦騌骔騍骒騎骑騏骐騑𬴂騔𩨀騖骛騙骗騚𩨊騜𫘩騝𩨃騞𬴃騟𩨈騠𫘨騤骙騧䯄騪𩨄騫骞騭骘騮骝騰腾騱𫘬騴𫘫騵𫘪騶驺騷骚騸骟騻𫘭騼𫠋騾骡驀蓦驁骜驂骖驃骠驄骢驅驱驊骅驋𩧯驌骕驍骁驎𬴊驏骣驓𫘯驕骄驗验驙𫘰驚惊驛驿驟骤驢驴驤骧驥骥驦骦驨𫘱驪骊驫骉骯肮髏髅髒脏體体髕髌髖髋髮发鬆松鬍胡鬖𩭹鬚须鬠𫘽鬢鬓鬥斗鬧闹鬨哄鬩阋鬮阄鬱郁鬹鬶魎魉魘魇魚鱼魛鱽魟𫚉魢鱾魥𩽹魦𫚌魨鲀魯鲁魴鲂魵𫚍魷鱿魺鲄魽𫠐鮀𬶍鮁鲅鮃鲆鮄𫚒鮅𫚑鮆𫚖鮈𬶋鮊鲌鮋鲉鮍鲏鮎鲇鮐鲐鮑鲍鮒鲋鮓鲊鮚鲒鮜鲘鮝鲞鮞鲕鮟𩽾鮠𬶏鮡𬶐鮣䲟鮤𫚓鮦鲖鮪鲔鮫鲛鮭鲑鮮鲜鮯𫚗鮰𫚔鮳鲓鮵𫚛鮶鲪鮸𩾃鮺鲝鮿𫚚鯀鲧鯁鲠鯄𩾁鯆𫚙鯇鲩鯉鲤鯊鲨鯒鲬鯔鲻鯕鲯鯖鲭鯗鲞鯛鲷鯝鲴鯞𫚡鯡鲱鯢鲵鯤鲲鯧鲳鯨鲸鯪鲮鯫鲰鯬𫚞鯰鲶鯱𩾇鯴鲺鯶𩽼鯷鳀鯻𬶟鯽鲫鯾𫚣鯿鳊鰁鳈鰂鲗鰃鳂鰆䲠鰈鲽鰉鳇鰊𬶠鰋𫚢鰌䲡鰍鳅鰏鲾鰐鳄鰑𫚊鰒鳆鰓鳃鰕𫚥鰛鳁鰜鳒鰟鳑鰠鳋鰣鲥鰤𫚕鰥鳏鰦𫚤鰧䲢鰨鳎鰩鳐鰫𫚦鰭鳍鰮鳁鰱鲢鰲鳌鰳鳓鰵鳘鰶𬶭鰷鲦鰹鲣鰺鲹鰻鳗鰼鳛鰽𫚧鰾鳔鱀𬶨鱂鳉鱄𫚋鱅鳙鱆𫠒鱇𩾌鱈鳕鱉鳖鱊𫚪鱒鳟鱔鳝鱖鳜鱗鳞鱘鲟鱚𬶮鱝鲼鱟鲎鱠鲙鱢𫚫鱣鳣鱤鳡鱧鳢鱨鲿鱭鲚鱮𫚈鱯鳠鱲𫚭鱷鳄鱸鲈鱺鲡鳥鸟鳧凫鳩鸠鳬凫鳲鸤鳳凤鳴鸣鳶鸢鳷𫛛鳼𪉃鳽𫛚鳾䴓鴀𫛜鴃𫛞鴅𫛝鴆鸩鴇鸨鴉鸦鴐𫛤鴒鸰鴔𫛡鴕鸵鴗𫁡鴛鸳鴜𪉈鴝鸲鴞鸮鴟鸱鴣鸪鴥𫛣鴦鸯鴨鸭鴮𫛦鴯鸸鴰鸹鴲𪉆鴳𫛩鴴鸻鴷䴕鴻鸿鴽𫛪鴿鸽鵁䴔鵂鸺鵃鸼鵊𫛥鵏𬷕鵐鹀鵑鹃鵒鹆鵓鹁鵚𪉍鵜鹈鵝鹅鵟𫛭鵠鹄鵡鹉鵧𫛨鵩𫛳鵪鹌鵫𫛱鵬鹏鵮鹐鵯鹎鵰雕鵲鹊鵷鹓鵾鹍鶄䴖鶇鸫鶉鹑鶊鹒鶌𫛵鶒𫛶鶓鹋鶖鹙鶗𫛸鶘鹕鶚鹗鶠𬸘鶡鹖鶥鹛鶦𫛷鶩鹜鶪䴗鶬鸧鶭𫛯鶯莺鶰𫛫鶱𬸣鶲鹟鶴鹤鶹鹠鶺鹡鶻鹘鶼鹣鶿鹚鷀鹚鷁鹢鷂鹞鷄鸡鷅𫛽鷉䴘鷊鹝鷐𫜀鷓鹧鷔𪉑鷖鹥鷗鸥鷙鸷鷚鹨鷟𬸦鷣𫜃鷤𫛴鷥鸶鷦鹪鷨𪉊鷩𫜁鷫鹔鷭𬸪鷯鹩鷲鹫鷳鹇鷴鹇鷷𫜄鷸鹬鷹鹰鷺鹭鷽鸴鷿𬸯鸂㶉鸇鹯鸊䴙鸋𫛢鸌鹱鸏鹲鸑𬸚鸕鸬鸗𫛟鸘鹴鸚鹦鸛鹳鸝鹂鸞鸾鹵卤鹹咸鹺鹾鹼碱鹽盐麗丽麥麦麨𪎊麩麸麪面麫面麬𤿲麯曲麲𪎉麳𪎌麴曲麵面麷𫜑麼么麽么黃黄黌黉點点黨党黲黪黴霉黶黡黷黩黽黾黿鼋鼂鼌鼉鼍鼕冬鼴鼹齊齐齋斋齎赍齏齑齒齿齔龀齕龁齗龂齘𬹼齙龅齜龇齟龃齠龆齡龄齣出齦龈齧啮齩𫜪齪龊齬龉齭𫜭齮𬺈齯𫠜齰𫜬齲龋齴𫜮齶腭齷龌齼𬺓齾𫜰龍龙龎厐龐庞龑䶮龓𫜲龔龚龕龛龜龟龭𩨎龯𨱆鿁䜤鿓鿒𠁞𠀾𠌥𠆿𠏢𠉗𠐊𫝋𠗣㓆𠞆𠛆𠠎𠚳𠬙𪠡𠽃𪠺𠿕𪜎𡂡𪢒𡃄𪡺𡃕𠴛𡃤𪢐𡄔𠴢𡄣𠵸𡅏𠲥𡅯𪢖𡑍𫭼𡑭𡋗𡓁𪤄𡓾𡋀𡔖𡍣𡞵㛟𡟫𫝪𡠹㛿𡢃㛠𡮉𡭜𡮣𡭬𡳳𡳃𡸗𪨩𡹬𪨹𡻕岁𡽗𡸃𡾱㟜𡿖𪩛𢍰𪪴𢠼𢙑𢣐𪬚𢣚𢘝𢣭𢘞𢤩𪫡𢤱𢘙𢤿𪬯𢯷𪭝𢶒𪭯𢶫𢫞𢷮𢫊𢹿𢬦𢺳𪮳𣈶暅𣋋𣈣𣍐𫧃𣙎㭣𣜬𪳗𣝕𣘷𣞻𣘓𣠩𣞎𣠲𣑶𣯩𣯣𣯴𣭤𣯶毶𣽏𪶮𣾷㳢𣿉𣶫𤁣𣺽𤄷𪶒𤅶𣷷𤑳𤎻𤑹𪹀𤒎𤊀𤒻𪹹𤓌𪹠𤓎𤎺𤓩𤊰𤘀𪺣𤛮𤙯𤛱𫞢𤜆𪺪𤠮𪺸𤢟𤝢𤢻𢢐𤩂𫞧𤪺㻘𤫩㻏𤬅𪼴𤳷𪽝𤳸𤳄𤷃𪽭𤸫𤶧𤺔𪽴𥊝𥅿𥌃𥅘𥏝𪿊𥕥𥐰𥖅𥐯𥖲𪿞𥗇𪿵𥗽𬒗𥜐𫀓𥜰𫀌𥞵𥞦𥢢䅪𥢶𫞷𥢷𫀮𥨐𥧂𥪂𥩺𥯤𫁳𥴨𫂖𥴼𫁺𥵃𥱔𥵊𥭉𥶽𫁱𥸠𥮋𥻦𫂿𥼽𥹥𥽖𥺇𥾯𫄝𥿊𦈈𦀖𫄦𦂅𦈒𦃄𦈗𦃩𫄯𦅇𫄪𦅈𫄵𦆲𫟇𦒀𫅥𦔖𫅼𦘧𡳒𦟼𫆝𦠅𫞅𦡝𫆫𦢈𣍨𦣎𦟗𦧺𫇘𦪙䑽𦪽𦨩𦱌𫇪𦾟𦶻𧎈𧌥𧒯𫊹𧔥𧒭𧕟𧉐𧜗䘞𧜵䙊𧝞䘛𧞫𫌋𧟀𧝧𧡴𫌫𧢄𫌬𧦝𫍞𧦧𫍟𧩕𫍭𧩙䜥𧩼𫍶𧫝𫍺𧬤𫍼𧭈𫍾𧭹𫍐𧳟𧳕𧵳䞌𧶔𧹓𧶧䞎𧷎𪠀𧸘𫎨𧹈𪥠𧽯𫎸𨂐𫏌𨄣𨀱𨅍𨁴𨆪𫏕𨇁𧿈𨇞𨅫𨇤𫏨𨇰𫏞𨇽𫏑𨈊𨂺𨈌𨄄𨊰䢀𨊸䢁𨊻𨐆𨋢䢂𨌈𫐍𨍰𫐔𨎌𫐋𨎮𨐉𨏠𨐇𨏥𨐊𨞺𫟫𨟊𫟬𨢿𨡙𨣈𨡺𨣞𨟳𨣧𨠨𨤻𨤰𨥛𨱀𨥟𫓫𨦫䦀𨧀𬭊𨧜䦁𨧰𫟽𨧱𨱊𨨏𬭛𨨛𫓼𨨢𫓿𨩰𫟾𨪕𫓮𨫒𨱐𨬖𫔏𨭆𬭶𨭎𬭳𨭖𫔑𨭸𫔐𨮂𨱕𨮳𫔒𨯅䥿𨯟𫔓𨰃𫔉𨰋𫓳𨰥𫔕𨰲𫔃𨲳𫔖𨳑𨸁𨳕𨸀𨴗𨸅𨴹𫔲𨵩𨸆𨵸𨸇𨶀𨸉𨶏𨸊𨶮𨸌𨶲𨸋𨷲𨸎𨼳𫔽𨽏𨸘𩀨𫕚𩅙𫕨𩎖𫖑𩎢𩏾𩏂𫖓𩏠𫖖𩏪𩏽𩏷𫃗𩑔𫖪𩒎𫖭𩓣𩖕𩓥𫖵𩔑𫖷𩔳𫖴𩖰𫠇𩗀𩙦𩗓𫗈𩗴𫗉𩘀𩙩𩘝𩙭𩘹𩙨𩘺𩙬𩙈𩙰𩚛𩟿𩚥𩠀𩚩𫗡𩚵𩠁𩛆𩠂𩛌𫗤𩛡𫗨𩛩𩠃𩜇𩠉𩜦𩠆𩜵𩠊𩝔𩠋𩝽𫗳𩞄𩠎𩞦𩠏𩞯䭪𩟐𩠅𩟗𫗚𩠴𩠠𩡣𩡖𩡺𩧦𩢡𩧬𩢴𩧵𩢸𩧳𩢾𩧮𩣏𩧶𩣑䯃𩣫𩧸𩣵𩧻𩣺𩧼𩤊𩧩𩤙𩨆𩤲𩨉𩤸𩨅𩥄𩨋𩥇𩨍𩥉𩧱𩥑𩨌𩦠𫠌𩧆𩨐𩭙𩬣𩯁𫙂𩯳𩯒𩰀𩬤𩰹𩰰𩳤𩲒𩴵𩴌𩵦𫠏𩵩𩽺𩵹𩽻𩶁𫚎𩶘䲞𩶰𩽿𩶱𩽽𩷰𩾄𩸃𩾅𩸄𫚝𩸡𫚟𩸦𩾆𩻗𫚨𩻬𫚩𩻮𫚘𩼶𫚬𩽇𩾎𩿅𫠖𩿤𫛠𩿪𪉄𪀖𫛧𪀦𪉅𪀾𪉋𪁈𪉉𪁖𪉌𪂆𪉎𪃍𪉐𪃏𪉏𪃒𫛻𪃧𫛹𪄆𪉔𪄕𪉒𪅂𫜂𪆷𫛾𪇳𪉕𪈼𱊜𪉸𫜊𪋿𫧮𪌭𫜓𪍠𫜕𪓰𫜟𪔵𪔭𪘀𪚏𪘯𪚐𪙏𫜯𪟖𠛾𪷓𣶭𫒡𫓷𫜦𫜫";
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
const WORKS = {
  "Butterfly Lovers' Violin Concerto": "梁祝小提琴协奏曲", "Butterfly Lovers": "梁祝",
  "Yellow River Piano Concerto": "黄河钢琴协奏曲", "Yellow River Concerto": "黄河钢琴协奏曲",
  "The Rite of Spring": "春之祭", "Rite of Spring": "春之祭",
  "Pictures at an Exhibition": "图画展览会", "Pictures At An Exhibition": "图画展览会",
  "Night on Bald Mountain": "荒山之夜", "A Night on the Bare Mountain": "荒山之夜",
  "The Four Seasons": "四季", "Four Seasons": "四季",
  "Swan Lake": "天鹅湖", "The Nutcracker": "胡桃夹子", "The Sleeping Beauty": "睡美人",
  "Scheherazade": "天方夜谭", "Peer Gynt": "培尔·金特", "Carmina Burana": "布兰诗歌",
  "The Planets": "行星组曲", "Boléro": "波莱罗", "Bolero": "波莱罗",
  "Clair de Lune": "月光", "Moonlight Sonata": "月光奏鸣曲", "Waldstein": "华尔斯坦", "Kreutzer Sonata": "克鲁采奏鸣曲",
  "Spring Sonata": "春天奏鸣曲", "Turkish March": "土耳其进行曲",
  "Für Elise": "致爱丽丝", "Fur Elise": "致爱丽丝", "Nocturne in E-flat Major": "降E大调夜曲",
  "Hungarian Rhapsody": "匈牙利狂想曲", "Hungarian Dances": "匈牙利舞曲",
  "Slavonic Dances": "斯拉夫舞曲", "Norwegian Dances": "挪威舞曲",
  "The Moldau": "沃尔塔瓦河", "Vltava": "沃尔塔瓦河", "From the New World": "自新世界",
  "New World Symphony": "自新世界交响曲", "Pathétique Symphony": "悲怆交响曲",
  "Pastoral Symphony": "田园交响曲", "Choral Symphony": "合唱交响曲",
  "Unfinished Symphony": "未完成交响曲", "Farewell Symphony": "告别交响曲",
  "Surprise Symphony": "惊愕交响曲", "Clock Symphony": "时钟交响曲",
  "Jupiter Symphony": "朱庇特交响曲", "Prague Symphony": "布拉格交响曲",
  "Scottish Symphony": "苏格兰交响曲", "Italian Symphony": "意大利交响曲",
  "Reformation Symphony": "宗教改革交响曲", "Organ Symphony": "管风琴交响曲",
  "Tragic Overture": "悲剧序曲", "Academic Festival Overture": "大学庆典序曲",
  "1812 Overture": "1812序曲", "William Tell Overture": "威廉·退尔序曲",
  "The Barber of Seville": "塞维利亚的理发师", "The Marriage of Figaro": "费加罗的婚礼",
  "The Magic Flute": "魔笛", "Don Giovanni": "唐璜", "Così fan tutte": "女人心",
  "Madama Butterfly": "蝴蝶夫人", "La Bohème": "波希米亚人", "La Boheme": "波希米亚人",
  "Tosca": "托斯卡", "Turandot": "图兰朵", "Carmen": "卡门", "La Traviata": "茶花女",
  "Rigoletto": "弄臣", "Aida": "阿依达", "Nabucco": "纳布科", "Otello": "奥赛罗",
  "Tristan und Isolde": "特里斯坦与伊索尔德", "Die Walküre": "女武神",
  "Das Rheingold": "莱茵的黄金", "Siegfried": "齐格弗里德", "Götterdämmerung": "诸神的黄昏",
  "Parsifal": "帕西法尔", "Lohengrin": "罗恩格林", "Tannhäuser": "唐豪瑟",
  "Der Rosenkavalier": "玫瑰骑士", "Salome": "莎乐美", "Elektra": "埃莱克特拉",
  "Pelléas et Mélisande": "佩利亚斯与梅丽桑德", "Pavane for a Dead Princess": "悼念公主的帕凡舞曲",
  "Prélude à l'après-midi d'un faune": "牧神午后前奏曲", "La Mer": "大海",
  "Daphnis et Chloé": "达芙妮与克洛埃", "The Firebird": "火鸟", "Petrushka": "彼得鲁什卡",
  "Pulcinella": "普尔钦奈拉", "Les Noces": "婚礼", "Symphony of Psalms": "诗篇交响曲",
  "Gymnopédies": "裸体歌舞", "Gnossiennes": "玄秘曲", "Trois Gymnopédies": "裸体歌舞",
  "Miroirs": "镜子集", "Gaspard de la nuit": "夜之加斯帕尔", "Le Tombeau de Couperin": "库普兰之墓",
  "Ma mère l'Oye": "鹅妈妈", "Mother Goose": "鹅妈妈", "Valses nobles et sentimentales": "高贵而感伤的圆舞曲",
  "Carnaval": "狂欢节", "Kinderszenen": "童年情景", "Kreisleriana": "克莱斯勒偶记",
  "Papillons": "蝴蝶", "Fantasiestücke": "幻想曲集", "Album für die Jugend": "少年曲集",
  "Winterreise": "冬之旅", "Die schöne Müllerin": "美丽的磨坊女", "Schwanengesang": "天鹅之歌",
  "Erlkönig": "魔王", "Ave Maria": "圣母颂", "Ständchen": "小夜曲",
  "Death and the Maiden": "死神与少女", "Trout Quintet": "鳟鱼五重奏",
  "Goldberg Variations": "哥德堡变奏曲", "Well-Tempered Clavier": "平均律键盘曲集",
  "Brandenburg Concertos": "勃兰登堡协奏曲", "Brandenburg Concerto": "勃兰登堡协奏曲",
  "St Matthew Passion": "马太受难曲", "St John Passion": "约翰受难曲",
  "Mass in B Minor": "B小调弥撒", "Christmas Oratorio": "圣诞清唱剧",
  "Messiah": "弥赛亚", "Water Music": "水上音乐", "Music for the Royal Fireworks": "皇家烟火音乐",
  "Canon in D": "D大调卡农", "Pachelbel's Canon": "D大调卡农",
  "Adagio for Strings": "弦乐柔板", "Fantasia on a Theme by Thomas Tallis": "塔利斯主题幻想曲",
  "The Lark Ascending": "云雀高飞", "Enigma Variations": "谜语变奏曲",
  "Pomp and Circumstance": "威风凛凛进行曲", "Cello Suites": "大提琴组曲",
  "Partita": "帕蒂塔", "Toccata and Fugue": "托卡塔与赋格",
  "Air on the G String": "G弦上的咏叹调", "Jesu, Joy of Man's Desiring": "耶稣，世人仰望的喜悦",
  "Ode to Joy": "欢乐颂", "An die Freude": "欢乐颂",
  "Danse Macabre": "骷髅之舞", "Carnival of the Animals": "动物狂欢节",
  "The Swan": "天鹅", "Introduction and Rondo Capriccioso": "引子与回旋随想曲",
  "Méditation from Thaïs": "沉思曲", "Thaïs Meditation": "沉思曲",
  "Zigeunerweisen": "流浪者之歌", "Gypsy Airs": "流浪者之歌",
  "Caprice No. 24": "第24随想曲", "La Campanella": "钟", "Liebestraum": "爱之梦",
  "Consolation": "安慰曲", "Träumerei": "梦幻曲", "Traumerei": "梦幻曲",
  "Minute Waltz": "一分钟圆舞曲", "Heroic Polonaise": "英雄波兰舞曲",
  "Military Polonaise": "军队波兰舞曲", "Raindrop Prelude": "雨滴前奏曲",
  "Funeral March": "葬礼进行曲", "Revolutionary Étude": "革命练习曲",
  "Winter Wind": "冬风练习曲", "Black Key Étude": "黑键练习曲",
  "Fantasie-Impromptu": "幻想即兴曲", "Flight of the Bumblebee": "野蜂飞舞", "Sabre Dance": "马刀舞曲",
  "Polovtsian Dances": "波洛维茨舞曲", "In the Steppes of Central Asia": "在中亚细亚草原上",
  "Prince Igor": "伊戈尔王", "Boris Godunov": "鲍里斯·戈杜诺夫",
  "Eugene Onegin": "叶甫盖尼·奥涅金", "The Queen of Spades": "黑桃皇后",
  "Ruslan and Lyudmila": "鲁斯兰与柳德米拉", "Khovanshchina": "霍万兴纳",
  "The Golden Cockerel": "金鸡", "The Snow Maiden": "雪姑娘",
  "Mlada": "姆拉达", "Sadko": "萨特阔", "The Tale of Tsar Saltan": "萨尔坦沙皇的故事",
  "Kamarinskaya": "卡玛林斯卡娅", "Islamey": "伊斯拉美",
  "The Sorcerer's Apprentice": "魔法师的学徒", "L'Arlésienne": "阿莱城姑娘",
  "Faust": "浮士德", "Roméo et Juliette": "罗密欧与朱丽叶", "Romeo and Juliet": "罗密欧与朱丽叶",
  "Symphonie fantastique": "幻想交响曲", "Harold in Italy": "哈罗尔德在意大利",
  "La Damnation de Faust": "浮士德的沉沦", "Les Troyens": "特洛伊人",
  "Cavalleria Rusticana": "乡村骑士", "Pagliacci": "丑角",
  "Manon Lescaut": "玛侬·莱斯科", "Gianni Schicchi": "贾尼·斯基基",
  "Suor Angelica": "修女安杰丽卡", "Il Tabarro": "外套",
  "L'elisir d'amore": "爱之甘醇", "Lucia di Lammermoor": "拉美莫尔的露琪亚",
  "Norma": "诺尔玛", "I Puritani": "清教徒", "La Sonnambula": "梦游女",
  "Il Trovatore": "游吟诗人", "Un Ballo in Maschera": "假面舞会",
  "Don Carlo": "唐·卡洛", "Falstaff": "法尔斯塔夫", "Macbeth": "麦克白",
  "Simon Boccanegra": "西蒙·波卡涅格拉", "La Forza del Destino": "命运之力",
  "Die Fledermaus": "蝙蝠", "The Merry Widow": "风流寡妇",
  "Orpheus in the Underworld": "地狱中的奥菲欧", "La Belle Hélène": "美丽的海伦",
  "Hansel and Gretel": "韩塞尔与格莱特", "Hänsel und Gretel": "韩塞尔与格莱特",
  "The Bartered Bride": "被出卖的新娘", "Rusalka": "水仙女",
  "Jenůfa": "耶努发", "Káťa Kabanová": "卡佳·卡巴诺娃",
  "Bluebeard's Castle": "蓝胡子公爵的城堡", "Wozzeck": "沃采克", "Lulu": "璐璐",
  "Peter Grimes": "彼得·格莱姆斯", "Billy Budd": "比利·巴德",
  "The Turn of the Screw": "螺丝在拧紧", "A Midsummer Night's Dream": "仲夏夜之梦",
  "Dido and Aeneas": "狄朵与埃涅阿斯", "The Fairy Queen": "仙后",
  "Acis and Galatea": "阿西斯与加拉忒亚", "Semele": "塞墨勒",
  "Rinaldo": "里纳尔多", "Giulio Cesare": "凯撒大帝", "Ariodante": "阿里奥丹特",
  "Alcina": "阿尔奇娜", "Orlando": "奥兰多", "Xerxes": "薛西斯",
  "L'Orfeo": "奥菲欧", "Il Ritorno d'Ulisse": "尤利西斯归乡",
  "L'incoronazione di Poppea": "波佩亚的加冕", "Dido's Lament": "狄朵的哀歌", "Songs My Mother Taught Me": "母亲教我的歌",
  "Rhapsody on a Theme of Paganini": "帕格尼尼主题狂想曲", "Lilacs": "丁香",
  "How Fair This Spot": "这里多好", "Zdes' khorosho": "这里多好", "Sunshine Over Tashkurgan": "阳光照耀着塔什库尔干",
  "He Zhanhao": "何占豪", "Rachmaninov": "拉赫玛尼诺夫", "The Blue Danube": "蓝色多瑙河",
  "An der schönen blauen Donau": "蓝色多瑙河", "Frühlingsstimmen": "春之声圆舞曲",
  "Pavane pour une infante défunte": "悼念公主的帕凡舞曲",
  "Une barque sur l'océan": "海上孤舟", "Gymnopédie": "裸体歌舞",
  "Waltz of the Flowers": "花之圆舞曲", "Promenade": "漫步", "La Valse": "圆舞曲", "Pavane": "帕凡舞曲",
  "Rapsodie espagnole": "西班牙狂想曲", "Love the Magician": "魔术师之恋",
  "Sérénade grotesque": "怪诞小夜曲", "Menuet antique": "古风小步舞曲",
  "Jeux d'eau": "水之嬉戏", "Sonatine": "小奏鸣曲", "Complete Works for Solo Piano": "钢琴独奏作品全集",
  "The Complete Solo Piano Works": "钢琴独奏作品全集",
  "Complete Piano Works": "钢琴作品全集", "Solo Piano": "钢琴独奏", "Préludes": "前奏曲集", "Preludes": "前奏曲集",
  "Études-Tableaux": "练习曲-音画", "Etudes-Tableaux": "练习曲-音画",
  "Moments musicaux": "音乐瞬间", "练习曲-Tableaux": "练习曲-音画", "Tableaux": "音画", "Most Popular Pieces": "最受欢迎作品", "Chen Gang": "陈钢",
};
function localizeWorks(text) {
  let out = text;
  for (const k of Object.keys(WORKS).sort((a, b) => b.length - a.length)) {
    if (out.includes(k) && !out.includes(WORKS[k])) out = out.split(k).join(WORKS[k]);
  }
  return out;
}

// 别名层：按作品号识别名曲别名，无作曲家上下文不乱加
const ALIASES = [
  { opus: "Op. 95", genre: "交响曲", alias: "自新世界", composer: "Dvořák" },
  { opus: "Op. 73", genre: "钢琴协奏曲", alias: "皇帝", composer: "Beethoven" },
  { opus: "Op. 55", genre: "交响曲", alias: "英雄", composer: "Beethoven" },
  { opus: "Op. 68", genre: "交响曲", alias: "田园", composer: "Beethoven" },
  { opus: "Op. 125", genre: "交响曲", alias: "合唱", composer: "Beethoven" },
  { opus: "Op. 67", genre: "交响曲", alias: "命运", composer: "Beethoven" },
  { opus: "Op. 93", genre: "交响曲", alias: "节奏", composer: "Beethoven" },
  { opus: "Op. 27", genre: "奏鸣曲", alias: "月光", composer: "Beethoven" },
  { opus: "Op. 13", genre: "奏鸣曲", alias: "悲怆", composer: "Beethoven" },
  { opus: "Op. 57", genre: "奏鸣曲", alias: "热情", composer: "Beethoven" },
  { opus: "Op. 47", genre: "奏鸣曲", alias: "克鲁采", composer: "Beethoven" },
  { opus: "Op. 74", genre: "四重奏", alias: "竖琴", composer: "Beethoven" },
  { opus: "Op. 59", genre: "四重奏", alias: "拉祖莫夫斯基", composer: "Beethoven" },
  { opus: "Op. 36", genre: "交响曲", alias: "冬日之梦", composer: "Tchaikovsky" },
  { opus: "Op. 74", genre: "交响曲", alias: "悲怆", composer: "Beethoven" },
  { opus: "Op. 64", genre: "小提琴协奏曲", alias: "" },
  { opus: "Op. 35", genre: "小提琴协奏曲", alias: "", composer: "Tchaikovsky" },
  { opus: "Op. 77", genre: "小提琴协奏曲", alias: "" },
  { opus: "Op. 83", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 15", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 54", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 16", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 18", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 30", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 23", genre: "钢琴协奏曲", alias: "" },
  { opus: "Op. 35", genre: "交响曲", alias: "波兰", composer: "Tchaikovsky" },
  { opus: "Op. 88", genre: "交响曲", alias: "" },
  { opus: "Op. 60", genre: "交响曲", alias: "列宁格勒", composer: "Shostakovich" },
  { opus: "Op. 47", genre: "交响曲", alias: "", composer: "Beethoven" },
  { opus: "Op. 93", genre: "钢琴协奏曲", alias: "", composer: "Beethoven" },
  { opus: "Op. 114", genre: "歌剧", alias: "水仙女", composer: "Dvořák" },
];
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
const GENRES = { "Sinfonia Concertante": "协奏交响曲", "String Quartet": "弦乐四重奏",
  "Piano Quartet": "钢琴四重奏", "Piano Quintet": "钢琴五重奏", "Piano Trio": "钢琴三重奏",
  "String Trio": "弦乐三重奏", "Wind Quintet": "木管五重奏", "Concerto Grosso": "大协奏曲",
  "Concerto": "协奏曲", "Symphony": "交响曲", "Sinfonia": "交响曲", "Sonata": "奏鸣曲",
  "Sonatina": "小奏鸣曲", "Quartet": "四重奏", "Quintet": "五重奏", "Sextet": "六重奏",
  "Septet": "七重奏", "Octet": "八重奏", "Trio": "三重奏", "Duo": "二重奏",
  "Serenade": "小夜曲", "Suite": "组曲", "Overture": "序曲", "Rondo": "回旋曲",
  "Adagio": "柔板", "Prelude": "前奏曲", "Prélude": "前奏曲", "Fugue": "赋格",
  "Toccata": "托卡塔", "Fantasia": "幻想曲", "Fantasy": "幻想曲", "Ballade": "叙事曲",
  "Scherzo": "谐谑曲", "Nocturne": "夜曲", "Etude": "练习曲", "Étude": "练习曲",
  "Waltz": "圆舞曲", "Mazurka": "玛祖卡", "Polonaise": "波罗乃兹", "Rhapsody": "狂想曲",
  "Variations": "变奏曲", "Divertimento": "嬉游曲", "Cassation": "嬉游曲",
  "Bagatelle": "小品", "Impromptu": "即兴曲", "Capriccio": "随想曲", "Intermezzo": "间奏曲",
  "Romance": "浪漫曲", "Elegy": "挽歌", "Aria": "咏叹调", "Chorus": "合唱",
  "Mass": "弥撒", "Requiem": "安魂曲", "Cantata": "康塔塔", "Oratorio": "清唱剧",
  "Opera": "歌剧", "Ballet": "芭蕾", "Symphonic Poem": "交响诗", "Tone Poem": "交响诗",
  "March": "进行曲", "Dance": "舞曲", "Minuet": "小步舞曲", "Gavotte": "加沃特",
  "Sarabande": "萨拉班德", "Allemande": "阿勒曼德", "Courante": "库朗特", "Gigue": "吉格",
  "Chaconne": "恰空", "Passacaglia": "帕萨卡利亚", "Barcarolle": "船歌", "Berceuse": "摇篮曲",
  "Humoresque": "幽默曲", "Vocalise": "练声曲", "Lullaby": "摇篮曲" };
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
