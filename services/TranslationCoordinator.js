// services/TranslationCoordinator.js
window.LyricsPlus = window.LyricsPlus || {};

window.LyricsPlus.TranslationCoordinator = {
	_formatDuration(ms) {
		if (typeof ms !== "number" || isNaN(ms)) return "0.0s";
		return (ms / 1000).toFixed(1) + "s";
	},

	async lyricsSource(self, lyricsState, mode) {
		if (!lyricsState) return;

		// Timestamp to verify if this request is still the active one
		const requestTimestamp = Date.now();
		self.activeRequestTimestamp = requestTimestamp;

		let lyrics = mode === KARAOKE ? (lyricsState.synced || lyricsState.karaoke) : lyricsState[CONFIG.modes[mode]];
		//Fallback: if the preferred mode has no lyrics, use any available lyrics
		if (!lyrics) {
			lyrics = lyricsState.synced || lyricsState.karaoke || lyricsState.unsynced || lyricsState.genius || null;
			if (!lyrics) {
				self._setCurrentLyrics([]);
				return;
			}
		}

		//Clean up any existing progress flags from previous songs or when lyrics source/line-count changes
		const currentUri = lyricsState.uri;
		const lyricsLength = Array.isArray(lyrics) ? lyrics.length : 0;
		const lyricsSourceChanged = (self._lastLyricsProvider !== lyricsState.provider || self._lastLyricsLength !== lyricsLength);

		if (self.lastCleanedUri !== currentUri || lyricsSourceChanged) {
			//Remove all progress flags
			Object.keys(self).forEach(key => {
				if (key.includes(':inProgress')) {
					delete self[key];
				}
			});
			//Reset per-track progressive results
			self._dmResults = {};
			self._saveInProgress = null;
			self._failedFetches = {};

			//Clean up inflight requests for OLD tracks only (or current track if lyrics source changed)
			if (self._inflightGemini) {
				const keysToDelete = [];
				self._inflightGemini.forEach((value, key) => {
					//Key format: "uri:mode:style:pronoun", delete if URI doesn't match current or source changed
					if (!key.startsWith(currentUri + ':') || lyricsSourceChanged) {
						keysToDelete.push(key);
					}
				});
				keysToDelete.forEach(key => self._inflightGemini.delete(key));
			}

			self.lastCleanedUri = currentUri;
			self._lastLyricsProvider = lyricsState.provider;
			self._lastLyricsLength = lyricsLength;
		}

		//Handle translation and display modes efficiently
		const originalLanguage = this.provideLanguageCode(self, lyrics);
		let friendlyLanguage = null;

		if (originalLanguage) {
			try {
				friendlyLanguage = new Intl.DisplayNames(["en"], { type: "language" }).of(originalLanguage.split("-")[0])?.toLowerCase();
			} catch (error) {
				console.warn("Failed to get friendly language name:", error);
			}
		}

		// Debug logging for troubleshooting
		if (window.lyricsPlusDebug) {
			console.log("Language detection debug:", {
				originalLanguage,
				friendlyLanguage,
				lyricsLength: lyrics?.length,
				firstLineText: lyrics?.[0]?.text?.substring(0, 50),
				languageOverride: CONFIG.visual["translate:detect-language-override"],
				stateLanguage: self.state.language
			});
		}

		// Default to AI mode: use generic keys if no specific language detected
		const modeKey = !friendlyLanguage ? "gemini" : friendlyLanguage;

		const displayMode1 = CONFIG.visual[`translation-mode:${modeKey}`]
			|| ConfigUtils.getPersisted(`lyrics-plus:visual:translation-mode:${modeKey}`)
			|| "none";
		const displayMode2 = CONFIG.visual[`translation-mode-2:${modeKey}`]
			|| ConfigUtils.getPersisted(`lyrics-plus:visual:translation-mode-2:${modeKey}`)
			|| "none";

		self.language = originalLanguage;
		self.modeKey = modeKey; // Save for reset button to use
		self.displayMode = displayMode1; // Keep for legacy compatibility
		self.displayMode2 = displayMode2;

		const processMode = async (mode, baseLyrics) => {
			if (!mode || mode === "none") return null;
			try {
				let res;
				if (String(mode).startsWith("gemini")) {
					res = await this.getGeminiTranslation(self, lyricsState, baseLyrics, mode);
				} else {
					res = await this.getTraditionalConversion(self, lyricsState, baseLyrics, originalLanguage, mode);
				}
				const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
				if (unified?.applyModeOverrides && Array.isArray(res)) {
					const targetLang = CONFIG.visual["translate:target-language"] || "vi";
					res = unified.applyModeOverrides(currentUri, mode, targetLang, res, baseLyrics);
				}
				return res;
			} catch (error) {
				const prog = self.state.translationStatus;
				if (prog?.type === "progress" && prog?.trackUri === self.state.uri) {
					self.setState({ translationStatus: null });
				}
				if (!error?._notified) {
					const targetLang = CONFIG.visual["translate:target-language"] || "vi";
					const langName = (typeof Prompts !== "undefined" && Prompts.getLanguage) ? Prompts.getLanguage(targetLang).name : "Translation";
					const localModeLabels = {
						romaji: "Romaji",
						furigana: "Furigana",
						hiragana: "Hiragana",
						katakana: "Katakana",
						romaja: "Romaja",
						pinyin: "Pinyin",
						cn: "Simplified Chinese",
						hk: "Traditional Chinese (HK)",
						tw: "Traditional Chinese (TW)",
					};
					const modeDisplayName = localModeLabels[mode]
						? `${localModeLabels[mode]} conversion`
						: (mode === "gemini_romaji"
							? "Romaji, Romaja, Pinyin translation"
							: (mode === "gemini_furigana"
								? "Furigana translation"
								: `${langName} translation`));
					Spicetify.showNotification(getText("notifications.translationFailedWithReason", { mode: modeDisplayName, reason: error.message || "Unknown error" }), true, 4000);
				}
				return null; // Return null on failure
			}
		};

		const { uri } = lyricsState; // Capture the URI for this specific request

		// If no display modes are active, just optimize the original lyrics (e.g., to handle note lines)
		if ((!displayMode1 || displayMode1 === "none") && (!displayMode2 || displayMode2 === "none")) {
			const optimizedLyrics = TranslationUtils.optimizeTranslations(lyrics, null, null);
			self._setCurrentLyrics(Array.isArray(optimizedLyrics) ? optimizedLyrics : []);
			return;
		}

		// Progressive loading: keep results per track so Mode 1 does not disappear when Mode 2 finishes
		// CRITICAL: Use ||= instead of || to avoid resetting cached data on subsequent calls
		self._dmResults = self._dmResults || {};
		if (!self._dmResults[currentUri]) {
			self._dmResults[currentUri] = {};
		}

		// Ensure pronoun mode matches current track's setting (per-track memory with Auto default)
		const TrackSettings = window.LyricsPlus?.TrackSettings || window.TrackSettings;
		if (TrackSettings && currentUri) {
			CONFIG.visual["translate:pronoun-mode"] = TrackSettings.getPronoun(currentUri);
		}

		// Settings change detection logic adjusted to ignore initial undefined state
		const currentTargetLang = CONFIG.visual["translate:target-language"] || "vi";
		const currentStyleKey = CONFIG.visual["translate:translation-style"] || "smart_adaptive";
		const currentPronounKey = CONFIG.visual["translate:pronoun-mode"] || "default";

		// If _lastTargetLang / _lastStyleKey is undefined (first run), we initialize it and don't count it as a change
		if (self._lastTargetLang === undefined || self._lastStyleKey === undefined || self._lastPronounKey === undefined) {
			self._lastTargetLang = currentTargetLang;
			self._lastStyleKey = currentStyleKey;
			self._lastPronounKey = currentPronounKey;
		}

		const settingsChanged = (self._lastTargetLang !== currentTargetLang || self._lastStyleKey !== currentStyleKey || self._lastPronounKey !== currentPronounKey);

		if (settingsChanged) {
			if (self._dmResults?.[currentUri]) {
				// Clear only target language translation (gemini_vi), KEEP phonetic (furigana/romaji) intact
				delete self._dmResults[currentUri]["gemini_vi"];
			}
			if (self._failedFetches?.[currentUri]) {
				self._failedFetches[currentUri].delete("gemini_vi");
			}
			if (self._activeFetches?.[currentUri]) {
				self._activeFetches[currentUri].delete("gemini_vi");
			}
			console.log(`[Lyrics+] Translation settings changed (${self._lastTargetLang}/${self._lastStyleKey}/${self._lastPronounKey} → ${currentTargetLang}/${currentStyleKey}/${currentPronounKey}), re-fetching translation...`);
		}
		
		// Update tracking for next call
		self._lastTargetLang = currentTargetLang;
		self._lastStyleKey = currentStyleKey;
		self._lastPronounKey = currentPronounKey;

		// Async cache preload: Check UnifiedDB overrides + CacheManager for cached translations
		const tryLoadCachedTranslation = async (mode) => {
			if (!mode || mode === "none") return null;
			const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
			const targetLang = currentTargetLang || CONFIG.visual["translate:target-language"] || "vi";

			if (unified?.ready && !unified._userTracksLoaded) {
				await unified.ready();
			}

			if (!String(mode).startsWith("gemini")) {
				// Non-Gemini mode: return immediately ONLY if user saved a complete custom override
				return unified?.applyModeOverrides
					? unified.applyModeOverrides(currentUri, mode, targetLang, null, lyrics)
					: null;
			}

			try {
				const styleKey = CONFIG.visual["translate:translation-style"] || "smart_adaptive";
				const pronounKey = CONFIG.visual["translate:pronoun-mode"] || "default";
				const isPhonetic = (mode === "gemini_romaji" || mode === "gemini_furigana");
				// Phonetic tasks are independent of translation style and pronoun
				const cacheKey2 = isPhonetic
					? `${currentUri}:${mode}`
					: (targetLang === "vi"
						? `${currentUri}:${mode}:${styleKey}:${pronounKey}`
						: `${currentUri}:${targetLang}:${mode}:${styleKey}:${pronounKey}`);

				// Check L1 RAM synchronously first, then async L2 IndexedDB
				let memCached = CacheManager.getSync?.(cacheKey2) || await CacheManager.get(cacheKey2);
				if (!memCached && isPhonetic) {
					// Fallback to legacy phonetic key (which included style:pronoun)
					const legacyKey = `${currentUri}:${mode}:${styleKey}:${pronounKey}`;
					memCached = CacheManager.getSync?.(legacyKey) || await CacheManager.get(legacyKey);
					if (memCached) {
						CacheManager.set(cacheKey2, memCached);
					}
				}
				if (memCached && Array.isArray(memCached)) {
					if (Array.isArray(lyrics) && lyrics.length > 0 && memCached.length !== lyrics.length) {
						console.warn(`[Lyrics+] Cached translation length (${memCached.length}) does not match lyrics length (${lyrics.length}). Invalidating stale cache.`);
						CacheManager.delete(cacheKey2);
						memCached = null;
					} else {
						return unified?.applyModeOverrides
							? unified.applyModeOverrides(currentUri, mode, targetLang, memCached, lyrics)
							: memCached;
					}
				}

				// Fallback: check complete user override even when AI cache has not run yet
				if (unified?.applyModeOverrides) {
					const userOnly = unified.applyModeOverrides(currentUri, mode, targetLang, null, lyrics);
					if (Array.isArray(userOnly)) return userOnly;
				}
			} catch (e) {
				console.warn("[Lyrics+] Cache preload failed:", e);
			}
			return null;
		};

		// Preload cached translations in parallel (async)
		const needCache1 = Boolean(displayMode1 && displayMode1 !== "none" && !self._dmResults[currentUri][displayMode1]);
		const needCache2 = Boolean(displayMode2 && displayMode2 !== "none" && !self._dmResults[currentUri][displayMode2]);
		if (needCache1 || needCache2) {
			const [res1, res2] = await Promise.all([
				needCache1 ? tryLoadCachedTranslation(displayMode1) : Promise.resolve(undefined),
				needCache2 ? tryLoadCachedTranslation(displayMode2) : Promise.resolve(undefined),
			]);
			if (needCache1 && res1 !== undefined) self._dmResults[currentUri][displayMode1] = res1;
			if (needCache2 && res2 !== undefined) self._dmResults[currentUri][displayMode2] = res2;
		}

		// Get current results - always read from _dmResults to avoid stale closure
		const getResults = () => ({
			mode1: (displayMode1 && displayMode1 !== "none") ? (self._dmResults?.[currentUri]?.[displayMode1] || null) : null,
			mode2: (displayMode2 && displayMode2 !== "none") ? (self._dmResults?.[currentUri]?.[displayMode2] || null) : null
		});

		const updateCombinedLyrics = (force = false) => {
			// Guard clause: only skip if song has changed. Do NOT check activeRequestTimestamp
			// here — slow Gemini responses (40s+) are still valid results for THIS song, even if
			// lyricsSource was re-entered (e.g. by reasoning state changes triggering re-renders).
			if (self.state.uri !== uri) {
				return;
			}

			const { mode1, mode2 } = getResults();

			// If display mode is set but no result yet and not forced, skip update
			// This prevents overwriting with original lyrics when translation is pending
			if (!force && displayMode1 && displayMode1 !== "none" && !mode1 && !mode2) {
				// Still waiting for translation - don't overwrite existing display
				return;
			}

			// Smart deduplication and optimization
			const isMode1Pending = Boolean(activeMode1 && !mode1);
			const optimizedTranslations = TranslationUtils.optimizeTranslations(lyrics, mode1, mode2, isMode1Pending);
			self._setCurrentLyrics(Array.isArray(optimizedTranslations) ? optimizedTranslations : []);
		};

		// Check if we already have cached results
		const { mode1: cachedMode1, mode2: cachedMode2 } = getResults();

		// Debug logging for cache check
		if (window.lyricsPlusDebug) {
			console.log("[Lyrics+] lyricsSource debug:", {
				displayMode1, displayMode2,
				cachedMode1: !!cachedMode1, cachedMode2: !!cachedMode2,
				currentUri
			});
		}
		// Helper to check if a mode translation is already in-flight for the current UI
		// Note: Silent background pre-translations in _inflightGemini (with uiWanted=false)
		// are NOT in _activeFetches yet; letting them enter processMode -> getGeminiTranslation
		// upgrades inflight.uiWanted=true, promotes queue priority, and attaches UI update callbacks.
		const isModeInflight = (mode) => {
			if (!mode || mode === "none") return false;
			if (self._activeFetches?.[currentUri]?.has(mode)) {
				return true;
			}
			if (String(mode).startsWith("gemini")) {
				const styleKey = CONFIG.visual["translate:translation-style"] || "smart_adaptive";
				const pronounKey = CONFIG.visual["translate:pronoun-mode"] || "default";
				const targetLang = CONFIG.visual["translate:target-language"] || "vi";
				const isPhonetic = (mode === "gemini_romaji" || mode === "gemini_furigana");
				const cacheKey2 = isPhonetic
					? `${currentUri}:${mode}`
					: (targetLang === "vi"
						? `${currentUri}:${mode}:${styleKey}:${pronounKey}`
						: `${currentUri}:${targetLang}:${mode}:${styleKey}:${pronounKey}`);
				const inflight = self._inflightGemini?.get(cacheKey2);
				return Boolean(inflight && inflight.uiWanted);
			} else {
				const cacheKey = `${currentUri}:${mode}`;
				return !!(self._inflightTrad && self._inflightTrad.has(cacheKey));
			}
		};

		// If we have cached results, show them immediately
		// IMPORTANT: Only return early if ALL active modes are cached
		// Otherwise proceed to fetch the missing ones
		const activeMode1 = displayMode1 && displayMode1 !== "none";
		const activeMode2 = displayMode2 && displayMode2 !== "none";
		const hasFailed = (m) => Boolean(self._failedFetches?.[currentUri]?.has(m));
		const missingMode1 = activeMode1 && !cachedMode1 && !isModeInflight(displayMode1) && !hasFailed(displayMode1);
		const missingMode2 = activeMode2 && !cachedMode2 && !isModeInflight(displayMode2) && !hasFailed(displayMode2);

		if ((cachedMode1 || cachedMode2)) {
			updateCombinedLyrics(true);
		}

		if (!missingMode1 && !missingMode2) {
			// All active modes are cached or in-flight, no need to fetch
			// If currentLyrics is not yet set or is empty for this song, show base lyrics or cached
			if (!Array.isArray(self.state.currentLyrics) || self.state.currentLyrics.length === 0 || self.state.uri !== currentUri) {
				updateCombinedLyrics(true);
			}
			return;
		}

		// Register the new fetches synchronously to prevent duplicate triggers
		self._activeFetches = self._activeFetches || {};
		self._activeFetches[currentUri] = self._activeFetches[currentUri] || new Set();
		if (missingMode1 && activeMode1) self._activeFetches[currentUri].add(displayMode1);
		if (missingMode2 && activeMode2) self._activeFetches[currentUri].add(displayMode2);

		// No cache yet - show original lyrics immediately so UI isn't blank while waiting
		if (!cachedMode1 && !cachedMode2) {
			const isMode1Pending = Boolean(activeMode1 && !cachedMode1);
			const optimizedOriginal = TranslationUtils.optimizeTranslations(lyrics, null, null, isMode1Pending);
			self._setCurrentLyrics(Array.isArray(optimizedOriginal) ? optimizedOriginal : []);
		}

		// Staggered parallel execution: Phonetic starts first, Translation starts 500ms later
		// This avoids API contention while keeping total time close to parallel
		const isMode1Phonetic = String(displayMode1).includes('romaji') || String(displayMode1).includes('furigana') || String(displayMode1).includes('pinyin') || String(displayMode1).includes('romaja');
		const isMode2Phonetic = String(displayMode2).includes('romaji') || String(displayMode2).includes('furigana') || String(displayMode2).includes('pinyin') || String(displayMode2).includes('romaja');

		// Determine which mode is Phonetic (should start first) and which is Translation (delayed)
		let firstMode, secondMode, firstModeKey, secondModeKey;
		if (isMode2Phonetic && !isMode1Phonetic) {
			firstMode = displayMode2; secondMode = displayMode1;
			firstModeKey = 'mode2'; secondModeKey = 'mode1';
		} else if (isMode1Phonetic && !isMode2Phonetic) {
			firstMode = displayMode1; secondMode = displayMode2;
			firstModeKey = 'mode1'; secondModeKey = 'mode2';
		} else {
			// Both same type or neither Phonetic - just use order as-is
			firstMode = displayMode1; secondMode = displayMode2;
			firstModeKey = 'mode1'; secondModeKey = 'mode2';
		}

		const cleanActiveFetch = (mode) => {
			if (self._activeFetches?.[uri]) {
				self._activeFetches[uri].delete(mode);
			}
		};

		const markFetchFailed = (mode) => {
			if (!mode || mode === "none") return;
			self._failedFetches = self._failedFetches || {};
			self._failedFetches[currentUri] = self._failedFetches[currentUri] || new Set();
			self._failedFetches[currentUri].add(mode);
		};

		const isFirstMissing = firstModeKey === 'mode1' ? missingMode1 : missingMode2;
		const isSecondMissing = secondModeKey === 'mode1' ? missingMode1 : missingMode2;

		// Start first request immediately (non-blocking) only if it is missing
		const promise1 = isFirstMissing ? processMode(firstMode, lyrics).then(result => {
			if (self.state.uri !== uri) return;
			if (self._dmResults?.[currentUri]) self._dmResults[currentUri][firstMode] = result;
			if (result === null) {
				markFetchFailed(firstMode);
			}
			updateCombinedLyrics(true);
		}).catch(error => {
			if (self.state.uri !== uri) return;
			console.warn(`Display ${firstMode} failed:`, error.message);
			markFetchFailed(firstMode);
			updateCombinedLyrics(true);
		}).finally(() => {
			cleanActiveFetch(firstMode);
		}) : Promise.resolve();

		// Only stagger when both modes hit Gemini using the exact same model on a single API key.
		// When using >=2 API keys, separate phonetic/translation models, or local conversion, fire in parallel (0ms delay).
		const bothGemini = String(firstMode || '').startsWith('gemini') && String(secondMode || '').startsWith('gemini');
		const hasMultipleKeys = (window.GeminiClient?.getApiKeys?.() || []).length >= 2;
		const transModel = CONFIG?.visual?.["gemini:model"] || "gemini-3.6-flash";
		const phonModel = CONFIG?.visual?.["gemini:phonetic-model"] || "gemini-3.5-flash-lite";
		const usesDistinctModels = (isMode1Phonetic !== isMode2Phonetic) && (transModel !== phonModel);
		const secondDelayMs = (isFirstMissing && bothGemini && !hasMultipleKeys && !usesDistinctModels) ? 200 : 0;
		const promise2 = isSecondMissing ? new Promise(resolve => setTimeout(resolve, secondDelayMs)).then(() => {
			return processMode(secondMode, lyrics).then(result => {
				if (self.state.uri !== uri) return;
				if (self._dmResults?.[currentUri]) self._dmResults[currentUri][secondMode] = result;
				if (result === null) {
					markFetchFailed(secondMode);
				}
				updateCombinedLyrics(true);
			}).catch(error => {
				if (self.state.uri !== uri) return;
				console.warn(`Display ${secondMode} failed:`, error.message);
				markFetchFailed(secondMode);
				updateCombinedLyrics(true);
			}).finally(() => {
				cleanActiveFetch(secondMode);
			});
		}) : Promise.resolve();

		// Auto-save cache after all translations complete
		Promise.allSettled([promise1, promise2]).then(() => {
			// Only save if still on the same track
			if (self.state.uri !== uri) {
				console.log(`[Lyrics+] Skip cache - track changed`);
				return;
			}

			// If already cached or save is in-progress, no need to save again
			if (self.state.isCached || self._saveInProgress === uri) {
				return;
			}
			self._saveInProgress = uri;

			const currentLyrics = self.state.currentLyrics;
			if (!currentLyrics || currentLyrics.length === 0) {
				console.log(`[Lyrics+] Skip cache - no currentLyrics`);
				return;
			}

			// Validate line count matches original lyrics
			const originalLyrics = lyricsState.synced || lyricsState.unsynced || [];
			const originalCount = Array.isArray(originalLyrics) ? originalLyrics.length : 0;
			const translatedCount = currentLyrics.length;

			if (originalCount > 0 && translatedCount !== originalCount) {
				console.warn(`[Lyrics+] Skip cache - line count mismatch: original=${originalCount}, translated=${translatedCount}`);
				return;
			}

			// All validations passed - cache immediately
			const fullData = {
				synced: lyricsState.synced,
				unsynced: lyricsState.unsynced,
				provider: lyricsState.provider,
				copyright: lyricsState.copyright,
				uri: uri,
				romaji: self.state.romaji,
				furigana: self.state.furigana,
				hiragana: self.state.hiragana,
				katakana: self.state.katakana,
				hangul: self.state.hangul,
				romaja: self.state.romaja,
				cn: self.state.cn,
				hk: self.state.hk,
				tw: self.state.tw,
				musixmatchTranslation: self.state.musixmatchTranslation,
				neteaseTranslation: self.state.neteaseTranslation,
				currentLyrics: currentLyrics,
				language: self.state.language,
			};
			this.saveLocalLyrics(self, uri, fullData);
			console.log(`[Lyrics+] Auto-cached lyrics (${translatedCount} lines) for: ${uri.split(':').pop()}`);
		});
	},

	async getGeminiTranslation(self, lyricsState, lyrics, mode, silent = false) {
		let apiKeys = [];
		try {
			const rawKeys = ConfigUtils.getPersisted(`${APP_NAME}:visual:gemini-api-keys`);
			if (rawKeys) {
				const parsed = JSON.parse(rawKeys);
				if (Array.isArray(parsed)) {
					apiKeys = parsed.filter(k => typeof k === 'string' && k.trim() !== '');
				}
			}
		} catch (e) {
			console.warn("[Lyrics+] Failed to parse gemini-api-keys:", e);
		}

		// Fallback to legacy single keys if dynamic list is empty
		if (apiKeys.length === 0) {
			const viKey = ConfigUtils.getPersisted(`${APP_NAME}:visual:gemini-api-key`);
			const romajiKey = ConfigUtils.getPersisted(`${APP_NAME}:visual:gemini-api-key-romaji`);
			if (mode === "gemini_romaji") {
				apiKeys = [romajiKey, viKey].filter(Boolean);
			} else {
				apiKeys = [viKey, romajiKey].filter(Boolean);
			}
		}

		if (apiKeys.length === 0) {
			throw new Error("API key missing. Please add at least one key in Settings.");
		}

		// --- 1. CONFIG VALIDATION (Sync) ---
		let wantSmartPhonetic = (mode === "gemini_romaji" || mode === "gemini_furigana");
		let wantFurigana = (mode === "gemini_furigana");

		if (!Array.isArray(lyrics) || lyrics.length === 0) {
			throw new Error("No lyrics to translate.");
		}

		// --- 2. CACHE CHECK (Async) ---
		const styleKey = CONFIG.visual["translate:translation-style"] || "smart_adaptive";
		const pronounKey = CONFIG.visual["translate:pronoun-mode"] || "default";
		const targetLang = CONFIG.visual["translate:target-language"] || "vi";
		const cacheKey = mode;
		// Phonetic tasks are independent of translation style and pronoun
		const cacheKey2 = wantSmartPhonetic
			? `${lyricsState.uri}:${cacheKey}`
			: (targetLang === "vi"
				? `${lyricsState.uri}:${cacheKey}:${styleKey}:${pronounKey}`
				: `${lyricsState.uri}:${targetLang}:${cacheKey}:${styleKey}:${pronounKey}`);

		// Await Cache (L1 -> L2 logic inside CacheManager)
		let cached = await CacheManager.get(cacheKey2);
		if (!cached && wantSmartPhonetic) {
			// Fallback to legacy phonetic key (which included style:pronoun)
			const legacyKey = `${lyricsState.uri}:${cacheKey}:${styleKey}:${pronounKey}`;
			cached = await CacheManager.get(legacyKey);
			if (cached && Array.isArray(cached) && cached.length === lyrics.length) {
				CacheManager.set(cacheKey2, cached);
			}
		}
		if (cached && Array.isArray(cached)) {
			if (cached.length !== lyrics.length) {
				console.warn(`[Lyrics+] Cache length mismatch! Cached: ${cached.length}, Current lyrics: ${lyrics.length}. Invalidating stale cache.`);
				await CacheManager.delete(cacheKey2);
			} else {
				if (silent) {
					const u = lyricsState.uri;
					queueMicrotask(() => this._maybeClearPretranslateChip(self, u));
				}
				return cached;
			}
		}

		// --- 3. IN-FLIGHT DEDUPLICATION ---
		self._inflightGemini = self._inflightGemini || new Map();
		if (self._inflightGemini.has(cacheKey2)) {
			const inflight = self._inflightGemini.get(cacheKey2);
			if (!silent) {
				inflight.uiWanted = true;
				Translator.promote(cacheKey2);
				if (lyricsState.uri === self.state.uri) {
					self.setState({
						isTranslating: true,
						translationIndicatorUri: lyricsState.uri,
						translationStatus: null,
						reasoningContent: "",
						reasoningStreams: {},
						reasoningActiveTab: null,
					});
				}
			}
			return inflight.promise;
		}

		// --- 4. PREPARE REQUEST ---
		const text = lyrics.map((l) => l?.text || " ").join("\n");
		const inflight = { uiWanted: !silent, promise: null };
		const trackUri = lyricsState.uri;

		if (!silent) {
			self._geminiUiStartTime = self._geminiUiStartTime || {};
			if (self._geminiUiStartTime[trackUri] == null) {
				self._geminiUiStartTime[trackUri] = Date.now();
			}
		}

        // --- 5. EXECUTE (Async) ---
        const executionPromise = (async () => {
			if (silent) {
				self._pretranslatePending = self._pretranslatePending || {};
				self._pretranslatePending[trackUri] = (self._pretranslatePending[trackUri] || 0) + 1;
			}
            try {
				if (inflight.uiWanted && trackUri === self.state.uri) {
					self.setState({
						isTranslating: true,
						translationIndicatorUri: trackUri,
						translationStatus: null,
						reasoningContent: "",
						reasoningStreams: {},
						reasoningActiveTab: null,
					});
				}

                const taskKey = wantSmartPhonetic ? "phonetic" : "translation";
                let lastUiReasoning = "";
                const handleReasoningProgress = (partial) => {
                    if (!inflight.uiWanted || trackUri !== self.state.uri) return;
                    if (!partial || partial === lastUiReasoning) return;
                    lastUiReasoning = partial;
                    self.setState((prev) => {
                        const prevStreams = prev.reasoningStreams || {};
                        const wasEmpty = !prevStreams[taskKey] || !String(prevStreams[taskKey]).trim();
                        const next = {
                            reasoningStreams: { ...prevStreams, [taskKey]: partial },
                        };
                        if (wasEmpty && !prev.reasoningActiveTab) {
                            next.reasoningActiveTab = taskKey;
                        }
                        return next;
                    });
                };

				// Wait for tempo/tonality detection if pending for this track
				if (trackUri === self.state.uri && self._tempoPromise) {
					try {
						await Promise.race([self._tempoPromise, new Promise((r) => setTimeout(r, 400))]);
					} catch (_) {}
				}

				const isCurrentTrack = trackUri === self.state.uri;
				const trackInfo = isCurrentTrack ? (self.currentTrackInfo || {}) : {};
				const trackMetadata = {
					title: lyricsState.title || (isCurrentTrack ? self.state.title : null) || trackInfo.title,
					artist: lyricsState.artist || (isCurrentTrack ? self.state.artist : null) || trackInfo.artist,
					album: lyricsState.album || (isCurrentTrack ? self.state.album : null) || trackInfo.album,
					year: lyricsState.year || (isCurrentTrack ? self.state.year : null) || trackInfo.year,
					isExplicit: lyricsState.isExplicit ?? (isCurrentTrack ? self.state.isExplicit : null) ?? trackInfo.isExplicit,
					tempo: (isCurrentTrack ? self.state.tempoBpm : null) ?? lyricsState.tempoBpm ?? null,
					tonality: (isCurrentTrack ? self.state.tonality : null) ?? lyricsState.tonality ?? null,
				};

				// Core rotation and retry loop
				let result = null;
				let lastError = null;
				
				// Initialize global API key index and dead keys quarantine map
				window._lyricsPlusApiKeyIndex = window._lyricsPlusApiKeyIndex || 0;
				window._lyricsPlusDeadKeys = window._lyricsPlusDeadKeys || new Map();

				const now = Date.now();
				// Filter out keys currently quarantined for quota exhaustion
				const healthyKeys = apiKeys.filter((k) => {
					const deadUntil = window._lyricsPlusDeadKeys.get(k);
					return !deadUntil || deadUntil < now;
				});
				const candidateKeys = healthyKeys.length > 0 ? healthyKeys : apiKeys;

				let startIdx = window._lyricsPlusApiKeyIndex % candidateKeys.length;
				window._lyricsPlusApiKeyIndex = (startIdx + 1) % candidateKeys.length;

				// Cap attempts: Maximum 3 keys per song to protect daily quota (e.g. 20 RPD free tier)
				const maxAttempts = Math.min(3, candidateKeys.length);
				let consecutive503Count = 0;

				for (let attempt = 0; attempt < maxAttempts; attempt++) {
					const currentApiKey = candidateKeys[(startIdx + attempt) % candidateKeys.length];
					const masked = currentApiKey.length > 8 ? `...${currentApiKey.slice(-5)}` : "••••";
					try {
						console.log(`[Lyrics+] Translation attempt ${attempt + 1}/${maxAttempts} using API key ending in: ${masked}`);
						
						result = await Translator.callGemini({
							apiKey: currentApiKey,
							artist: lyricsState.artist || self.state.artist,
							title: lyricsState.title || self.state.title,
							text,
							styleKey,
							pronounKey,
							wantSmartPhonetic,
							wantFurigana,
							targetLang,
							priority: inflight.uiWanted,
							taskId: cacheKey2,
							onReasoningProgress: handleReasoningProgress,
							trackMetadata,
						});
						
						// If successful, remove from dead keys and break
						window._lyricsPlusDeadKeys.delete(currentApiKey);
						break;
					} catch (err) {
						lastError = err;
						const errMsg = String(err.message || err).toLowerCase();
						const is503 = err.status === 503 || /service unavailable|overloaded|high demand/i.test(errMsg);
						const is429 = err.status === 429 || /rate limit|resource_exhausted|too many requests/i.test(errMsg);

						// Quarantine exhausted key to prevent subsequent songs from burning requests on it
						if (is429) {
							const isDaily = /quota|resource_exhausted/i.test(errMsg);
							const quarantineMs = isDaily ? 30 * 60 * 1000 : 60 * 1000;
							window._lyricsPlusDeadKeys.set(currentApiKey, Date.now() + quarantineMs);
							console.warn(`[Lyrics+] Key ending in ${currentApiKey.slice(-5)} rate limited (429). Quarantined for ${quarantineMs / 1000}s.`);
						}

						// Clear reasoning progress for the failed attempt to let next key start clean
						if (inflight.uiWanted && trackUri === self.state.uri) {
							self.setState((prev) => {
								const prevStreams = prev.reasoningStreams || {};
								return {
									reasoningStreams: { ...prevStreams, [taskKey]: "" }
								};
							});
						}

						// Emergency brake for 503: Google backend is overloaded across all projects.
						// Retrying across all 15 keys will not help and burns daily quotas.
						if (is503) {
							consecutive503Count++;
							if (consecutive503Count >= 2 || attempt >= maxAttempts - 1) {
								console.warn(`[Lyrics+] Google API is overloaded (503). Halting failover loop to preserve daily quota.`);
								throw err;
							}
							console.warn(`[Lyrics+] Google API overloaded (503). Waiting 1.5s before 1 retry...`);
							await new Promise((r) => setTimeout(r, 1500));
						} else if (attempt < maxAttempts - 1) {
							// Gentle 800ms cooldown between key switches to protect RPM limits
							console.warn(`[Lyrics+] API key attempt ${attempt + 1}/${maxAttempts} failed, switching to next key in 800ms... Error:`, errMsg);
							await new Promise((r) => setTimeout(r, 800));
						}

						if (attempt >= maxAttempts - 1) {
							throw err;
						}
					}
				}

				if (!result) {
					throw lastError || new Error("Failed to get translation from all API keys.");
				}

				const { vi, translation, phonetic, duration, reasoningContent } = result;

                if (duration != null && inflight.uiWanted && trackUri === self.state.uri) {
					const otherPending = [...self._inflightGemini.keys()].some(
						(k) => k.startsWith(trackUri + ":") && k !== cacheKey2
					);
					if (!otherPending) {
						const startedAt = (self._geminiUiStartTime || {})[trackUri];
						const total = startedAt ? (Date.now() - startedAt) : (Number(duration) || 0);
						if (self._geminiUiStartTime) delete self._geminiUiStartTime[trackUri];
						self.setState({
							translationStatus: {
								type: "success",
								text: getText("notifications.translatedIn", { duration: this._formatDuration(total) }),
								trackUri,
							},
						});
						setTimeout(() => {
							self.setState((s) =>
								s.translationStatus?.trackUri === trackUri ? { translationStatus: null } : {}
							);
						}, 3000);
					}
                }

                if (reasoningContent && inflight.uiWanted && trackUri === self.state.uri) {
                    self.setState((prev) => ({
                        reasoningStreams: { ...(prev.reasoningStreams || {}), [taskKey]: reasoningContent },
                    }));
                }

                // Process Result
                const transLines = translation || vi;
                let outText = wantSmartPhonetic ? (Array.isArray(transLines) ? transLines : phonetic) : transLines;
                if (!outText) throw new Error("Empty result from Gemini.");

                let lines = Array.isArray(outText) ? outText : (typeof outText === 'string' ? outText.split("\n") : null);
                if (!lines) throw new Error("Invalid translation format.");

                const mapped = lyrics.map((line, i) => ({
                    ...line,
                    text: lines[i]?.trim() || line?.text || "",
                    originalText: line?.text || "",
                }));

                // --- 6. SAVE TO CACHE (Fire & Forget) ---
                CacheManager.set(cacheKey2, mapped);

                return mapped;

            } catch (err) {
                if (inflight.uiWanted && trackUri === self.state.uri) {
					if (self._geminiUiStartTime && self._geminiUiStartTime[trackUri] != null) {
						delete self._geminiUiStartTime[trackUri];
					}
                    self.setState({
                        translationStatus: {
							type: 'error',
							text: err.message || getText("notifications.translationFailed"),
							trackUri,
						},
                    });
                    try {
                        const targetLang = CONFIG.visual?.["translate:target-language"] || "vi";
                        const Prompts = (window.LyricsPlus && window.LyricsPlus.Prompts) || window.Prompts;
                        const langName = Prompts?.getLanguage ? Prompts.getLanguage(targetLang).name : "Translation";
                        const modeDisplayName = wantSmartPhonetic ? (wantFurigana ? "Furigana" : "Phonetic") : `${langName} translation`;
                        const failReason = err.message || "Unknown error";
                        const failMsg = typeof getText === "function"
                            ? getText("notifications.translationFailedWithReason", { mode: modeDisplayName, reason: failReason })
                            : `${modeDisplayName} failed: ${failReason}`;
                        Spicetify.showNotification(failMsg, true, 4000);
                        err._notified = true;
                    } catch (_) {}
                    setTimeout(() => {
						self.setState((s) =>
							s.translationStatus?.trackUri === trackUri ? { translationStatus: null } : {}
						);
					}, 5000);
                }
                throw err;
            } finally {
                self._inflightGemini.delete(cacheKey2);
				if (silent) {
					const u = trackUri;
					self._pretranslatePending = self._pretranslatePending || {};
					self._pretranslatePending[u] = Math.max(0, (self._pretranslatePending[u] || 1) - 1);
					if (self._pretranslatePending[u] <= 0) {
						delete self._pretranslatePending[u];
					}
					queueMicrotask(() => this._maybeClearPretranslateChip(self, u));
				}
                if (inflight.uiWanted && trackUri === self.state.uri) {
					const hasMoreGemini = [...self._inflightGemini.keys()].some((k) => k.startsWith(trackUri + ':'));
					if (!hasMoreGemini) {
						self.setState({ isTranslating: false, translationIndicatorUri: null });
					}
				}
            }
        })();

		inflight.promise = executionPromise;
		self._inflightGemini.set(cacheKey2, inflight);

		return executionPromise;
	},

	async getTraditionalConversion(self, lyricsState, lyrics, language, displayMode) {
		if (window.lyricsPlusDebug) {
			console.log("[Lyrics+] getTraditionalConversion called:", { language, displayMode, lyricsCount: lyrics?.length, uri: lyricsState?.uri?.split(':').pop() });
		}

		if (!Array.isArray(lyrics)) {
			if (window.lyricsPlusDebug) console.log("[Lyrics+] getTraditionalConversion - REJECTED: lyrics is not array");
			throw new Error("Invalid lyrics format for conversion.");
		}

		const cacheKey = `${lyricsState.uri}:trad:${language}:${displayMode}`;

		const mergeTiming = (converted) => {
			if (!Array.isArray(converted)) return converted;
			return converted.map((item, i) => {
				const src = lyrics[i] || {};
				const text = typeof item === "string" ? item : item?.text;
				return {
					...src,
					...(typeof item === "object" && item !== null ? item : {}),
					text: text ?? src.text ?? "",
					startTime: src.startTime,
					endTime: src.endTime,
				};
			});
		};

		// Await Cache
		const cached = await CacheManager.get(cacheKey);
		if (cached && Array.isArray(cached)) {
			if (cached.length !== lyrics.length) {
				console.warn(`[Lyrics+] Trad cache length mismatch! Cached: ${cached.length}, Current lyrics: ${lyrics.length}. Invalidating stale cache.`);
				await CacheManager.delete(cacheKey);
			} else {
				if (window.lyricsPlusDebug) console.log("[Lyrics+] getTraditionalConversion - CACHE HIT, returning cached");
				return mergeTiming(cached);
			}
		}

		// De-duplicate concurrent calls
		self._inflightTrad = self._inflightTrad || new Map();
		const inflightKey = cacheKey;
		if (self._inflightTrad.has(inflightKey)) {
			if (window.lyricsPlusDebug) console.log("[Lyrics+] getTraditionalConversion - INFLIGHT HIT, waiting for existing request");
			return self._inflightTrad.get(inflightKey);
		}

		if (window.lyricsPlusDebug) console.log("[Lyrics+] getTraditionalConversion - Proceeding to translateLyrics");

		const executionPromise = (async () => {
			let pendingTimer = null;
			try {
				pendingTimer = setTimeout(() => {
					try {
						Spicetify.showNotification(getText("notifications.stillConverting"), false, 2000);
					} catch (e) {
						if (window.lyricsPlusDebug) console.warn("[Lyrics+] Could not show notification:", e);
					}
				}, 3000);

				const translated = await this.translateLyrics(self, language, lyrics, displayMode);

				if (translated !== undefined && translated !== null) {
					let cachePayload = translated;
					if (Array.isArray(translated) && translated.length > 0 && typeof translated[0] !== 'string') {
						cachePayload = translated.map(t => ({ text: t?.text ?? "" }));
					}
					CacheManager.set(cacheKey, cachePayload);
					return mergeTiming(translated);
				}
				throw new Error("Empty result from conversion.");

			} finally {
				if (pendingTimer) clearTimeout(pendingTimer);
				self._inflightTrad.delete(inflightKey);
			}
		})();

		self._inflightTrad.set(inflightKey, executionPromise);
		return executionPromise;
	},

	provideLanguageCode(self, lyrics) {
		if (!lyrics) return null;

		const provider = CONFIG.visual["translate:translated-lyrics-source"];

		if (provider !== "geminiVi" && provider && CONFIG.visual["translate:detect-language-override"] !== "off") {
			return CONFIG.visual["translate:detect-language-override"];
		}

		return Utils.detectLanguage(lyrics);
	},

	async translateLyrics(self, language, lyrics, targetConvert) {
		if (window.lyricsPlusDebug) {
			console.log("[Lyrics+] translateLyrics called:", { language, targetConvert, lyricsCount: lyrics?.length });
		}

		if (!language || !Array.isArray(lyrics) || String(targetConvert).startsWith("gemini")) {
			return lyrics;
		}

		if (!self.translator) {
			self.translator = new Translator(language);
		}
		await self.translator.awaitFinished(language);

		let result;
		try {
			if (language === "ja") {
				const map = {
					romaji: { target: "romaji", mode: "spaced" },
					furigana: { target: "hiragana", mode: "furigana" },
					hiragana: { target: "hiragana", mode: "normal" },
					katakana: { target: "katakana", mode: "normal" },
				};

				if (!map[targetConvert]) return lyrics;

				result = await Promise.all(
					lyrics.map(async (lyric) => await self.translator.romajifyText(lyric?.text || "", map[targetConvert].target, map[targetConvert].mode))
				);
			} else if (language === "ko") {
				if (targetConvert !== "romaja") return lyrics;
				result = await Promise.all(lyrics.map(async (lyric) => await self.translator.convertToRomaja(lyric?.text || "", targetConvert)));
			} else if (language === "zh-hans") {
				if (targetConvert === "pinyin") {
					result = await Promise.all(
						lyrics.map(async (lyric) => await self.translator.convertToPinyin(lyric?.text || "", { toneType: "mark", type: "string" }))
					);
					const anyChanged = lyrics.some((lyric, i) => (result?.[i] ?? "") !== (lyric?.text || ""));
					if (!anyChanged) {
						Spicetify.showNotification(getText("notifications.pinyinLibraryUnavailable"), true, 4000);
					}
				} else {
					const map = {
						cn: { from: "cn", target: "cn" },
						tw: { from: "cn", target: "tw" },
						hk: { from: "cn", target: "hk" },
					};

					if (targetConvert === "cn") {
						Spicetify.showNotification(getText("notifications.conversionSkippedAlreadySimplified"), false, 2000);
						return lyrics;
					}

					if (!map[targetConvert]) return lyrics;

					result = await Promise.all(
						lyrics.map(async (lyric) => await self.translator.convertChinese(lyric?.text || "", map[targetConvert].from, map[targetConvert].target))
					);
				}
			} else if (language === "zh-hant") {
				if (targetConvert === "pinyin") {
					result = await Promise.all(
						lyrics.map(async (lyric) => await self.translator.convertToPinyin(lyric?.text || "", { toneType: "mark", type: "string" }))
					);
					const anyChanged = lyrics.some((lyric, i) => (result?.[i] ?? "") !== (lyric?.text || ""));
					if (!anyChanged) {
						Spicetify.showNotification(getText("notifications.pinyinLibraryUnavailable"), true, 4000);
					}
				} else {
					const map = {
						cn: { from: "t", target: "cn" },
						hk: { from: "t", target: "hk" },
						tw: { from: "t", target: "tw" },
					};

					if (!map[targetConvert]) return lyrics;

					result = await Promise.all(
						lyrics.map(async (lyric) => await self.translator.convertChinese(lyric?.text || "", map[targetConvert].from, map[targetConvert].target))
					);
				}
			}

			if (!Array.isArray(result)) return lyrics;
			const res = Utils.processTranslatedLyrics(result, lyrics);
			return res;
		} catch (error) {
			Spicetify.showNotification(getText("notifications.conversionFailed", { error: error.message || "Unknown error" }), true, 3000);
			console.error("Translation error:", error);
		}
	},

	async saveLocalLyrics(self, uri, lyrics) {
		const lyricsToSave = { ...lyrics };

		if (lyricsToSave.genius) {
			lyricsToSave.unsynced = lyricsToSave.genius.split("<br>").map((lyc) => {
				return {
					text: lyc.replace(/<[^>]*>/g, ""),
				};
			});
			lyricsToSave.genius = null;
		}

		const fullLyricsData = {
			...lyricsToSave,
			romaji: self.state.romaji,
			furigana: self.state.furigana,
			hiragana: self.state.hiragana,
			katakana: self.state.katakana,
			hangul: self.state.hangul,
			romaja: self.state.romaja,
			cn: self.state.cn,
			hk: self.state.hk,
			tw: self.state.tw,
			musixmatchTranslation: self.state.musixmatchTranslation,
			neteaseTranslation: self.state.neteaseTranslation,
			currentLyrics: this._reattachTiming(
				self,
				self.state.currentLyrics,
				lyricsToSave.synced || lyricsToSave.unsynced
			),
			language: self.state.language,
			timestamp: Date.now()
		};

		try {
			await DBManager.set(uri, fullLyricsData);

			if (!self.state.isCached) {
				self.setState({ isCached: true });
			}
		} catch (e) {
			console.error("[Lyrics+] Failed to save to IndexedDB:", e);
		}
	},

	async deleteLocalLyrics(self, uri) {
		try {
			await DBManager.delete(uri);
			self.setState({ isCached: false });
		} catch (e) {
			console.error("[Lyrics+] Failed to delete from IndexedDB:", e);
		}
	},

	async resetTranslationCache(self, uri, modesToClear = null) {
		let clearedCount = 0;
		let geminiClearedCount = 0;
		
		// 1. Synchronous cleanup FIRST (prevents race conditions with immediate React renders)
		if (self._dmResults && self._dmResults[uri]) {
			if (modesToClear && modesToClear.length > 0) {
				modesToClear.forEach(mode => {
					delete self._dmResults[uri][mode];
				});
			} else {
				delete self._dmResults[uri];
			}
		}
		if (self._failedFetches && self._failedFetches[uri]) {
			if (modesToClear && modesToClear.length > 0) {
				modesToClear.forEach(mode => {
					self._failedFetches[uri].delete(mode);
				});
			} else {
				delete self._failedFetches[uri];
			}
		}
		if (self._inflightGemini) {
			const keysToDelete = [];
			for (const [key] of self._inflightGemini) {
				if (!key.includes(uri)) continue;
				if (modesToClear && modesToClear.length > 0) {
					if (modesToClear.some(mode => key.includes(`:${mode}:`) || key.includes(`:${mode}`))) {
						keysToDelete.push(key);
					}
				} else {
					keysToDelete.push(key);
				}
			}
			keysToDelete.forEach(key => self._inflightGemini.delete(key));
		}
		if (typeof CacheManager !== "undefined") {
			CacheManager.clearL1();
		}

		// 2. Asynchronous cache purge across L2 IndexedDB and localStorage
		if (modesToClear && modesToClear.length > 0) {
			// Match any cache key belonging to this song URI and any of the modes being cleared
			// Keys can be:
			// - ${uri}:${mode}:${styleKey}:${pronounKey} (vi / phonetic)
			// - ${uri}:${targetLang}:${mode}:${styleKey}:${pronounKey} (en / others)
			// - ${uri}:${mode} (traditional)
			const isKeyMatching = (key) => {
				if (!key || typeof key !== "string" || !key.includes(uri)) return false;
				return modesToClear.some(mode => {
					if (!mode || mode === "none") return false;
					return key.includes(`:${mode}:`) || key.endsWith(`:${mode}`) || key.includes(`:${mode}`);
				});
			};

			clearedCount = await CacheManager.clearByPattern(isKeyMatching);

			try {
				const persistKey = `${APP_NAME}:gemini-cache`;
				const persistedCache = JSON.parse(localStorage.getItem(persistKey)) || {};
				const keysToDelete = Object.keys(persistedCache).filter(isKeyMatching);
				keysToDelete.forEach(key => {
					delete persistedCache[key];
					geminiClearedCount++;
				});
				if (keysToDelete.length > 0) {
					localStorage.setItem(persistKey, JSON.stringify(persistedCache));
				}
			} catch (e) {
				console.warn("[Lyrics+] Failed to clear persisted Gemini cache:", e);
			}

			if (!modesToClear || modesToClear.length > 1) {
				const baseLyrics = self.state.synced || self.state.unsynced || self.state.genius || [];
				self._setCurrentLyrics(baseLyrics);
			}
		} else {
			clearedCount = await CacheManager.clearByUri(uri);

			try {
				const persistKey = `${APP_NAME}:gemini-cache`;
				const persistedCache = JSON.parse(localStorage.getItem(persistKey)) || {};
				const keysToDelete = Object.keys(persistedCache).filter(key => key.includes(uri));
				keysToDelete.forEach(key => {
					delete persistedCache[key];
					geminiClearedCount++;
				});
				localStorage.setItem(persistKey, JSON.stringify(persistedCache));
			} catch (e) {
				console.warn("[Lyrics+] Failed to clear persisted Gemini cache:", e);
			}

			const baseLyrics = self.state.synced || self.state.unsynced || self.state.genius || [];
			self._setCurrentLyrics(baseLyrics);
		}

		if (!modesToClear) {
			self.setState({
				romaji: null,
				furigana: null,
				hiragana: null,
				katakana: null,
				hangul: null,
				romaja: null,
				cn: null,
				hk: null,
				tw: null,
				musixmatchTranslation: null,
				neteaseTranslation: null,
			});
		}

		const totalCleared = clearedCount + geminiClearedCount;
		const modeKey = self.modeKey || "gemini";
		const dm1 = CONFIG.visual[`translation-mode:${modeKey}`];
		const dm2 = CONFIG.visual[`translation-mode-2:${modeKey}`];
		const activeGemini = [dm1, dm2].some((m) => m && m !== "none" && String(m).startsWith("gemini"));
		const hasSelectiveModes = modesToClear && modesToClear.length > 0;
		const touchesGemini = !modesToClear || modesToClear.some((m) => String(m).startsWith("gemini"));
		const showProgress =
			activeGemini &&
			touchesGemini &&
			(modesToClear == null || totalCleared > 0 || hasSelectiveModes);

		if (showProgress) {
			self.setState({
				translationStatus: {
					type: "progress",
					text: getText("notifications.reTranslating"),
					trackUri: self.state.uri,
				},
			});
		}

		const currentMode = self.state?.mode !== -1 && self.state?.mode !== undefined
			? self.state.mode
			: (self.state?.synced ? 1 : (self.state?.unsynced ? 2 : (self.state?.karaoke ? 0 : -1)));
		this.lyricsSource(self, self.state, currentMode);

		if (!showProgress) {
			const clearedForUri = self.state.uri;
			self.setState({
				translationStatus: {
					type: "success",
					text: getText("notifications.cacheClearedShort"),
					trackUri: clearedForUri,
				},
			});
			setTimeout(() => {
				self.setState((s) =>
					s.translationStatus?.trackUri === clearedForUri ? { translationStatus: null } : {}
				);
			}, 1500);
		}
	},

	_reattachTiming(self, target, source) {
		if (!Array.isArray(target)) return target;
		if (!Array.isArray(source) || source.length !== target.length) return target;
		const needsRepair = target.some((l, i) => {
			if (!l) return false;
			if (typeof l.startTime !== "number" || !isFinite(l.startTime)) return true;
			const src = source[i];
			return Boolean(
				src && (
					(!l.words && src.words) ||
					(!l.performer && src.performer) ||
					(!l.agent && src.agent) ||
					(!l.agentType && src.agentType) ||
					(!l.isBackground && src.isBackground) ||
					(!l.bgVocal && src.bgVocal)
				)
			);
		});
		if (!needsRepair) return target;
		return target.map((line, i) => {
			const src = source[i];
			if (!src) return line;
			const srcStart = typeof src.startTime === "number" ? src.startTime : Number(src.startTime);
			const srcEnd = typeof src.endTime === "number" ? src.endTime : Number(src.endTime);
			return {
				...line,
				startTime: (typeof line?.startTime === "number" && isFinite(line.startTime))
					? line.startTime
					: (isFinite(srcStart) ? srcStart : src.startTime),
				endTime: (typeof line?.endTime === "number" && isFinite(line.endTime))
					? line.endTime
					: (isFinite(srcEnd) ? srcEnd : src.endTime),
				...(line?.words ? {} : (src.words ? { words: src.words } : {})),
				...(line?.performer ? {} : (src.performer ? { performer: src.performer } : {})),
				...(line?.agent ? {} : (src.agent ? { agent: src.agent } : {})),
				...(line?.agentType ? {} : (src.agentType ? { agentType: src.agentType } : {})),
				...(line?.isBackground ? {} : (src.isBackground ? { isBackground: true } : {})),
				...(line?.bgVocal ? {} : (src.bgVocal ? { bgVocal: src.bgVocal } : {})),
			};
		});
	},

	_maybeClearPretranslateChip(self, uri) {
		if (!uri) return;
		const hasInflight = self._inflightGemini && [...self._inflightGemini.keys()].some((k) => k.startsWith(uri + ":"));
		const pend = self._pretranslatePending?.[uri] || 0;
		if (!hasInflight && pend === 0) {
			self.setState((prevState) => {
				if (prevState.preTranslateChip?.uri === uri) {
					return { preTranslateChip: null };
				}
				return null;
			});
		}
	},

	async tryPretranslateNext(self) {
		const queue = Spicetify.Queue;
		if (!queue) return;

		let nextTrack = null;
		if (queue.track?.queued?.[0]) {
			nextTrack = queue.track.queued[0];
		} else if (queue.track?.nextUp?.[0]) {
			nextTrack = queue.track.nextUp[0];
		} else if (queue.nextTracks && queue.nextTracks.length > 0) {
			nextTrack = queue.nextTracks[0].contextTrack;
		}

		if (!nextTrack) return;

		const nextInfo = self.infoFromTrack(nextTrack);
		if (!nextInfo) return;

		if (self.pretranslatedUri === nextInfo.uri) return;

		const duration = Spicetify.Player.getDuration();
		const progress = Spicetify.Player.getProgress();

		if (duration < 45000 || progress < 5000) return;

		console.log(`[Lyrics+] Pre-translate: starting for ${nextInfo.artist} - ${nextInfo.title}`);
		self.pretranslatedUri = nextInfo.uri;

		let lyricsData = null;
		const hasLyricsContent = (data) => {
			if (!data) return false;
			const hasSynced = Array.isArray(data.synced) && data.synced.length > 0;
			const hasUnsynced = Array.isArray(data.unsynced) && data.unsynced.length > 0;
			const hasGenius = data.genius && typeof data.genius === 'string' && data.genius.length > 0;
			return hasSynced || hasUnsynced || hasGenius;
		};

		try {
			let cached = (typeof CACHE !== "undefined" && CACHE[nextInfo.uri]) ? CACHE[nextInfo.uri] : null;
			if (!cached && typeof DBManager !== "undefined") {
				cached = await DBManager.get(nextInfo.uri);
			}
			if (!cached) {
				cached = await CacheManager.get(nextInfo.uri);
			}
			if (cached && hasLyricsContent(cached)) {
				lyricsData = cached;
				if (typeof CACHE !== "undefined" && !CACHE[nextInfo.uri]) {
					CACHE[nextInfo.uri] = cached;
				}
				console.log(`[Lyrics+] Pre-translate: cache HIT with valid lyrics`);
			} else if (cached) {
				console.log(`[Lyrics+] Pre-translate: cache HIT but stale (no lyrics content), treating as MISS`);
			}
		} catch (e) {
			console.warn(`[Lyrics+] Pre-translate: cache lookup failed:`, e);
		}

		if (!lyricsData) {
			console.log(`[Lyrics+] Pre-translate: fetching lyrics from network...`);
			try {
				lyricsData = await self.tryServices(nextInfo, -1, { skipStaleCheck: true });
				if (lyricsData?.provider) {
					if (typeof CACHE !== "undefined") {
						CACHE[nextInfo.uri] = lyricsData;
					}
					if (typeof DBManager !== "undefined" && hasLyricsContent(lyricsData)) {
						DBManager.set(nextInfo.uri, lyricsData).catch(() => {});
					}
					CacheManager.set(nextInfo.uri, lyricsData);
					console.log(`[Lyrics+] Pre-translate: lyrics fetched from ${lyricsData.provider}`);
				}
			} catch (e) {
				console.warn("[Lyrics+] Pre-translate: lyrics fetch failed:", e);
				return;
			}
		}

		if (!lyricsData) {
			console.log(`[Lyrics+] Pre-translate: no lyrics data available, aborting`);
			return;
		}

		// 1. Luồng tải trước video background (chạy song song)
		if (CONFIG.visual["video-background"]) {
			console.log(`[Lyrics+] Smart Pre-load: starting background video pre-fetch for: ${nextInfo.title}`);
			if (window.VideoManager && typeof window.VideoManager.fetchVideoForTrack === "function") {
				window.VideoManager.fetchVideoForTrack(nextInfo, null, true).catch((e) => {
					console.warn("[Lyrics+] Smart Pre-load: silent video pre-fetch failed:", e);
				});
			}
		}

		// 2. Luồng dịch thuật/phiên âm Gemini ở nền
		const lyricsToTranslate = lyricsData.synced || lyricsData.unsynced || lyricsData.genius;
		if (lyricsToTranslate && (Array.isArray(lyricsToTranslate) ? lyricsToTranslate.length > 0 : typeof lyricsToTranslate === 'string')) {
			const lyricsStateForTranslation = {
				...lyricsData,
				uri: nextInfo.uri,
				artist: nextInfo.artist,
				title: nextInfo.title,
				album: nextInfo.album,
				year: nextInfo.year,
				isExplicit: nextInfo.isExplicit,
			};

			const originalLanguage = this.provideLanguageCode(self, lyricsToTranslate);
			let friendlyLanguage = null;
			if (originalLanguage) {
				try {
					friendlyLanguage = new Intl.DisplayNames(["en"], { type: "language" }).of(originalLanguage.split("-")[0])?.toLowerCase();
				} catch (e) { /* ignore */ }
			}

			const modeKey = !friendlyLanguage ? "gemini" : friendlyLanguage;
			const displayMode1 = CONFIG.visual[`translation-mode:${modeKey}`];
			const displayMode2 = CONFIG.visual[`translation-mode-2:${modeKey}`];

			const activeGeminiModes = [displayMode1, displayMode2].filter((m) => m && m !== "none" && String(m).startsWith("gemini"));
			if (activeGeminiModes.length === 0) {
				return;
			}

			// Pre-check cache so we never show or hang the chip if everything is already cached
			const styleKey = CONFIG.visual["translate:translation-style"] || "smart_adaptive";
			const pronounKey = CONFIG.visual["translate:pronoun-mode"] || "default";
			const targetLang = CONFIG.visual["translate:target-language"] || "vi";

			const isModeCached = async (mode) => {
				const wantSmartPhonetic = mode === "gemini_romaji" || mode === "gemini_furigana";
				const key = wantSmartPhonetic
					? `${nextInfo.uri}:${mode}`
					: (targetLang === "vi"
						? `${nextInfo.uri}:${mode}:${styleKey}:${pronounKey}`
						: `${nextInfo.uri}:${targetLang}:${mode}:${styleKey}:${pronounKey}`);
				const c = await CacheManager.get(key);
				return Array.isArray(c) && c.length === (Array.isArray(lyricsToTranslate) ? lyricsToTranslate.length : 1);
			};

			const cachedChecks = await Promise.all(activeGeminiModes.map(isModeCached));
			if (cachedChecks.every(Boolean)) {
				console.log(`[Lyrics+] Smart Pre-load: all active modes already cached for ${nextInfo.title}`);
				return;
			}

			// Only show chip when background Gemini network work is actually starting
			self.setState({
				preTranslateChip: { uri: nextInfo.uri, title: nextInfo.title || "" },
			});

			if (self._pretranslateChipTimeout) clearTimeout(self._pretranslateChipTimeout);
			self._pretranslateChipTimeout = setTimeout(() => {
				this._maybeClearPretranslateChip(self, nextInfo.uri);
			}, 30000);

			const triggerTranslation = async (mode) => {
				console.log(`[Lyrics+] Smart Pre-load: triggering ${mode} translation (${Array.isArray(lyricsToTranslate) ? lyricsToTranslate.length : 1} lines)`);
				try {
					await this.getGeminiTranslation(self, lyricsStateForTranslation, lyricsToTranslate, mode, true);
				} catch (e) {
					console.warn(`[Lyrics+] Smart Pre-load: ${mode} translation failed:`, e);
				} finally {
					queueMicrotask(() => this._maybeClearPretranslateChip(self, nextInfo.uri));
				}
			};

			Promise.all(activeGeminiModes.map(triggerTranslation)).finally(() => {
				this._maybeClearPretranslateChip(self, nextInfo.uri);
			});
		}
	},

	processLyricsFromFile(self, event) {
		const file = event.target.files;
		if (!file.length) return;
		const reader = new FileReader();

		if (file[0].size > 1024 * 1024) {
			Spicetify.showNotification(getText("notifications.fileTooLarge"), true, 3000);
			return;
		}

		reader.onload = (e) => {
			try {
				const localLyrics = Utils.parseLocalLyrics(e.target.result);
				const parsedKeys = Object.keys(localLyrics)
					.filter((key) => localLyrics[key] && localLyrics[key].length > 0)
					.map((key) => key[0].toUpperCase() + key.slice(1));

				if (parsedKeys.length === 0) {
					Spicetify.showNotification(getText("notifications.failedLoadLyricsInvalidFormat"), true, 3000);
					return;
				}

				// Force re-processing by invalidating cache
				self.lastCleanedUri = null;
				self.lastProcessedUri = null;
				self.lastProcessedMode = null;

				const nextCurrentLyrics = localLyrics.synced || localLyrics.unsynced || localLyrics.karaoke || localLyrics.genius || null;
				const detectedLanguage = Array.isArray(nextCurrentLyrics) ? Utils.detectLanguage(nextCurrentLyrics) : null;
				const nextState = {
					provider: "local",
					copyright: "",
					synced: localLyrics.synced,
					unsynced: localLyrics.unsynced,
					karaoke: localLyrics.karaoke,
					genius: localLyrics.genius,
					currentLyrics: nextCurrentLyrics,
					language: detectedLanguage,
					isLoading: false,
					error: null,
				};

				if (self.currentTrackUri && typeof CACHE !== "undefined") {
					CACHE[self.currentTrackUri] = { ...CACHE[self.currentTrackUri], ...nextState };
				}

				self.setState(nextState, () => {
					this.resetTranslationCache(self, self.currentTrackUri);
					this.saveLocalLyrics(self, self.currentTrackUri, nextState);
					const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
					if (unified?.patchUserTrack && self.currentTrackUri) {
						unified.patchUserTrack(self.currentTrackUri, {
							lyrics: {
								synced: nextState.synced,
								unsynced: nextState.unsynced,
								karaoke: nextState.karaoke,
								genius: nextState.genius,
								provider: "local",
								language: detectedLanguage,
								updatedAt: Date.now(),
							},
						}).catch(() => {});
					}
				});
				Spicetify.showNotification("✓ " + getText("notifications.loadedLyricsFromFile", { types: parsedKeys.join(", ") }), false, 3000);
			} catch (e) {
				console.error(e);
				Spicetify.showNotification(getText("notifications.failedLoadLyricsInvalidFormat"), true, 3000);
			}
		};

		reader.onerror = (e) => {
			console.error(e);
			Spicetify.showNotification(getText("notifications.failedReadFileCorrupted"), true, 3000);
		};

		reader.readAsText(file[0]);
		event.target.value = "";
	}
};
