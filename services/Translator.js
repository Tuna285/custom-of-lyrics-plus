const dictPath = "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict";
const PINYIN_MODERN_DICT_URL = "https://cdn.jsdelivr.net/npm/@pinyin-pro/data@1.3.1/json/modern.json";
const PINYIN_DICT_CACHE_NAME = "lyrics-plus-libs-v1";

// Translator Class - Coordinator for External Utils and API Delegation
class Translator {
	constructor(lang, isUsingNetease = false) {
		this.finished = { ja: false, ko: false, zh: false };
		this.isUsingNetease = isUsingNetease;
		this.initializationPromise = null;
		this.applyKuromojiFix();
		this.initializationPromise = this.initializeAsync(lang);
	}

	async initializeAsync(lang) {
		try {
			await this.createTranslator(lang);
		} catch (error) {
			console.error(`Failed to initialize translator for language ${lang}:`, error);
			throw error;
		}
	}

	// Delegate prompt building to Prompts module (for legacy direct access if any)
	static extractGeminiJson(text) {
		return GeminiClient.extractGeminiJson(text);
	}

	// Delegate API calls to GeminiClient
	static promote(key) {
		GeminiClient.promote(key);
	}

	static async callGemini(params) {
		return GeminiClient.callGemini(params);
	}

	async awaitFinished(language) {
		const langCode = language?.slice(0, 2);
		if (this.initializationPromise) await this.initializationPromise;
		if (langCode && !this.finished[langCode]) {
			await this.createTranslator(language);
		}
	}

	applyKuromojiFix() {
		if (typeof XMLHttpRequest.prototype.realOpen !== "undefined") return;
		XMLHttpRequest.prototype.realOpen = XMLHttpRequest.prototype.open;
		XMLHttpRequest.prototype.open = function (method, url, ...rest) {
			if (typeof url === "string" && url.indexOf(dictPath.replace("https://", "https:/")) === 0) {
				return this.realOpen(method, url.replace("https:/", "https://"), ...rest);
			}
			return this.realOpen(method, url, ...rest);
		};
	}

	async createTranslator(lang) {
		const langCode = typeof lang === "string" ? lang.slice(0, 2) : "";
		if (!langCode) return;
		switch (langCode) {
			case "ja":
				if (this.kuroshiro) return;
				await this.waitForGlobals(['Kuroshiro', 'KuromojiAnalyzer'], 10000);
				this.kuroshiro = new Kuroshiro.default();
				await this.kuroshiro.init(new KuromojiAnalyzer({ dictPath }));
				this.finished.ja = true;
				break;
			case "ko":
				if (this.koroman || this.Aromanize) return;
				try {
					await this.waitForGlobals(['koroman'], 5000);
					this.koroman = window.koroman;
				} catch (err) {
					if (typeof window.Aromanize !== "undefined") {
						this.Aromanize = window.Aromanize;
					} else {
						throw err;
					}
				}
				this.finished.ko = true;
				break;
			case "zh":
				if (!this.OpenCC) {
					await this.waitForGlobals(['OpenCC'], 5000);
					this.OpenCC = OpenCC;
				}
				Translator.ensurePinyinModernDict().catch(() => {});
				this.finished.zh = true;
				break;
		}
	}

	async waitForGlobals(globalNames, timeoutMs = 5000) {
		const startTime = Date.now();
		return new Promise((resolve, reject) => {
			const checkGlobals = () => {
				if (globalNames.every(name => typeof window[name] !== 'undefined')) { resolve(); return; }
				if (Date.now() - startTime > timeoutMs) { reject(new Error(`Timeout waiting for globals: ${globalNames.join(', ')}`)); return; }
				setTimeout(checkGlobals, 50);
			};
			checkGlobals();
		});
	}

	static normalizeRomajiString(s) {
		if (typeof s !== "string") return "";
		return s.replace(/\s{2,}/g, " ").trim();
	}

	async romajifyText(text, target = "romaji", mode = "spaced") {
		await this.awaitFinished("ja");
		const out = await this.kuroshiro.convert(text, { to: target, mode: mode, romajiSystem: "hepburn" });
		return Translator.normalizeRomajiString(out);
	}

	async convertToRomaja(text, target) {
		await this.awaitFinished("ko");
		if (target === "hangul") return text;
		if (this.koroman && typeof this.koroman.romanize === "function") {
			return this.koroman.romanize(text);
		}
		if (this.Aromanize && typeof this.Aromanize.hangulToLatin === "function") {
			return this.Aromanize.hangulToLatin(text, "rr");
		}
		throw new Error("Korean converter not initialized");
	}

	async convertChinese(text, from, target) {
		await this.awaitFinished("zh");
		const converter = this.OpenCC.Converter({ from: from, to: target });
		return converter(text);
	}

	static async ensurePinyinModernDict() {
		if (Translator._pinyinModernLoaded) return true;
		if (Translator._pinyinDictRetryAfter && Date.now() < Translator._pinyinDictRetryAfter) {
			return false;
		}
		if (typeof window === "undefined" || typeof window.pinyinPro?.addDict !== "function") {
			return false;
		}
		if (Translator._pinyinDictPromise) return Translator._pinyinDictPromise;

		Translator._pinyinDictPromise = (async () => {
			try {
				let dictData = null;
				if (typeof caches !== "undefined" && caches.open) {
					try {
						const cache = await caches.open(PINYIN_DICT_CACHE_NAME);
						const cached = await cache.match(PINYIN_MODERN_DICT_URL);
						if (cached) dictData = await cached.json();
					} catch (_) {}
				}

				if (!dictData && typeof fetch === "function") {
					const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
					const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
					try {
						const res = await fetch(PINYIN_MODERN_DICT_URL, controller ? { signal: controller.signal } : undefined);
						if (res && res.ok) {
							if (typeof caches !== "undefined" && caches.open) {
								caches.open(PINYIN_DICT_CACHE_NAME)
									.then((c) => c.put(PINYIN_MODERN_DICT_URL, res.clone()))
									.catch(() => {});
							}
							dictData = await res.json();
						}
					} finally {
						if (timer) clearTimeout(timer);
					}
				}

				if (dictData && typeof window.pinyinPro?.addDict === "function") {
					window.pinyinPro.addDict(dictData);
					Translator._pinyinModernLoaded = true;
					Translator._pinyinDictRetryAfter = 0;
					return true;
				}
			} catch (e) {
				console.warn("[Translator] Lazy @pinyin-pro/data load skipped, using core dict:", e?.message || e);
			}
			Translator._pinyinDictRetryAfter = Date.now() + 60000;
			Translator._pinyinDictPromise = null;
			return false;
		})();

		return Translator._pinyinDictPromise;
	}

	async convertToPinyin(text, options = {}) {
		await this.awaitFinished("zh");
		if (!Translator._pinyinModernLoaded) {
			await Promise.race([
				Translator.ensurePinyinModernDict(),
				new Promise((resolve) => setTimeout(resolve, 2500)),
			]);
		}
		// pinyin-pro exposes `window.pinyinPro` when loaded via bundled script
		if (typeof window.pinyinPro !== 'undefined' && typeof window.pinyinPro.pinyin === 'function') {
			try {
				// pinyin-pro.pinyin(text, { toneType: 'mark' }) returns pinyin with tone marks
				return window.pinyinPro.pinyin(text, { toneType: 'mark', type: 'string', ...options });
			} catch (e) {
				console.warn("[Translator] pinyin-pro failed:", e);
			}
		}
		console.warn("[Translator] pinyin-pro not available.");
		return text;
	}

	async loadPinyinPro() {
		// Compatibility fallback if anyone calls this
	}
}

window.Translator = Translator;
