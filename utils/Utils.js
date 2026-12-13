// Optimized Utils with performance improvements and caching
const Utils = {
	// Cache for frequently used operations
	_colorCache: new Map(),
	_normalizeCache: new Map(),

	addQueueListener(callback) {
		Spicetify.Player.origin._events.addListener("queue_update", callback);
	},

	removeQueueListener(callback) {
		Spicetify.Player.origin._events.removeListener("queue_update", callback);
	},

	convertIntToRGB(colorInt, div = 1) {
		const cacheKey = `${colorInt}_${div}`;

		if (this._colorCache.has(cacheKey)) {
			return this._colorCache.get(cacheKey);
		}

		const r = Math.round(((colorInt >>> 16) & 0xff) / div);
		const g = Math.round(((colorInt >>> 8) & 0xff) / div);
		const b = Math.round((colorInt & 0xff) / div);

		const result = `rgb(${r},${g},${b})`;

		// Cache result (limit cache size)
		if (this._colorCache.size > 100) {
			const firstKey = this._colorCache.keys().next().value;
			this._colorCache.delete(firstKey);
		}
		this._colorCache.set(cacheKey, result);

		return result;
	},
	/**
	 * @param {string} s
	 * @param {boolean} emptySymbol
	 * @returns {string}
	 */
	normalize(s, emptySymbol = true) {
		const cacheKey = `${s}_${emptySymbol}`;

		if (this._normalizeCache.has(cacheKey)) {
			return this._normalizeCache.get(cacheKey);
		}

		// Optimized: use a single pass with compiled regex
		const replacements = [
			[/（/g, "("],
			[/）/g, ")"],
			[/【/g, "["],
			[/】/g, "]"],
			[/。/g, ". "],
			[/；/g, "; "],
			[/：/g, ": "],
			[/？/g, "? "],
			[/！/g, "! "],
			[/、|，/g, ", "],
			[/'|'|′|＇/g, "'"],
			[/"|"/g, '"'],
			[/〜/g, "~"],
			[/·|・/g, "•"]
		];

		let result = s;
		for (const [regex, replacement] of replacements) {
			result = result.replace(regex, replacement);
		}

		if (emptySymbol) {
			result = result.replace(/[-/]/g, " ");
		}

		result = result.replace(/\s+/g, " ").trim();

		// Cache result (limit cache size to prevent memory leaks)
		if (this._normalizeCache.size > 200) {
			const firstKey = this._normalizeCache.keys().next().value;
			this._normalizeCache.delete(firstKey);
		}
		this._normalizeCache.set(cacheKey, result);

		return result;
	},
	/**
	 * Check if the specified string contains Han character.
	 *
	 * @param {string} s
	 * @returns {boolean}
	 */
	containsHanCharacter(s) {
		const hanRegex = /\p{Script=Han}/u;
		return hanRegex.test(s);
	},
	/**
	 * Singleton Translator instance for {@link toSimplifiedChinese}.
	 *
	 * @type {Translator | null}
	 */
	set translator(translator) {
		this._translatorInstance = translator;
	},
	_translatorInstance: null,
	/**
	 * Convert all Han characters to Simplified Chinese.
	 *
	 * Choosing Simplified Chinese makes the converted result more accurate,
	 * as the conversion from SC to TC may have multiple possibilities,
	 * while the conversion from TC to SC usually has only one possibility.
	 *
	 * @param {string} s
	 * @returns {Promise<string>}
	 */
	async toSimplifiedChinese(s) {
		// create a singleton Translator instance
		if (!this._translatorInstance) this.translator = new Translator("zh", true);

		// translate to Simplified Chinese
		// as Traditional Chinese differs between HK and TW, forcing to use OpenCC standard
		return this._translatorInstance.convertChinese(s, "t", "cn");
	},
	removeSongFeat(s) {
		return (
			s
				.replace(/-\s+(feat|with|prod).*/i, "")
				.replace(/(\(|\[)(feat|with|prod)\.?\s+.*(\)|\])$/i, "")
				.trim() || s
		);
	},
	removeExtraInfo(s) {
		return s.replace(/\s-\s.*/, "");
	},
	capitalize(s) {
		return s.replace(/^(\w)/, ($1) => $1.toUpperCase());
	},
	// Cache for language detection results
	_langDetectCache: new Map(),

	_cacheLanguageResult(cacheKey, result) {
		if (this._langDetectCache.size > 100) {
			const firstKey = this._langDetectCache.keys().next().value;
			this._langDetectCache.delete(firstKey);
		}
		this._langDetectCache.set(cacheKey, result);
	},

	detectLanguage(lyrics) {
		if (!Array.isArray(lyrics) || lyrics.length === 0) {
			// Debug logging
			if (window.lyricsPlusDebug) {
				console.log("detectLanguage: No lyrics provided", { lyrics });
			}
			return null;
		}

		// Create cache key from lyrics text (prefer originalText if any line has been translated)
		const hasOriginalText = lyrics.some((line) => line?.originalText);
		const extractLineText = (line) => {
			const val = hasOriginalText ? line?.originalText || line?.text : line?.text;
			if (typeof val === "string") return val;
			if (Array.isArray(val)) return val.map((w) => w?.word || "").join("");
			return "";
		};
		const rawLyrics = lyrics.map(extractLineText).join(" ");

		const cacheKey = rawLyrics.substring(0, 200); // Use first 200 chars as cache key

		if (this._langDetectCache.has(cacheKey)) {
			return this._langDetectCache.get(cacheKey);
		}

		const kanaRegex = /[\u3001-\u3003\u3005\u3007\u301d-\u301f\u3021-\u3035\u3038-\u303a\u3040-\u30ff\uff66-\uff9f]/u;
		const hangulRegex = /[\u3131-\u314e\u314f-\u3163\uac00-\ud7a3]/u;
		const simpRegex =
			/[万与丑专业丛东丝丢两严丧个丬丰临为丽举么义乌乐乔习乡书买乱争于亏云亘亚产亩亲亵亸亿仅从仑仓仪们价众优伙会伛伞伟传伤伥伦伧伪伫体余佣佥侠侣侥侦侧侨侩侪侬俣俦俨俩俪俭债倾偬偻偾偿傥傧储傩儿兑兖党兰关兴兹养兽冁内冈册写军农冢冯冲决况冻净凄凉凌减凑凛几凤凫凭凯击凼凿刍划刘则刚创删别刬刭刽刿剀剂剐剑剥剧劝办务劢动励劲劳势勋勐勚匀匦匮区医华协单卖卢卤卧卫却卺厂厅历厉压厌厍厕厢厣厦厨厩厮县参叆叇双发变叙叠叶号叹叽吁后吓吕吗吣吨听启吴呒呓呕呖呗员呙呛呜咏咔咙咛咝咤咴咸哌响哑哒哓哔哕哗哙哜哝哟唛唝唠唡唢唣唤唿啧啬啭啮啰啴啸喷喽喾嗫呵嗳嘘嘤嘱噜噼嚣嚯团园囱围囵国图圆圣圹场坂坏块坚坛坜坝坞坟坠垄垅垆垒垦垧垩垫垭垯垱垲垴埘埙埚埝埯堑堕塆墙壮声壳壶壸处备复够头夸夹夺奁奂奋奖奥妆妇妈妩妪妫姗姜娄娅娆娇娈娱娲娴婳婴婵婶媪嫒嫔嫱嬷孙学孪宁宝实宠审宪宫宽宾寝对寻导寿将尔尘尧尴尸尽层屃屉届属屡屦屿岁岂岖岗岘岙岚岛岭岳岽岿峃峄峡峣峤峥峦崂崃崄崭嵘嵚嵛嵝嵴巅巩巯币帅师帏帐帘帜带帧帮帱帻帼幂幞干并广庄庆庐庑库应庙庞废庼廪开异弃张弥弪弯弹强归当录彟彦彻径徕御忆忏忧忾怀态怂怃怄怅怆怜总怼怿恋恳恶恸恹恺恻恼恽悦悫悬悭悯惊惧惨惩惫惬惭惮惯愍愠愤愦愿慑慭憷懑懒懔戆戋戏戗战戬户扎扑扦执扩扪扫扬扰抚抛抟抠抡抢护报担拟拢拣拥拦拧拨择挂挚挛挜挝挞挟挠挡挢挣挤挥挦捞损捡换捣据捻掳掴掷掸掺掼揸揽揿搀搁搂搅携摄摅摆摇摈摊撄撑撵撷撸撺擞攒敌敛数斋斓斗斩断无旧时旷旸昙昼昽显晋晒晓晔晕晖暂暧札术朴机杀杂权条来杨杩杰极构枞枢枣枥枧枨枪枫枭柜柠柽栀栅标栈栉栊栋栌栎栏树栖样栾桊桠桡桢档桤桥桦桧桨桩梦梼梾检棂椁椟椠椤椭楼榄榇榈榉槚槛槟槠横樯樱橥橱橹橼檐檩欢欤欧歼殁殇残殒殓殚殡殴毁毂毕毙毡毵氇气氢氩氲汇汉污汤汹沓沟没沣沤沥沦沧沨沩沪沵泞泪泶泷泸泺泻泼泽泾洁洒洼浃浅浆浇浈浉浊测浍济浏浐浑浒浓浔浕涂涌涛涝涞涟涠涡涢涣涤润涧涨涩淀渊渌渍渎渐渑渔渖渗温游湾湿溃溅溆溇滗滚滞滟滠满滢滤滥滦滨滩滪漤潆潇潋潍潜潴澜濑濒灏灭灯灵灾灿炀炉炖炜炝点炼炽烁烂烃烛烟烦烧烨烩烫烬热焕焖焘煅煳熘爱爷牍牦牵牺犊犟状犷犸犹狈狍狝狞独狭狮狯狰狱狲猃猎猕猡猪猫猬献獭玑玙玚玛玮环现玱玺珉珏珐珑珰珲琎琏琐琼瑶瑷璇璎瓒瓮瓯电画畅畲畴疖疗疟疠疡疬疮疯疱疴痈痉痒痖痨痪痫痴瘅瘆瘗瘘瘪瘫瘾瘿癞癣癫癯皑皱皲盏盐监盖盗盘眍眦眬着睁睐睑瞒瞩矫矶矾矿砀码砖砗砚砜砺砻砾础硁硅硕硖硗硙硚确硷碍碛碜碱碹磙礼祎祢祯祷祸禀禄禅离秃秆种积称秽秾稆税稣稳穑穷窃窍窑窜窝窥窦窭竖竞笃笋笔笕笺笼笾筑筚筛筜筝筹签简箓箦箧箨箩箪箫篑篓篮篱簖籁籴类籼粜粝粤粪粮糁糇紧絷纟纠纡红纣纤纥约级纨纩纪纫纬纭纮纯纰纱纲纳纴纵纶纷纸纹纺纻纼纽纾线绀绁绂练组绅细织终绉绊绋绌绍绎经绐绑绒结绔绕绖绗绘给绚绛络绝绞统绠绡绢绣绤绥绦继绨绩绪绫绬续绮绯绰绱绲绳维绵绶绷绸绹绺绻综绽绾绿缀缁缂缃缄缅缆缇缈缉缊缋缌缍缎缏缐缑缒缓缔缕编缗缘缙缚缛缜缝缞缟缠缡缢缣缤缥缦缧缨缩缪缫缬缭缮缯缰缱缲缳缴缵罂网罗罚罢罴羁羟羡翘翙翚耢耧耸耻聂聋职聍联聵聽聰肅腸膚膁腎腫脹脅膽勝朧腖臚脛膠脈膾髒臍腦膿臠腳脫腡臉臘醃膕齶膩靦膃騰臏臢輿艤艦艙艫艱豔艸藝節羋薌蕪蘆蓯葦藶莧萇蒼苧蘇檾蘋莖蘢蔦塋煢繭荊薦薘莢蕘蓽蕎薈薺蕩榮葷滎犖熒蕁藎蓀蔭蕒葒葤藥蒞蓧萊蓮蒔萵薟獲蕕瑩鶯蓴蘀蘿螢營縈蕭薩蔥蕆蕢蔣蔞藍薊蘺蕷鎣驀薔蘞藺藹蘄蘊藪槁蘚虜慮虛蟲虯虮雖蝦蠆蝕蟻螞蠶蠔蜆蠱蠣蟶蠻蟄蛺蟯螄蠐蛻蝸蠟蠅蟈蟬蠍螻蠑螿蟎蠨釁銜補襯袞襖嫋褘襪襲襏裝襠褌褳襝褲襇褸襤繈襴見觀覎規覓視覘覽覺覬覡覿覥覦覯覲覷觴觸觶讋譽謄訁計訂訃認譏訐訌討讓訕訖訓議訊記訒講諱謳詎訝訥許訛論訩訟諷設訪訣證詁訶評詛識詗詐訴診詆謅詞詘詔詖譯詒誆誄試詿詩詰詼誠誅詵話誕詬詮詭詢詣諍該詳詫諢詡譸誡誣語誚誤誥誘誨誑說誦誒請諸諏諾讀諑誹課諉諛誰諗調諂諒諄誶談誼謀諶諜謊諫諧謔謁謂諤諭諼讒諮諳諺諦謎諞諝謨讜謖謝謠謗諡謙謐謹謾謫譾謬譚譖譙讕譜譎讞譴譫讖穀豶貝貞負貟貢財責賢敗賬貨質販貪貧貶購貯貫貳賤賁貰貼貴貺貸貿費賀貽賊贄賈賄貲賃賂贓資賅贐賕賑賚賒賦賭齎贖賞賜贔賙賡賠賧賴賵贅賻賺賽賾贗讚贇贈贍贏贛赬趙趕趨趲躉躍蹌蹠躒踐躂蹺蹕躚躋踴躊蹤躓躑躡蹣躕躥躪躦軀車軋軌軑軔轉軛輪軟轟軲軻轤軸軹軼軤軫轢軺輕軾載輊轎輈輇輅較輒輔輛輦輩輝輥輞輬輟輜輳輻輯轀輸轡轅轄輾轆轍轔辯辮邊遼達遷過邁運還這進遠違連遲邇逕跡適選遜遞邐邏遺遙鄧鄺鄔郵鄒鄴鄰鬱郤郟鄶鄭鄆酈鄖鄲醞醱醬釅釃釀釋裏钜鑒鑾鏨釓釔針釘釗釙釕釷釺釧釤鈒釩釣鍆釹鍚釵鈃鈣鈈鈦鈍鈔鍾鈉鋇鋼鈑鈐鑰欽鈞鎢鉤鈧鈁鈥鈄鈕鈀鈺錢鉦鉗鈷缽鈳鉕鈽鈸鉞鑽鉬鉭鉀鈿鈾鐵鉑鈴鑠鉛鉚鈰鉉鉈鉍鈹鐸鉶銬銠鉺銪鋏鋣鐃銍鐺銅鋁銱銦鎧鍘銖銑鋌銩銛鏵銓鉿銚鉻銘錚銫鉸銥鏟銃鐋銨銀銣鑄鐒鋪鋙錸鋱鏈鏗銷鎖鋰鋥鋤鍋鋯鋨鏽銼鋝鋒鋅鋶鐦鐧銳銻鋃鋟鋦錒錆鍺錯錨錡錁錕錩錫錮鑼錘錐錦鍁錈錇錟錠鍵鋸錳錙鍥鍈鍇鏘鍶鍔鍤鍬鍾鍛鎪鍠鍰鎄鍍鎂鏤鎡鏌鎮鎛鎘鑷鐫鎳鎿鎦鎬鎊鎰鎔鏢鏜鏍鏰鏞鏡鏑鏃鏇鏐鐔钁鐐鏷鑥鐓鑭鐠鑹鏹鐙鑊鐳鐶鐲鐮鐿鑔鑣鑞鑲長門閂閃閆閈閉問闖閏闈閑閎間閔閌悶閘鬧閨聞闼閩閭闓閥閣閡閫鬮閱閬闍閾閹閶鬩閿閽閻閼闡闌闃闠闊闋闔闐闒闕闞闤隊陽陰陣階際陸隴陳陘陝隉隕險隨隱隸雋難雛讎靂霧霽黴靄靚靜靨韃鞽韉韝韋韌韍韓韙韞韜韻页顶顷顸项顺须顼顽顾顿颀颁颂颃预颅领颇颈颉颊颋颌颍颎颏颐频颒颓颔颕颖颗题颙颚颛颜额颞颟颠颡颢颣颤颥颦颧风飏飐飑飒飓飔飕飖飗飘飙飚飞飨餍饤饥饦饧饨饩饪饫饬饭饮饯饰饱饲饳饴饵饶饷饸饹饺饻饼饽饾饿馀馁馂馃馄馅馆馇馈馉馊馋馌馍馎馏馐馑馒馓馔馕马驭驮驯驰驱驲驳驴驵驶驷驸驹驺驻驼驽驾驿骀骁骂骃骄骅骆骇骈骉骊骋验骍骎骏骐骑骒骓骔骕骖骗骘骙骚骛骜骝骞骟骠骡骢骣骤骥骦骧髅髋髌鬓魇魉鱼鱽鱾鱿鲀鲁鲂鲄鲅鲆鲇鲈鲉鲊鲋鲌鲍鲎鲏鲐鲑鲒鲓鲔鲕鲖鲗鲘鲙鲚鲛鲜鲝鲞鲟鲠鲡鲢鲣鲤鲥鲦鲧鲨鲩鲪鲫鲬鲭鲮鲯鲰鲱鲲鲳鲴鲵鲶鲷鲸鲹鲺鲻鲼鲽鲾鲿鳀鳁鳂鳃鳄鳅鳆鳇鳈鳉鳊鳋鳌鳍鳎鳏鳐鳑鳒鳓鳔鳕鳖鳗鳘鳙鳛鳜鳝鳞鳟鳠鳡鳢鳣鸟鸠鸡鸢鸣鸤鸥鸦鸧鸨鸩鸪鸫鸬鸭鸮鸯鸰鸱鸲鸳鸴鸵鸶鸷鸸鸹鸺鸻鸼鸽鸾鸿鹀鹁鹂鹃鹄鹅鹆鹇鹈鹉鹊鹋鹌鹍鹎鹏鹐鹑鹒鹓鹔鹕鹖鹗鹘鹚鹛鹜鹝鹞鹟鹠鹡鹢鹣鹤鹥鹦鹧鹨鹩鹪鹫鹬鹭鹯鹰鹱鹲鹳鹴鹾麦麸黄黉黡黩黪黾鼋鼌鼍鼗鼹齄齐齑齿龀龁龂龃龄龅龆龇龈龉龊龋龌龙龚龛龟志制咨只里系范松没尝尝闹面准钟别闲干尽脏拼]/u;
		const tradRegex =
			/[萬與醜專業叢東絲丟兩嚴喪個爿豐臨為麗舉麼義烏樂喬習鄉書買亂爭於虧雲亙亞產畝親褻嚲億僅從侖倉儀們價眾優夥會傴傘偉傳傷倀倫傖偽佇體餘傭僉俠侶僥偵側僑儈儕儂俁儔儼倆儷儉債傾傯僂僨償儻儐儲儺兒兌兗黨蘭關興茲養獸囅內岡冊寫軍農塚馮衝決況凍淨淒涼淩減湊凜幾鳳鳧憑凱擊氹鑿芻劃劉則剛創刪別剗剄劊劌剴劑剮劍剝劇勸辦務勱動勵勁勞勣勳猛勩勻匭匱區醫華協單賣盧鹵臥衛卻巹廠廳曆厲壓厭厙廁廂厴廈廚廄廝縣參靉靆雙發變敘疊葉號歎嘰籲後嚇呂嗎唚噸聽啟吳嘸囈嘔嚦唄員咼嗆嗚詠哢嚨嚀噝吒噅鹹呱響啞噠嘵嗶噦嘩噲嚌噥喲嘜嗊嘮啢嗩唕喚呼嘖嗇囀齧囉嘽嘯噴嘍嚳囁嗬噯噓嚶囑嚕劈囂謔團園囪圍圇國圖圓聖壙場阪壞塊堅壇壢壩塢墳墜壟壟壚壘墾坰堊墊埡墶壋塏堖塒塤堝墊垵塹墮壪牆壯聲殼壺壼處備複夠頭誇夾奪奩奐奮獎奧妝婦媽嫵嫗媯姍薑婁婭嬈嬌孌娛媧嫻嫿嬰嬋嬸媼嬡嬪嬙嬤孫學孿寧寶實寵審憲宮寬賓寢對尋導壽將爾塵堯尷屍盡層屭屜屆屬屢屨嶼歲豈嶇崗峴嶴嵐島嶺嶽崠巋嶨嶧峽嶢嶠崢巒嶗崍嶮嶄嶸嶔崳嶁脊巔鞏巰幣帥師幃帳簾幟帶幀幫幬幘幗冪襆幹並廣莊慶廬廡庫應廟龐廢廎廩開異棄張彌弳彎彈強歸當錄彠彥徹徑徠禦憶懺憂愾懷態慫憮慪悵愴憐總懟懌戀懇惡慟懨愷惻惱惲悅愨懸慳憫驚懼慘懲憊愜慚憚慣湣慍憤憒願懾憖怵懣懶懍戇戔戲戧戰戬戶紮撲扡執擴捫掃揚擾撫拋摶摳掄搶護報擔擬攏揀擁攔擰撥擇掛摯攣掗撾撻挾撓擋撟掙擠揮撏撈損撿換搗據撚擄摑擲撣摻摜摣攬撳攙擱摟攪攜攝攄擺搖擯攤攖撐攆擷擼攛擻攢敵斂數齋斕鬥斬斷無舊時曠暘曇晝曨顯晉曬曉曄暈暉暫曖劄術樸機殺雜權條來楊榪傑極構樅樞棗櫪梘棖槍楓梟櫃檸檉梔柵標棧櫛櫳棟櫨櫟欄樹棲樣欒棬椏橈楨檔榿橋樺檜槳樁夢檮棶檢欞槨櫝槧欏橢樓欖櫬櫚櫸檟檻檳櫧橫檣櫻櫫櫥櫓櫞簷檁歡歟歐殲歿殤殘殞殮殫殯毆毀轂畢斃氈毿氌氣氫氬氲彙漢汙湯洶遝溝沒灃漚瀝淪滄渢溈滬濔濘淚澩瀧瀘濼瀉潑澤涇潔灑窪浹淺漿澆湞溮濁測澮濟瀏滻渾滸濃潯濜塗湧濤澇淶漣潿渦溳渙滌潤澗漲澀澱淵淥漬瀆漸澠漁瀋滲溫遊灣濕潰濺漵漊潷滾滯灩灄滿瀅濾濫灤濱灘澦濫瀠瀟瀲濰潛瀦瀾瀨瀕灝滅燈靈災燦煬爐燉煒熗點煉熾爍爛烴燭煙煩燒燁燴燙燼熱煥燜燾煆糊溜愛爺牘犛牽犧犢強狀獷獁猶狽麅獮獰獨狹獅獪猙獄猻獫獵獼玀豬貓蝟獻獺璣璵瑒瑪瑋環現瑲璽瑉玨琺瓏璫琿璡璉瑣瓊瑤璦璿瓔瓚甕甌電畫暢佘疇癤療瘧癘瘍鬁瘡瘋皰屙癰痙癢瘂癆瘓癇癡癉瘮瘞瘺癟癱癮癭癩癬癲臒皚皺皸盞鹽監蓋盜盤瞘眥矓著睜睞瞼瞞矚矯磯礬礦碭碼磚硨硯碸礪礱礫礎硜矽碩硤磽磑礄確鹼礙磧磣堿镟滾禮禕禰禎禱禍稟祿禪離禿稈種積稱穢穠穭稅穌穩穡窮竊竅窯竄窩窺竇窶豎競篤筍筆筧箋籠籩築篳篩簹箏籌簽簡籙簀篋籜籮簞簫簣簍籃籬籪籟糴類秈糶糲粵糞糧糝餱緊縶糸糾紆紅紂纖紇約級紈纊紀紉緯紜紘純紕紗綱納紝縱綸紛紙紋紡紵紖紐紓線紺絏紱練組紳細織終縐絆紼絀紹繹經紿綁絨結絝繞絰絎繪給絢絳絡絕絞統綆綃絹繡綌綏絛繼綈績緒綾緓續綺緋綽緔緄繩維綿綬繃綢綯綹綣綜綻綰綠綴緇緙緗緘緬纜緹緲緝縕繢緦綞緞緶線緱縋緩締縷編緡緣縉縛縟縝縫縗縞纏縭縊縑繽縹縵縲纓縮繆繅纈繚繕繒韁繾繰繯繳纘罌網羅罰罷羆羈羥羨翹翽翬耮耬聳恥聶聾職聹聯聵聽聰肅腸膚膁腎腫脹脅膽勝朧腖臚脛膠脈膾髒臍腦膿臠腳脫腡臉臘醃膕齶膩靦膃騰臏臢輿艤艦艙艫艱豔艸藝節羋薌蕪蘆蓯葦藶莧萇蒼苧蘇檾蘋莖蘢蔦塋煢繭荊薦薘莢蕘蓽蕎薈薺蕩榮葷滎犖熒蕁藎蓀蔭蕒葒葤藥蒞蓧萊蓮蒔萵薟獲蕕瑩鶯蓴蘀蘿螢營縈蕭薩蔥蕆蕢蔣蔞藍薊蘺蕷鎣驀薔蘞藺藹蘄蘊藪槁蘚虜慮虛蟲虯虮雖蝦蠆蝕蟻螞蠶蠔蜆蠱蠣蟶蠻蟄蛺蟯螄蠐蛻蝸蠟蠅蟈蟬蠍螻蠑螿蟎蠨釁銜補襯袞襖嫋褘襪襲襏裝襠褌褳襝褲襇褸襤繈襴見觀覎規覓視覘覽覺覬覡覿覥覦覯覲覷觴觸觶讋譽謄訁計訂訃認譏訐訌討讓訕訖訓議訊記訒講諱謳詎訝訥許訛論訩訟諷設訪訣證詁訶評詛識詗詐訴診詆謅詞詘詔詖譯詒誆誄試詿詩詰詼誠誅詵話誕詬詮詭詢詣諍該詳詫諢詡譸誡誣語誚誤誥誘誨誑說誦誒請諸諏諾讀諑誹課諉諛誰諗調諂諒諄誶談誼謀諶諜謊諫諧謔謁謂諤諭諼讒諮諳諺諦謎諞諝謨讜謖謝謠謗諡謙謐謹謾謫譾謬譚譖譙讕譜譎讞譴譫讖穀豶貝貞負貟貢財責賢敗賬貨質販貪貧貶購貯貫貳賤賁貰貼貴貺貸貿費賀貽賊贄賈賄貲賃賂贓資賅贐賕賑賚賒賦賭齎贖賞賜贔賙賡賠賧賴賵贅賻賺賽賾贗讚贇贈贍贏贛赬趙趕趨趲躉躍蹌蹠躒踐躂蹺蹕躚躋踴躊蹤躓躑躡蹣躕躥躪躦軀車軋軌軑軔轉軛輪軟轟軲軻轤軸軹軼軤軫轢軺輕軾載輊轎輈輇輅較輒輔輛輦輩輝輥輞輬輟輜輳輻輯轀輸轡轅轄輾轆轍轔辯辮邊遼達遷過邁運還這進遠違連遲邇逕跡適選遜遞邐邏遺遙鄧鄺鄔郵鄒鄴鄰鬱郤郟鄶鄭鄆酈鄖鄲醞醱醬釅釃釀釋裏钜鑒鑾鏨釓釔針釘釗釙釕釷釺釧釤鈒釩釣鍆釹鍚釵鈃鈣鈈鈦鈍鈔鍾鈉鋇鋼鈑鈐鑰欽鈞鎢鉤鈧鈁鈥鈄鈕鈀鈺錢鉦鉗鈷缽鈳鉕鈽鈸鉞鑽鉬鉭鉀鈿鈾鐵鉑鈴鑠鉛鉚鈰鉉鉈鉍鈹鐸鉶銬銠鉺銪鋏鋣鐃銍鐺銅鋁銱銦鎧鍘銖銑鋌銩銛鏵銓鉿銚鉻銘錚銫鉸銥鏟銃鐋銨銀銣鑄鐒鋪鋙錸鋱鏈鏗銷鎖鋰鋥鋤鍋鋯鋨鏽銼鋝鋒鋅鋶鐦鐧銳銻鋃鋟鋦錒錆鍺錯錨錡錁錕錩錫錮鑼錘錐錦鍁錈錇錟錠鍵鋸錳錙鍥鍈鍇鏘鍶鍔鍤鍬鍾鍛鎪鍠鍰鎄鍍鎂鏤鎡鏌鎮鎛鎘鑷鐫鎳鎿鎦鎬鎊鎰鎔鏢鏜鏍鏰鏞鏡鏑鏃鏇鏐鐔钁鐐鏷鑥鐓鑭鐠鑹鏹鐙鑊鐳鐶鐲鐮鐿鑔鑣鑞鑲長門閂閃閆閈閉問闖閏闈閑閎間閔閌悶閘鬧閨聞闼閩閭闓閥閣閡閫鬮閱閬闍閾閹閶鬩閿閽閻閼闡闌闃闠闊闋闔闐闒闕闞闤隊陽陰陣階際陸隴陳陘陝隉隕險隨隱隸雋難雛讎靂霧霽黴靄靚靜靨韃鞽韉韝韋韌韍韓韙韞韜韻页顶顷顸项顺须顼顽顾顿颀颁颂颃预颅领颇颈颉颊颋颌颍颎颏颐频颒颓颔颕颖颗题颙颚颛颜额颞颟颠颡颢颣颤颥颦颧风飏飐飑飒飓飔飕飖飗飘飙飚飞飨餍饤饥饦饧饨饩饪饫饬饭饮饯饰饱饲饳饴饵饶饷饸饹饺饻饼饽饾饿馀馁馂馃馄馅馆馇馈馉馊馋馌馍馎馏馐馑馒馓馔馕马驭驮驯驰驱驲驳驴驵驶驷驸驹驺驻驼驽驾驿骀骁骂骃骄骅骆骇骈骉骊骋验骍骎骏骐骑骒骓骔骕骖骗骘骙骚骛骜骝骞骟骠骡骢骣骤骥骦骧髅髋髌鬓魇魉鱼鱽鱾鱿鲀鲁鲂鲄鲅鲆鲇鲈鲉鲊鲋鲌鲍鲎鲏鲐鲑鲒鲓鲔鲕鲖鲗鲘鲙鲚鲛鲜鲝鲞鲟鲠鲡鲢鲣鲤鲥鲦鲧鲨鲩鲪鲫鲬鲭鲮鲯鲰鲱鲲鲳鲴鲵鲶鲷鲸鲹鲺鲻鲼鲽鲾鲿鳀鳁鳂鳃鳄鳅鳆鳇鳈鳉鳊鳋鳌鳍鳎鳏鳐鳑鳒鳓鳔鳕鳖鳗鳘鳙鳛鳜鳝鳞鳟鳠鳡鳢鳣鸟鸠鸡鸢鸣鸤鸥鸦鸧鸨鸩鸪鸫鸬鸭鸮鸯鸰鸱鸲鸳鸴鸵鸶鸷鸸鸹鸺鸻鸼鸽鸾鸿鹀鹁鹂鹃鹄鹅鹆鹇鹈鹉鹊鹋鹌鹍鹎鹏鹐鹑鹒鹓鹔鹕鹖鹗鹘鹚鹛鹜鹝鹞鹟鹠鹡鹢鹣鹤鹥鹦鹧鹨鹩鹪鹫鹬鹭鹯鹰鹱鹲鹳鹴鹾麦麸黄黉黡黩黪黾鼋鼌鼍鼗鼹齄齐齑齿龀龁龂龃龄龅龆龇龈龉龊龋龌龙龚龛龟志制咨只里系范松没尝尝闹面准钟别闲干尽脏拼]/u;
		const hanziRegex = /\p{Script=Han}/u;

		const cjkMatch = rawLyrics.match(
			new RegExp(`${kanaRegex.source}|${hanziRegex.source}|${hangulRegex.source}|${/\p{Unified_Ideograph}/u.source}`, "gu")
		);

		if (!cjkMatch) {
			// Debug logging for non-CJK languages
			if (window.lyricsPlusDebug) {
				console.log("detectLanguage: No CJK characters found", {
					rawLyrics: rawLyrics.substring(0, 100),
					lyricsLength: lyrics.length
				});
			}
			// Return null instead of undefined for non-CJK languages
			this._cacheLanguageResult(cacheKey, null);
			return null;
		}

		const kanaCount = cjkMatch.filter((glyph) => kanaRegex.test(glyph)).length;
		const hanziCount = cjkMatch.filter((glyph) => hanziRegex.test(glyph)).length;
		const hangulCount = cjkMatch.filter((glyph) => hangulRegex.test(glyph)).length;
		const simpCount = cjkMatch.filter((glyph) => simpRegex.test(glyph)).length;
		const tradCount = cjkMatch.filter((glyph) => tradRegex.test(glyph)).length;

		const kanaPercentage = kanaCount / cjkMatch.length;
		const hanziPercentage = hanziCount / cjkMatch.length;
		const simpPercentage = simpCount / cjkMatch.length;
		const tradPercentage = tradCount / cjkMatch.length;

		if (hangulCount > 0 && hangulCount >= kanaCount) {
			const result = "ko";
			this._cacheLanguageResult(cacheKey, result);
			return result;
		}

		if (((kanaPercentage - hanziPercentage + 1) / 2) * 100 >= CONFIG.visual["ja-detect-threshold"]) {
			const result = "ja";
			this._cacheLanguageResult(cacheKey, result);
			return result;
		}

		const result = ((simpPercentage - tradPercentage + 1) / 2) * 100 >= CONFIG.visual["hans-detect-threshold"] ? "zh-hans" : "zh-hant";
		this._cacheLanguageResult(cacheKey, result);
		return result;
	},
	processTranslatedLyrics(translated, original) {
		if (!Array.isArray(original)) return [];
		if (!Array.isArray(translated)) return original;
		return original.map((lyric, index) => ({
			startTime: lyric?.startTime || 0,
			// Keep as string so Pages can inject as HTML (furigana) or plain text
			text: String(translated[index] ?? ""),
			originalText: lyric?.text || "",
		}));
	},
	/** Unused, kept for future reference. */
	processTranslatedOriginalLyrics(lyrics, synced) {
		const data = [];
		const dataSouce = {};

		for (const item of lyrics) {
			if (item && typeof item.startTime !== 'undefined') {
				dataSouce[item.startTime] = { translate: item.text || "" };
			}
		}

		for (const time in synced) {
			const syncedItem = synced[time];
			if (syncedItem && typeof time !== 'undefined') {
				dataSouce[time] = {
					...dataSouce[time],
					text: syncedItem.text || "",
				};
			}
		}

		for (const time in dataSouce) {
			const item = dataSouce[time];
			const lyric = {
				startTime: time || 0,
				text: this.rubyTextToOriginalReact(item.translate || item.text, item.text || item.translate),
			};
			data.push(lyric);
		}

		return data;
	},
	rubyTextToOriginalReact(translated, syncedText) {
		const react = Spicetify.React;
		return react.createElement("p1", null, [react.createElement("ruby", {}, syncedText, react.createElement("rt", null, translated))]);
	},
	rubyTextToReact(s) {
		const react = Spicetify.React;
		const rubyElems = s.split("<ruby>");
		const reactChildren = [];

		reactChildren.push(rubyElems[0]);
		for (let i = 1; i < rubyElems.length; i++) {
			const kanji = rubyElems[i].split("<rp>")[0];
			const furigana = rubyElems[i].split("<rt>")[1].split("</rt>")[0];
			reactChildren.push(react.createElement("ruby", null, kanji, react.createElement("rt", null, furigana)));

			reactChildren.push(rubyElems[i].split("</ruby>")[1]);
		}
		return react.createElement("p1", null, reactChildren);
	},
	_rubyHTMLCache: new Map(),
	rubyTextToHTML(s) {
		if (!s || typeof s !== "string") return "";

		// Check cache first
		if (this._rubyHTMLCache.has(s)) {
			return this._rubyHTMLCache.get(s);
		}

		// Allow only ruby-related tags we generate; escape others
		let out = s
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;");
		// Re-enable allowed ruby tags
		out = out
			.replace(/&lt;ruby&gt;/g, "<ruby>")
			.replace(/&lt;\/ruby&gt;/g, "</ruby>")
			.replace(/&lt;rt&gt;/g, "<rt>")
			.replace(/&lt;\/rt&gt;/g, "</rt>")
			.replace(/&lt;rp&gt;/g, "<rp>")
			.replace(/&lt;\/rp&gt;/g, "</rp>");

		// Cache result (limit cache size to prevent memory bloat)
		if (this._rubyHTMLCache.size > 500) {
			const firstKey = this._rubyHTMLCache.keys().next().value;
			this._rubyHTMLCache.delete(firstKey);
		}
		this._rubyHTMLCache.set(s, out);

		return out;
	},
	formatTime(timestamp) {
		if (Number.isNaN(timestamp)) return timestamp.toString();
		let minutes = Math.trunc(timestamp / 60000);
		let seconds = ((timestamp - minutes * 60000) / 1000).toFixed(2);

		if (minutes < 10) minutes = `0${minutes}`;
		if (seconds < 10) seconds = `0${seconds}`;

		return `${minutes}:${seconds}`;
	},
	formatTextWithTimestamps(text, startTime = 0) {
		if (text.props?.children) {
			return text.props.children
				.map((child) => {
					if (typeof child === "string") {
						return child;
					}
					if (child.props?.children) {
						return child.props?.children[0];
					}
				})
				.join("");
		}
		if (Array.isArray(text)) {
			let wordTime = startTime;
			return text
				.map((word) => {
					wordTime += word.time;
					return `${word.word}<${this.formatTime(wordTime)}>`;
				})
				.join("");
		}
		return text;
	},
	convertParsedToLRC(lyrics, isBelow) {
		let original = "";
		let conver = "";

		if (isBelow) {
			for (const line of lyrics) {
				if (line) {
					const startTime = line.startTime || 0;
					original += `[${this.formatTime(startTime)}]${this.formatTextWithTimestamps(line.originalText || "", startTime)}\n`;
					conver += `[${this.formatTime(startTime)}]${this.formatTextWithTimestamps(line.text || "", startTime)}\n`;
				}
			}
		} else {
			for (const line of lyrics) {
				if (line) {
					const startTime = line.startTime || 0;
					original += `[${this.formatTime(startTime)}]${this.formatTextWithTimestamps(line.text || "", startTime)}\n`;
				}
			}
		}

		return {
			original,
			conver,
		};
	},
	convertParsedToUnsynced(lyrics, isBelow) {
		let original = "";
		let conver = "";

		if (isBelow) {
			for (const line of lyrics) {
				if (typeof line.originalText === "object") {
					original += `${line.originalText?.props?.children?.[0]}\n`;
				} else {
					original += `${line.originalText}\n`;
				}

				if (typeof line.text === "object") {
					conver += `${line.text?.props?.children?.[0]}\n`;
				} else {
					conver += `${line.text}\n`;
				}
			}
		} else {
			for (const line of lyrics) {
				if (typeof line.text === "object") {
					original += `${line.text?.props?.children?.[0]}\n`;
				} else {
					original += `${line.text}\n`;
				}
			}
		}

		return {
			original,
			conver,
		};
	},
	/**
	 * Strips <ruby>/<rt>/<rp> tags (keeping base text) and extracts plain strings
	 * from React elements or karaoke word arrays.
	 * @param {string|Array|Object} input
	 * @returns {string}
	 */
	extractPlainText(input) {
		if (!input) return "";
		if (typeof input === "string") {
			return input
				.replace(/<rp>[\s\S]*?<\/rp>/gi, "")
				.replace(/<rt>[\s\S]*?<\/rt>/gi, "")
				.replace(/<\/?ruby>/gi, "")
				.replace(/<[^>]+>/g, "")
				.replace(/&lt;/g, "<")
				.replace(/&gt;/g, ">")
				.replace(/&amp;/g, "&")
				.trim();
		}
		if (Array.isArray(input)) {
			return input
				.map((item) => (typeof item === "string" ? item : item?.word || this.extractPlainText(item)))
				.join("")
				.trim();
		}
		if (typeof input === "object" && input.props?.children !== undefined) {
			const children = Array.isArray(input.props.children) ? input.props.children : [input.props.children];
			// Skip <rt> / <rp> annotation nodes inside React ruby elements
			if (input.type === "rt" || input.type === "rp") return "";
			if (input.type === "ruby") {
				return children
					.filter((c) => !c || typeof c === "string" || (c.type !== "rt" && c.type !== "rp"))
					.map((c) => this.extractPlainText(c))
					.join("")
					.trim();
			}
			return children.map((c) => this.extractPlainText(c)).join("").trim();
		}
		return String(input || "").trim();
	},
	/**
	 * Formats lyrics (plain or LRC) for clipboard copy cleanly without HTML/ruby markup.
	 * @param {Array} lyrics
	 * @param {'original-plain'|'mode1-plain'|'mode2-plain'|'all-plain'|'translation-plain'|'bilingual-plain'|'original-lrc'|'translation-lrc'|'bilingual-lrc'} kind
	 * @param {{ mode1List?: Array, mode2List?: Array }|null} modeData
	 * @returns {string}
	 */
	formatLyricsForCopy(lyrics, kind = "original-plain", modeData = null) {
		if (!Array.isArray(lyrics) || lyrics.length === 0) return "";
		const isNoteOnly = (s) => /^[\s♪♩♫♬·•・。.、…~\-]+$/.test(String(s || "").trim());
		const isLrc = kind.endsWith("-lrc");
		const lines = [];

		for (let i = 0; i < lyrics.length; i += 1) {
			const line = lyrics[i];
			if (!line) continue;
			const hasOriginalField = line.originalText !== undefined && line.originalText !== null;
			const rawOrig = hasOriginalField ? line.originalText : line.text;
			const origText = this.extractPlainText(rawOrig);
			const transCandidate = hasOriginalField ? this.extractPlainText(line.text) : "";
			const transText = transCandidate && transCandidate !== origText ? transCandidate : "";
			const sub2Text = this.extractPlainText(line.text2);
			const mode1Text = modeData?.mode1List?.[i]?.text !== undefined
				? this.extractPlainText(modeData.mode1List[i].text)
				: transText;
			const mode2Text = modeData?.mode2List?.[i]?.text !== undefined
				? this.extractPlainText(modeData.mode2List[i].text)
				: sub2Text;

			if (!origText && !mode1Text && !mode2Text) continue;
			if (isNoteOnly(origText) && (!mode1Text || isNoteOnly(mode1Text)) && (!mode2Text || isNoteOnly(mode2Text))) continue;

			const stamp = isLrc && line.startTime !== undefined ? `[${this.formatTime(Number(line.startTime) || 0)}] ` : "";

			if (kind.startsWith("original")) {
				if (origText) lines.push(`${stamp}${origText}`);
			} else if (kind === "mode1-plain") {
				const out = mode1Text || origText;
				if (out) lines.push(out);
			} else if (kind === "mode2-plain") {
				const out = mode2Text || origText;
				if (out) lines.push(out);
			} else if (kind === "all-plain") {
				const parts = [];
				for (const val of [origText, mode1Text, mode2Text]) {
					if (val && !parts.includes(val)) parts.push(val);
				}
				if (parts.length > 0) lines.push(parts.join("\n"));
			} else if (kind.startsWith("translation")) {
				const out = transText || sub2Text || origText;
				if (out) lines.push(`${stamp}${out}`);
			} else if (kind.startsWith("bilingual")) {
				const secondary = transText || sub2Text;
				if (isLrc) {
					if (origText) lines.push(`${stamp}${origText}`);
					if (secondary) lines.push(`${stamp}${secondary}`);
				} else {
					const block = [origText, secondary].filter(Boolean).join("\n");
					if (block) lines.push(block);
				}
			}
		}

		return lines.join(kind === "bilingual-plain" || kind === "all-plain" ? "\n\n" : "\n");
	},
    // Facade for LRCParser (Anti-Corruption Layer)
    parseLocalLyrics(lyrics) {
        return LRCParser.parseLocalLyrics(lyrics);
    },
    processLyrics(lyrics) {
        return LRCParser.processLyrics(lyrics);
    },
	/**
	 * Determines if a color is light or dark.
	 * @param {string} color - The color in "rgb(r,g,b)" format.
	 * @returns {boolean} - True if the color is light, false if dark.
	 */
	isColorLight(color) {
		const [r, g, b] = color.match(/\d+/g).map(Number);
		// Using the luminance formula
		const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
		return luminance > 128;
	},
	getDisplayTexts(text, originalText, text2) {
		const displayMode = CONFIG.visual["translate:display-mode"];
		const isBelow = displayMode === "below";
		const isReplace = displayMode === "replace";

		// Robustness: If originalText is same as text, treat as no translation
		if (originalText === text) originalText = null;
		
		// Treat whitespace-only text as empty (text can be a React element, guard with typeof)
		if (typeof text === "string" && !text.trim()) text = null;

		if (isBelow) {
			return {
				mainText: originalText || text,
				subText: originalText ? text : null,
				subText2: text2,
			};
		} else if (isReplace) {
			// If replace mode, we prioritize text (translation).
			// If text is missing or empty, fallback to originalText.
			return { mainText: text || originalText, subText: text2, subText2: null };
		}
		// Default / Unchanged / Fixed mode fallback
		return { mainText: text ?? originalText, subText: null, subText2: null };
	},
	computeLyricsFontFamily(font) {
		const trimmed = font?.trim();
		if (!trimmed || trimmed.toLowerCase() === "inherit" || trimmed.toLowerCase() === "default") {
			return "inherit";
		}
		if (trimmed.includes(",")) {
			return trimmed;
		}
		const cleanFont = trimmed.replace(/["']/g, "");
		const lower = cleanFont.toLowerCase();
		const genericFamilies = ["sans-serif", "serif", "monospace", "cursive", "fantasy", "system-ui"];
		if (genericFamilies.includes(lower)) {
			return lower;
		}
		// Smart aliases for M PLUS family to resolve seamlessly across local Windows & Google Fonts
		if (lower.includes("m plus") || lower.includes("mplus")) {
			return `"${cleanFont}", "Rounded Mplus 1c", "M PLUS Rounded 1c", "M PLUS 1", var(--font-family, "CircularSp", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)`;
		}
		const fallback = (lower.includes("mono") || lower.includes("courier") || lower.includes("console") || lower.includes("code"))
			? "monospace"
			: (lower.includes("serif") || lower.includes("times") || lower.includes("georgia") || lower.includes("playfair"))
				? "serif"
				: (lower.includes("script") || lower.includes("caveat") || lower.includes("hand"))
					? "cursive"
					: "sans-serif";
		return `"${cleanFont}", var(--font-family, "CircularSp", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, ${fallback})`;
	},
	_fontCssCache: new Map(),
	_applyInlineFontFace(cssText, targetDoc) {
		if (!targetDoc || !targetDoc.head || !cssText) return;
		const styleId = "lyrics-plus-dynamic-google-font-style";
		let styleEl = targetDoc.getElementById(styleId);
		if (!styleEl) {
			styleEl = targetDoc.createElement("style");
			styleEl.id = styleId;
			targetDoc.head.appendChild(styleEl);
		}
		if (styleEl.textContent !== cssText) {
			styleEl.textContent = cssText;
		}
	},
	loadGoogleFont(fontName, targetDoc = (typeof document !== "undefined" ? document : null)) {
		if (!targetDoc || !targetDoc.head) return;
		const trimmed = fontName?.trim();
		if (!trimmed || trimmed.toLowerCase() === "inherit" || trimmed.toLowerCase() === "default") {
			return;
		}
		const systemFonts = [
			"segoe ui", "arial", "times new roman", "georgia", "courier new", "consolas",
			"bahnschrift", "comic sans ms", "trebuchet ms", "verdana", "calibri", "tahoma",
			"impact", "monospace", "sans-serif", "serif"
		];
		const firstFont = (trimmed.split(",")[0] || "").replace(/["']/g, "").trim();
		if (!firstFont || systemFonts.includes(firstFont.toLowerCase())) {
			return;
		}

		try {
			const elementId = "lyrics-plus-dynamic-google-font";
			let linkEl = targetDoc.getElementById(elementId);
			if (!linkEl) {
				linkEl = targetDoc.createElement("link");
				linkEl.id = elementId;
				linkEl.rel = "stylesheet";
				linkEl.crossOrigin = "anonymous";
				targetDoc.head.appendChild(linkEl);
			}
			const queryFamily = encodeURIComponent(firstFont).replace(/%20/g, "+");
			const targetUrl = `https://fonts.googleapis.com/css2?family=${queryFamily}:wght@400;500;700;900&display=swap`;
			if (linkEl.href !== targetUrl) {
				linkEl.href = targetUrl;
			}

			// In parallel, fetch CSS and inject inline @font-face <style> (vital for PiP about:blank contexts)
			if (this._fontCssCache.has(targetUrl)) {
				this._applyInlineFontFace(this._fontCssCache.get(targetUrl), targetDoc);
			} else if (typeof fetch !== "undefined") {
				fetch(targetUrl)
					.then((res) => {
						if (!res.ok) {
							const fallbackUrl = `https://fonts.googleapis.com/css2?family=${queryFamily}&display=swap`;
							return fetch(fallbackUrl);
						}
						return res;
					})
					.then((res) => res.text())
					.then((cssText) => {
						if (cssText && cssText.includes("@font-face")) {
							this._fontCssCache.set(targetUrl, cssText);
							this._applyInlineFontFace(cssText, targetDoc);
						}
					})
					.catch((e) => {
						console.warn("[Lyrics+] Failed to fetch inline Google Font CSS:", e);
					});
			}
		} catch (e) {
			console.warn("[Lyrics+] Failed to load Google Font:", e);
		}
	},
	/**
	 * Syncs Appearance UI color overrides from CONFIG.visual to :root so portals,
	 * modals, popovers, and FAB controls share one unified token source.
	 */
	syncUiThemeVariables(visual = typeof CONFIG !== "undefined" ? CONFIG.visual : null) {
		if (typeof document === "undefined" || !document.documentElement || !visual) return;
		const rootStyle = document.documentElement.style;
		const mappings = {
			"--lp-ui-switch-on": visual["ui-switch-on-color"],
			"--lp-ui-switch-off": visual["ui-switch-off-color"],
			"--lp-ui-btn-bg": visual["ui-button-bg-color"],
			"--lp-ui-btn-text": visual["ui-button-text-color"],
			"--lp-fab-bg": visual["ui-fab-bg-color"],
			"--lp-fab-icon": visual["ui-fab-icon-color"],
			"--lp-ui-accent": visual["ui-accent-color"],
		};
		for (const [cssVar, value] of Object.entries(mappings)) {
			if (value && String(value).trim()) {
				rootStyle.setProperty(cssVar, String(value).trim());
			} else {
				rootStyle.removeProperty(cssVar);
			}
		}
	},

	/**
	 * Preserves and realigns word-by-word karaoke timing & vocal metadata across lyric edits.
	 * @param {object|null} sourceLine
	 * @param {string} newOrigText
	 * @param {number|undefined} newStartTime
	 * @param {number|undefined} nextLineStartTime
	 * @returns {object}
	 */
	realignEditedLine(sourceLine, newOrigText, newStartTime, nextLineStartTime) {
		const trimmedNew = String(newOrigText || "").trim() || "♪";
		const hasNewStart = Number.isFinite(Number(newStartTime));
		const startMs = hasNewStart
			? Math.max(0, Math.round(Number(newStartTime)))
			: (Number.isFinite(Number(sourceLine?.startTime)) ? Number(sourceLine.startTime) : 0);

		if (!sourceLine) {
			return { text: trimmedNew, originalText: trimmedNew, startTime: startMs };
		}

		const oldStart = Number.isFinite(Number(sourceLine.startTime)) ? Number(sourceLine.startTime) : startMs;
		const deltaMs = hasNewStart ? startMs - oldStart : 0;
		const shiftWordsList = (arr) =>
			arr.map((w) => {
				const wStart = Number.isFinite(Number(w.startTime)) ? Math.max(0, Math.round(Number(w.startTime) + deltaMs)) : startMs;
				const wEnd = Number.isFinite(Number(w.endTime))
					? Math.max(wStart, Math.round(Number(w.endTime) + deltaMs))
					: wStart + Math.max(0, Math.round(Number(w.time) || 0));
				return {
					...w,
					startTime: wStart,
					endTime: wEnd,
					time: Math.max(0, wEnd - wStart),
				};
			});

		const baseEndMs = Number.isFinite(Number(sourceLine.endTime))
			? Math.max(startMs, Math.round(Number(sourceLine.endTime) + deltaMs))
			: undefined;

		let nextBgVocal = sourceLine.bgVocal;
		if (nextBgVocal && typeof nextBgVocal === "object") {
			const bgStart = Number.isFinite(Number(nextBgVocal.startTime))
				? Math.max(0, Math.round(Number(nextBgVocal.startTime) + deltaMs))
				: startMs;
			const bgEnd = Number.isFinite(Number(nextBgVocal.endTime))
				? Math.max(bgStart, Math.round(Number(nextBgVocal.endTime) + deltaMs))
				: (baseEndMs ?? bgStart);
			nextBgVocal = {
				...nextBgVocal,
				startTime: bgStart,
				endTime: bgEnd,
				...(Array.isArray(nextBgVocal.words) && nextBgVocal.words.length > 0
					? { words: shiftWordsList(nextBgVocal.words) }
					: {}),
			};
		}

		const vocalMeta = {
			...(baseEndMs !== undefined ? { endTime: baseEndMs } : {}),
			...(sourceLine.performer ? { performer: sourceLine.performer } : {}),
			...(sourceLine.agent ? { agent: sourceLine.agent } : {}),
			...(sourceLine.agentType ? { agentType: sourceLine.agentType } : {}),
			...(sourceLine.isBackground ? { isBackground: true } : {}),
			...(nextBgVocal ? { bgVocal: nextBgVocal } : {}),
		};

		const rawOldOrig = sourceLine.originalText !== undefined && sourceLine.originalText !== null ? sourceLine.originalText : sourceLine.text;
		const oldOrigPlain = this.extractPlainText(rawOldOrig);
		const oldWords = Array.isArray(sourceLine.words) && sourceLine.words.length > 0
			? sourceLine.words
			: (Array.isArray(sourceLine.text) && sourceLine.text.length > 0 ? sourceLine.text : null);

		if (!oldWords) {
			const preservedText = trimmedNew === oldOrigPlain && typeof rawOldOrig === "string" && rawOldOrig ? rawOldOrig : trimmedNew;
			return {
				text: preservedText,
				originalText: preservedText,
				startTime: startMs,
				...vocalMeta,
			};
		}

		const shiftedWords = deltaMs === 0 ? oldWords.map((w) => ({ ...w })) : shiftWordsList(oldWords);

		if (trimmedNew === oldOrigPlain) {
			const preservedText = typeof rawOldOrig === "string" && rawOldOrig ? rawOldOrig : trimmedNew;
			return {
				text: preservedText,
				originalText: preservedText,
				startTime: startMs,
				words: shiftedWords,
				...vocalMeta,
			};
		}

		const hasWhitespace = /\s/.test(trimmedNew);
		const newTokens = hasWhitespace
			? (trimmedNew.match(/\S+\s*/g) || [trimmedNew])
			: Array.from(trimmedNew);

		let nextWords;
		if (newTokens.length === shiftedWords.length) {
			nextWords = shiftedWords.map((w, idx) => ({
				...w,
				word: newTokens[idx],
			}));
		} else {
			const firstWordStart = Number.isFinite(Number(shiftedWords[0]?.startTime)) ? Number(shiftedWords[0].startTime) : startMs;
			const lastOld = shiftedWords[shiftedWords.length - 1];
			const lastWordEnd = Number.isFinite(Number(lastOld?.endTime))
				? Number(lastOld.endTime)
				: (Number(lastOld?.startTime ?? firstWordStart) + Math.max(0, Number(lastOld?.time) || 350));
			const fallbackNext = Number.isFinite(Number(nextLineStartTime)) && Number(nextLineStartTime) > firstWordStart
				? Number(nextLineStartTime)
				: firstWordStart + Math.max(600, newTokens.length * 280);
			const winStart = Math.max(0, firstWordStart);
			const winEnd = Math.max(winStart + 200, baseEndMs ?? Math.max(lastWordEnd, fallbackNext));
			const totalSpan = winEnd - winStart;
			const weights = newTokens.map((t) => Math.max(1, t.replace(/\s+/g, "").length));
			const totalWeight = weights.reduce((s, v) => s + v, 0) || 1;
			let acc = 0;
			let cursor = winStart;
			nextWords = newTokens.map((tok, idx) => {
				acc += weights[idx];
				const isLast = idx === newTokens.length - 1;
				const end = isLast ? winEnd : Math.round(winStart + (totalSpan * acc) / totalWeight);
				const wStart = cursor;
				const wEnd = Math.max(wStart, Math.min(winEnd, end));
				cursor = wEnd;
				return {
					word: tok,
					startTime: wStart,
					endTime: wEnd,
					time: Math.max(0, wEnd - wStart),
				};
			});
		}

		return {
			text: trimmedNew,
			originalText: trimmedNew,
			startTime: startMs,
			words: nextWords,
			...vocalMeta,
		};
	},

	/**
	 * Check whether a string contains CJK (Japanese/Chinese/Korean) script characters.
	 * @param {string} s
	 * @returns {boolean}
	 */
	hasCjkScript(s) {
		return /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s || "");
	},

	/**
	 * Convert Hiragana/Katakana characters to lowercase Hepburn-like Romaji.
	 * Leaves Kanji/Hangul/Latin characters intact (lowercased).
	 * @param {string} text
	 * @returns {string}
	 */
	kanaToRomaji(text) {
		if (!text) return "";
		const hira = String(text)
			.toLowerCase()
			.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
			.replace(/\u30f4/g, "ゔ");
		const DI = {
			きゃ: "kya", きゅ: "kyu", きょ: "kyo",
			しゃ: "sha", しゅ: "shu", しょ: "sho", しぇ: "she",
			ちゃ: "cha", ちゅ: "chu", ちょ: "cho", ちぇ: "che",
			にゃ: "nya", にゅ: "nyu", にょ: "nyo",
			ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
			みゃ: "mya", みゅ: "myu", みょ: "myo",
			りゃ: "rya", りゅ: "ryu", りょ: "ryo",
			ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
			じゃ: "ja", じゅ: "ju", じょ: "jo", じぇ: "je",
			ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo",
			びゃ: "bya", びゅ: "byu", びょ: "byo",
			ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
			ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo", ふゅ: "fyu",
			てぃ: "ti", でぃ: "di", とぅ: "tu", どぅ: "du",
			うぃ: "wi", うぇ: "we", うぉ: "wo",
			つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso",
			ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo", ゔゅ: "vyu",
		};
		const MO = {
			あ: "a", い: "i", う: "u", え: "e", お: "o",
			か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
			さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
			た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
			な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
			は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
			ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
			や: "ya", ゆ: "yu", よ: "yo",
			ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
			わ: "wa", ゐ: "wi", ゑ: "we", を: "o", ん: "n",
			が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
			ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
			だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
			ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
			ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
			ゔ: "vu", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
			ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
		};
		const readSyl = (idx) => {
			if (idx + 1 < hira.length && DI[hira.slice(idx, idx + 2)]) {
				return { rom: DI[hira.slice(idx, idx + 2)], len: 2 };
			}
			const ch = hira[idx];
			return MO[ch] ? { rom: MO[ch], len: 1 } : null;
		};
		let out = "";
		for (let i = 0; i < hira.length; i++) {
			const ch = hira[i];
			if (ch === "ー") continue;
			if (ch === "っ") {
				const next = readSyl(i + 1);
				if (next && /^[bcdfghjklmnpqrstvwxyz]/.test(next.rom)) {
					out += next.rom.startsWith("ch") ? "t" : next.rom[0];
				}
				continue;
			}
			const syl = readSyl(i);
			if (syl) {
				out += syl.rom;
				i += syl.len - 1;
			} else {
				out += ch;
			}
		}
		return out;
	},

	/**
	 * Normalize text for title/artist similarity comparisons (NFKD + punctuation stripped).
	 * @param {string} s
	 * @returns {string}
	 */
	normalizeMatchText(s) {
		return (s || "")
			.toLowerCase()
			.normalize("NFKD")
			.replace(/[\u0300-\u036f]/g, "")
			.replace(/[^\p{L}\p{N}\s]/gu, " ")
			.replace(/\s+/g, " ")
			.trim();
	},

	/**
	 * Compute normalized Levenshtein similarity in [0, 1].
	 * @param {string} a
	 * @param {string} b
	 * @returns {number}
	 */
	levenshteinSimilarity(a, b) {
		const sa = this.normalizeMatchText(a);
		const sb = this.normalizeMatchText(b);
		if (!sa || !sb) return 0;
		if (sa === sb) return 1;
		const maxLen = Math.max(sa.length, sb.length);
		const dp = Array.from({ length: sa.length + 1 }, () => new Array(sb.length + 1).fill(0));
		for (let i = 0; i <= sa.length; i++) dp[i][0] = i;
		for (let j = 0; j <= sb.length; j++) dp[0][j] = j;
		for (let i = 1; i <= sa.length; i++) {
			for (let j = 1; j <= sb.length; j++) {
				dp[i][j] = sa[i - 1] === sb[j - 1]
					? dp[i - 1][j - 1]
					: 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
			}
		}
		return 1 - dp[sa.length][sb.length] / maxLen;
	},

	/**
	 * Split a multi-artist credit string into normalized individual artist names.
	 * @param {string} raw
	 * @returns {string[]}
	 */
	splitArtistNames(raw) {
		return (raw || "")
			.split(/\s*(?:,|&|\/|;|、|・|×|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i)
			.map((s) => this.normalizeMatchText(s))
			.filter(Boolean);
	},

	/**
	 * Compare candidate artist string against reference artist string with word-boundary
	 * safety and Japanese Kana->Romaji matching (e.g. "とた" <-> "Tota").
	 * @param {string} candArtist
	 * @param {string} infoArtist
	 * @returns {{ matched: boolean, sim: number, romajiMatched: boolean, scriptMismatch: boolean }}
	 */
	matchArtistNames(candArtist, infoArtist) {
		const infoParts = this.splitArtistNames(infoArtist);
		const candParts = this.splitArtistNames(candArtist);
		const scriptMismatch = this.hasCjkScript(infoArtist) !== this.hasCjkScript(candArtist);
		if (!infoParts.length || !candParts.length) {
			return { matched: false, sim: 0, romajiMatched: false, scriptMismatch };
		}

		const hasKana = (s) => /[\u3040-\u30ff]/.test(s || "");
		const wordBoundaryMatch = (a, b) => {
			if (!a || !b) return false;
			if (a === b) return true;
			const shorter = a.length <= b.length ? a : b;
			const longer = a.length <= b.length ? b : a;
			return shorter.length >= 2 && ` ${longer} `.includes(` ${shorter} `);
		};

		let bestSim = 0;
		let matched = false;
		let romajiMatched = false;

		for (const ia of infoParts) {
			const iaRom = hasKana(ia) ? this.normalizeMatchText(this.kanaToRomaji(ia)) : "";
			for (const ca of candParts) {
				const sim = this.levenshteinSimilarity(ca, ia);
				if (sim > bestSim) bestSim = sim;
				if (wordBoundaryMatch(ca, ia) || sim >= 0.72) {
					matched = true;
				}
				const caRom = hasKana(ca) ? this.normalizeMatchText(this.kanaToRomaji(ca)) : "";
				const pairs = [
					[caRom, ia],
					[ca, iaRom],
					[caRom, iaRom],
				];
				for (const [x, y] of pairs) {
					if (!x || !y) continue;
					const rSim = this.levenshteinSimilarity(x, y);
					if (rSim > bestSim) bestSim = rSim;
					if (wordBoundaryMatch(x, y) || rSim >= 0.78) {
						matched = true;
						romajiMatched = true;
					}
				}
			}
		}

		return { matched, sim: bestSim, romajiMatched, scriptMismatch };
	},

	/**
	 * Compute relevance tier (0 best .. 3 worst) and continuous tiebreak score
	 * for ManualSearchModal result ranking against the active track info.
	 * @param {{ title?: string, artist?: string, durationMs?: number }} item
	 * @param {{ title?: string, artist?: string, duration?: number }} info
	 * @returns {{ tier: number, score: number }}
	 */
	scoreManualSearchItem(item, info) {
		if (!info?.title) return { tier: 0, score: 0 };
		const stripNoise = (t) => {
			const noExtra = this.removeExtraInfo(t || "");
			return this.removeSongFeat(noExtra).replace(/\s*[\[(][^)\]]*[\])]\s*$/g, "").trim() || (t || "");
		};
		const normCandRaw = this.normalizeMatchText(item?.title || "");
		const normCandStrip = this.normalizeMatchText(stripNoise(item?.title || ""));
		const normInfoRaw = this.normalizeMatchText(info.title || "");
		const normInfoStrip = this.normalizeMatchText(stripNoise(info.title || ""));

		const rawTitleSim = this.levenshteinSimilarity(normCandRaw, normInfoRaw);
		const stripTitleSim = this.levenshteinSimilarity(normCandStrip, normInfoStrip);
		const startsWithInfo = Boolean(normInfoStrip && normCandRaw.startsWith(normInfoStrip));
		const titleSim = Math.max(rawTitleSim, stripTitleSim, startsWithInfo ? 0.85 : 0);
		const titleOk = titleSim >= 0.72 || startsWithInfo;

		const am = this.matchArtistNames(item?.artist || "", info.artist || "");
		const hasDur = (info.duration || 0) > 0 && (item?.durationMs || 0) > 0;
		const durDiffSec = hasDur ? Math.abs(item.durationMs - info.duration) / 1000 : 0;
		const titleScriptDiff = this.hasCjkScript(info.title) !== this.hasCjkScript(item?.title || "");
		const instRegex = /\b(instrumental|karaoke|off\s*vocal|inst\.?)\b/i;
		const instPenalty = !instRegex.test(info.title || "") && instRegex.test(item?.title || "") ? 0.25 : 0;

		let tier = 3;
		if (titleOk && am.matched && (!hasDur || durDiffSec <= 15)) {
			tier = 0;
		} else if (
			(am.matched && (titleSim >= 0.45 || titleScriptDiff) && (!hasDur || durDiffSec <= 25)) ||
			(titleOk && am.scriptMismatch && (!hasDur || durDiffSec <= 5))
		) {
			tier = 1;
		} else if (titleOk && (!hasDur || durDiffSec <= 30)) {
			tier = 2;
		}

		const durScore = hasDur ? Math.max(0, 1 - durDiffSec / 20) : 0.6;
		const score = titleSim * 0.45 + am.sim * 0.35 + durScore * 0.2 - instPenalty;
		return { tier, score };
	},
};

const DBManager = {
	dbName: "lyrics-plus-db",
	storeName: "lyrics-cache",
	version: 2,
	_db: null,

	async getDB() {
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		if (unified && typeof unified.openDB === "function") {
			const db = await unified.openDB();
			if (db) {
				this._db = db;
				return db;
			}
		}
		if (this._db) return this._db;
		return new Promise((resolve, reject) => {
			const request = indexedDB.open(this.dbName, this.version);
			request.onerror = () => reject(request.error);
			request.onsuccess = () => {
				this._db = request.result;
				resolve(request.result);
			};
			request.onupgradeneeded = (event) => {
				const db = event.target.result;
				if (!db.objectStoreNames.contains(this.storeName)) {
					db.createObjectStore(this.storeName);
				}
				if (!db.objectStoreNames.contains("user_tracks")) {
					db.createObjectStore("user_tracks", { keyPath: "uri" });
				}
				if (!db.objectStoreNames.contains("ai_cache")) {
					db.createObjectStore("ai_cache", { keyPath: "key" });
				}
				if (!db.objectStoreNames.contains("ephemeral_cache")) {
					db.createObjectStore("ephemeral_cache", { keyPath: "key" });
				}
			};
		});
	},

	async get(key) {
		const db = await this.getDB();
		return new Promise((resolve, reject) => {
			const transaction = db.transaction(this.storeName, "readonly");
			const store = transaction.objectStore(this.storeName);
			const request = store.get(key);
			request.onerror = () => reject(request.error);
			request.onsuccess = () => resolve(request.result);
		});
	},

	async set(key, value) {
		const db = await this.getDB();
		return new Promise((resolve, reject) => {
			const transaction = db.transaction(this.storeName, "readwrite");
			const store = transaction.objectStore(this.storeName);
			const request = store.put(value, key);
			request.onerror = () => reject(request.error);
			request.onsuccess = () => resolve();
		});
	},

	async delete(key) {
		const db = await this.getDB();
		return new Promise((resolve, reject) => {
			const transaction = db.transaction(this.storeName, "readwrite");
			const store = transaction.objectStore(this.storeName);
			const request = store.delete(key);
			request.onerror = () => reject(request.error);
			request.onsuccess = () => resolve();
		});
	},

	async clear() {
		const db = await this.getDB();
		return new Promise((resolve, reject) => {
			const transaction = db.transaction(this.storeName, "readwrite");
			const store = transaction.objectStore(this.storeName);
			const request = store.clear();
			request.onerror = () => reject(request.error);
			request.onsuccess = () => resolve();
		});
	},

	async getCount() {
		const db = await this.getDB();
		return new Promise((resolve) => {
			try {
				const transaction = db.transaction(this.storeName, "readonly");
				const req = transaction.objectStore(this.storeName).count();
				req.onsuccess = () => resolve(Number(req.result) || 0);
				req.onerror = () => resolve(0);
			} catch {
				resolve(0);
			}
		});
	},

	async getAllKeys() {
		const db = await this.getDB();
		return new Promise((resolve) => {
			try {
				const transaction = db.transaction(this.storeName, "readonly");
				const req = transaction.objectStore(this.storeName).getAllKeys();
				req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
				req.onerror = () => resolve([]);
			} catch {
				resolve([]);
			}
		});
	}
};

// Expose to global scope for other modules
window.Utils = Utils;
window.DBManager = DBManager;
if (window.LyricsPlus) {
    window.LyricsPlus.Utils = Utils;
    window.LyricsPlus.DBManager = DBManager;
}
