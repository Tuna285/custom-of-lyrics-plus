# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-13

### Added

- **Word-by-Word Karaoke Engine & AMLL TTML Provider**: Added `TTMLParser` and `ProviderAMLL` with ISRC and normalized title/artist lookup against `AMLL-TTML-DB` (backed by a 24-hour IndexedDB index cache and background preloading). Word-level karaoke now works across AMLL, `lrc.red` (`Lyricsfile`, TTML, LRC), Musixmatch richsync, LRCLIB, and local Enhanced LRC files, automatically preferring Karaoke over line-synced over unsynced lyrics. Rendering uses a 60fps CSS alpha-mask wipe (`--word-mask-start`/`--word-mask-end`, `mask-clip: no-clip`) that preserves Japanese `<ruby>` Furigana (`0.46em`, weight `600`) with tempo-adaptive vertical lift and rebound.
- **Split Artwork Panel & Control Modes**: Added a two-column split layout (`ArtworkPanel`) defaulting to `Always On` alongside `Auto` and `Off` options, a localized toolbar toggle button, responsive `@container (max-width: 980px)` scaling, and a centered artwork fallback when lyrics are unavailable. The panel displays clickable track, artist, and album links, heart button, seek bar, volume slider, and borderless controls in three modes: `Auto-hide` (default on hover), `Always Show`, and `Minimal` (glides to center and aligns `Artist • Album` with FLIP animation).
- **Kawarp WebGL2 Animated Background**: Added `KawarpBackground` with Dual Kawase blur, FBM warp, and IGN dithering generated from the current track artwork. Settings -> Background includes sliders and direct numeric inputs for blur, brightness, warp intensity, animation speed, saturation, scale, contrast, dithering, and reset, and Kawarp yields automatically whenever Video Background is active.
- **Duet & Backing Vocals Layout**: Parsed `ttm:agent`, `v1`/`v2`/`v1000` voice tags, `x-bg`, and inline parenthesized backing segments (skipping `<rp>/<rt>` Furigana parentheses) to align duet singers on opposite sides with speaker badges and indented backing vocals.
- **Word-Synced Manual Search & Studio Editor**: Updated `ManualSearchModal` to query AMLL, `lrc.red`, LRCLIB, and Musixmatch while tagging actual lyric types (`Karaoke` vs `Synced`). Updated `LyricsEditorModal` and `Utils.realignEditedLine` to preserve word timestamps across text edits and display clean `Kanji[kana]` notation for `<ruby>` Furigana lines.
- **Dynamic Active Line Scale & Footer Attribution Toggle**: Added a `100%–135%` active line scale setting and an option to show or hide the footer provider credit.

### Changed

- **Synced Lyrics & Spring Scroll Overhaul**: Decoupled 60fps playback polling (`useDiscreteSyncedState`) from React re-renders, switched to a single-column flow layout with edge fade masks and free-wheel auto-snap, and added analytic spring scrolling, Cascade Wave WAAPI motion, 3-tier GPU blur, and offscreen culling. Updated the 4-beat `IdlingIndicator` to pause smoothly and reset on seek, and kept line-by-line `Synced` mode at `scale(1)` without text-shadow pop.
- **Local Conversion Libraries Updated**: Replaced `aromanize@0.1.5` with `koroman@1.0.16` for phonological Korean Revised Romanization, updated `pinyin-pro` to `v3.29.5` (with lazy jsDelivr + `CacheStorage` loading for `@pinyin-pro/data@1.3.1/json/modern.json`), and updated `opencc-js` to `v1.4.2`.
- **Provider Fetching, Cache Hydration & Gemini Recovery**: Added per-provider timeouts and parallel wave auto-fetch, synchronous L1 RAM cache lookups (`CacheManager.getSync`) paired with parallel L2 IndexedDB preloading in `TranslationCoordinator`, and response-mode-aware JSON recovery (`extractGeminiJson`) in `GeminiClient`.
- **User-Config Installer Paths**: Updated `install.ps1` and `uninstall.ps1` to resolve Spicetify's active user config `CustomApps` directory via `spicetify -c` (`%APPDATA%\spicetify\CustomApps`), preventing `spicetify upgrade` from overwriting custom files while keeping legacy `%LOCALAPPDATA%` cleanup safe for vanilla `lyrics-plus`.
- **UI & Modal Refinements**: Added a toggle switch component, unified SVG status icons in Conversions and Video Settings modals, refined custom hover/borderless button styling, normalized Kawarp animation speed defaults (`0.5`), and updated dialog sizing for Spicetify `v2.46.x`.

### Fixed

- **Fast Word-by-Word Transitions & GPU Layer Stability**: Added an `8ms` `useTrackPosition` polling gate, folded standalone whitespace tokens (`foldWhitespaceTokens`) to eliminate stalls from Musixmatch space tokens, switched word sweep pacing to linear-into-ease-out (`300–520ms`) with a continuous cross-word gradient bridge (`<= 90ms`), kept finished `.is-sung` words on GPU mask layers, and fixed the `<ruby>` Furigana vertical layout jump.
- **Track Matching & Cross-Script Fallbacks**: Added Kana-to-Romaji query fallback and word-boundary artist validation across AMLL, LRCLIB, `lrc.red`, NetEase, and Musixmatch, and invalidated stale NetEase v2 cache entries.
- **Scrollbar Leak, Peek Sidebar & `v2.46.7` Compatibility**: Scoped `.os-scrollbar-vertical` hiding strictly to `.main-view-container:has(.lyrics-lyricsContainer-LyricsContainer)`, added `MutationObserver` and `ResizeObserver` handling for Spotify `1.2.76`+ peek Right Sidebar toggles, fixed transparent right/bottom overhang on `v2.46.7` `.GenericModal.spicetify-popup` modals, and replaced `typeof === "function"` checks with truthy checks for `React.memo` components (`ArtworkPanel`, `KawarpBackground`).

## [1.9.7] - 2026-11-13

### Changed

- **Idling Indicator Optimization**: Simplified gap/pause detection (`IdlingIndicator`) across synced and karaoke lyrics views, reducing extra React state churn and layout work during instrumental breaks.

### Fixed

- **Auto-Fetch Track Matching Accuracy**: Tightened fallback matching in `LRCLIB` (requiring verified title and artist/script similarity instead of duration-only matches), removed `NetEase`'s artist-only fallback and overly permissive `0.12` duration score threshold, skipped unintended instrumental variants when fetching vocal tracks, and validated `Musixmatch` matched duration (`<= 25s` delta) to prevent wrong-song lyrics from being selected automatically.
- **Control Button Bar Alignment**: Restored bottom-right alignment for `.lyrics-config-button-container`.

## [1.9.6] - 2026-11-13

### Added

- **Lyrics Context Menu & Studio Editor**: Right-click any lyric line to quick-edit inline, copy by scope (current line or full song in original, translated, bilingual, or LRC format with ruby tags stripped cleanly), or open the Studio Editor to adjust timestamps, lines, translations, and phonetics.
- **Unified Storage & Personal Backups**: Separated permanent user edits (custom lyrics, per-track delays, line overrides, and track pronouns) from clearable AI and lyrics caches so personal adjustments survive cache wipes and updates, with JSON export, import, and reset controls in Settings.
- **Spanish, Indonesian & Thai Translation Support**: Added target translation support for Spanish (`es`), Indonesian (`id`), and Thai (`th`) with culturally calibrated register and phrasing rules.
- **Gemini 4 Hydrogen Preset**: Added `gemini-4-hydrogen` to Settings model presets alongside per-generation Gemini reasoning effort alignment.
- **lrc.red & Lyricsfile Support**: Added `lrc.red` as a synced and unsynced lyrics source alongside `LRCLIB` `Lyricsfile` parsing, ISRC lookup, and multi-artist track matching.

### Changed

- **Multi-Language Prompt Calibration**: Blocked literal Kanji-to-Hán-Việt calques in modern Vietnamese styles, handled generic statements without forcing partner pronouns, and refined syntax/register rules across all supported target languages.
- **Permanent Cache Retention & Unified Reasoning Effort**: Removed the 1-year expiration on cached translations so entries persist until cleared, and applied the configured reasoning effort uniformly to both translation and phonetic models.
- **Modal & Theme Unification**: Refreshed the Manual Search, Video Settings, and Options dialogs with shared card styling, unified custom accent/button color variables across modals and popovers, and replaced legacy text glyphs with crisp SVG status icons.

### Fixed

- **Video Background Initial & Resume Sync**: Fixed initial playback sync when tracks start or resume from background windows and tightened time-drift resync thresholds.
- **NetEase Cross-Script Matching & Validation**: Added tolerance for Romanized/English Spotify metadata matching original CJK NetEase tracks, added title-only fallback queries when initial manual searches score poorly, and tightened NetEase response validation.
- **CJK Language Detection**: Fixed Japanese tracks being misidentified as Korean due to isolated Hangul characters and stopped stale cached language state from overriding freshly loaded lyrics.
- **Spotify 1.3.x Compatibility**: Updated playbar button hiding, tab bar resize observation, search bar navigation, and scroll viewport detection to work with newer Spotify desktop layouts.
- **Spotify Empty Pause Lines**: Filtered blank timed lines returned by Spotify so short pauses no longer leave empty rows in lyrics views or the editor.

## [1.9.5] - 2026-11-01

### Changed

- **Native CORS Proxy Routing**: Restored Spicetify's native CORS proxy as the default for Musixmatch and NetEase while keeping the Cloudflare Worker as a fallback, preventing truncated query parameters and reducing Worker quota usage.
- **Parallel Phonetic & Translation Requests**: Disabled thinking overhead on phonetic tasks (Furigana, Romaji, Pinyin) and removed request staggering when multiple API keys or a separate phonetic model are configured.

### Fixed

- **YouTube Background Ad-Bypass**: Fixed pre-roll ads slipping through or getting stuck on "Loading video..." by aborting active ad sessions in place before revealing the video background.
- **Video Background Playback & Sync**: Fixed video backgrounds disappearing on track switch, auto-advances to the next candidate when a video fails to embed, and syncs immediately when seeking or adjusting video offset.
- **Musixmatch Error Handling**: Fixed failed proxy responses being misidentified as valid payloads before token refresh or fallback routing could run.

## [1.9.4] - 2026-10-25

### Changed

- **Client-First Provider & YouTube Routing**: Prioritizes direct client requests for Musixmatch, NetEase, and YouTube InnerTube searches with automatic Cloudflare Worker proxy failover, avoiding datacenter IP blocks (403), eliminating CORS preflight overhead, and reducing proxy traffic.
- **Multi-Language Prompt & Reasoning Calibration**: Resolved prompt conflicts in literal and poetic modes, restored distinct thinking budgets across `low`, `medium`, and `high` reasoning efforts, and enforced consistent persona, speech register, grammatical gender, and Simplified Chinese character normalization across all 6 target languages.
- **NetEase Negative Caching & Endpoint Short-Circuiting**: Caches empty search and missing-lyric results in IndexedDB with a 3-day TTL and skips fallback endpoints once the primary NetEase API responds successfully, preventing redundant network requests on unavailable tracks.

### Fixed

- **Pre-translation Handover & Queue Promotion**: Seamlessly promotes in-flight background pre-translations and Furigana tasks to active UI priority on track change while sharing cached lyrics across memory and IndexedDB to eliminate duplicate provider fetches.
- **Musixmatch Manual Search & Token Auto-Refresh**: Routed Musixmatch manual searches and lyric selection through the unified fetcher with automatic token refresh on 401/402/403 responses.
- **Synced Lyrics Timestamp Normalization**: Coerced string timestamps into numeric values across providers so line duration estimates and instrumental interlude indicators render without `NaN` calculation errors.
- **Local Lyrics Upload & Retry State**: Immediately updates active lyrics, language detection, and translation caches when importing local lyric files, preserves selected style and pronoun settings during Gemini format-retry fallbacks, and fixes video background refresh calls.

## [1.9.3] - 2026-09-28

### Added

- **Universal Custom Font & Google Fonts Integration**: Configure custom lyrics fonts via Settings with dynamic Google Fonts fetching, smart font aliasing, and presets supporting Vietnamese diacritics (`Nunito`, `Quicksand`).
- **Musixmatch Performer Tagging**: Displays vocalists per lyric line for duets and group tracks by parsing performer metadata from Musixmatch.
- **English Song Conversion Button**: Restored the conversions menu button for English songs, allowing 1-click translation to Vietnamese or other target languages.

### Changed

- **Musixmatch Cloudflare Proxy Routing**: Routes Musixmatch requests through the dedicated Cloudflare Worker proxy with native fallback, bypassing ISP Captcha challenges (401) and rate limits.
- **Musixmatch Richsync & Token Optimization**: Directly extracts compact word-level richsync from macro payloads without extra HTTP calls and adds cooldown to prevent request flooding.
- **Contextual Conversion Notifications**: Shows specific notifications per conversion mode (Romaji, Furigana, Pinyin, etc.) on failure instead of generic error toasts.

### Fixed

- **Sub-line & PiP Font Inheritance**: Enforced custom font styling across all lyric sub-lines (translations, furigana) and Picture-in-Picture views via inline `@font-face` injection and FontFace synchronization.
- **Settings Combobox TDZ ReferenceError**: Fixed an initialization error when opening the settings modal with font presets.
- **Synced Lyrics Auto-Fetch Priority**: Ensured synchronized lyrics take priority during auto-fetch and prevented stale translation cache leaks.

## [1.9.2] - 2026-09-10

### Changed

- **Multi-Key Failover & Quota Protection**: Halts key rotation early during Google backend outages (HTTP 503) to prevent exhausting remaining daily quotas; temporarily quarantines rate-limited keys (HTTP 429) so subsequent songs automatically select healthy keys; limits failover attempts per song with paced intervals to avoid rate spikes.

### Fixed

- **Duplicate Requests on Failed Tracks**: Prevented player state updates and UI re-renders from continuously re-triggering translation attempts on failed tracks.
- **Background Pre-translation Retry Loop**: Fixed an issue where failed pre-translation attempts would repeatedly re-trigger background network requests.
- **Unhandled Promise Rejection**: Fixed an uncaught rejection error when deduplicating concurrent translation requests.

## [1.9.1] - 2026-09-09

### Added

- **Track Audio Context**: Uses real-time track metadata (BPM, key, release year, album) from Spotify Player to provide accurate musical context for AI translations.
- **Reload Options Menu**: Replaced the single reset cache button with a dropdown menu to refresh translation, phonetics, or both independently.
- **NetEase & Video IndexedDB Caching**: Cached NetEase search results, raw lyrics, and video background metadata in IndexedDB to minimize network requests and load replays instantly.

### Changed

- **Lyrical Style & Tone**: AI translations now adapt to the original artist's genre and energy (Rock, Indie, Pop) rather than defaulting to generic ballad phrasing.
- **Repetition & Timing**: Enforced consistent repetition for repeated lyric lines to match vocal delivery and real-time playback across all supported languages.
- **YouTube Background Ad-Bypass**: Improved ad-handling to skip non-skippable YouTube video ads without stuttering or desyncing background playback.
- **Pre-translation Throttling**: Added a delay guard to avoid redundant API requests when quickly skipping through songs.

### Fixed

- **Lyrics Metadata Filtering**: Stripped song credits, theme labels (OP/ED), and arranger tags from NetEase and LRC lyrics before rendering.
- **Pronoun Consistency**: Fixed character pronouns shifting between verses and choruses in Auto mode.
- **Settings Cache Wipe**: Purged IndexedDB base lyrics and in-memory cache alongside AI translations when clicking Clear Cache in Settings.

## [1.9.0] - 2026-09-05

### Added

- **6-Language AI Translation Expansion** — Added full translation support for 6 target languages: Vietnamese (`vi`), English (`en`), Japanese (`ja`), Korean (`ko`), Chinese (`zh`), and Ukrainian (`uk`). Each language features dedicated songwriting style presets (`smart_adaptive`, `poetic_standard`, `youth_story`, `street_bold`, `vintage_classic`, `literal_study`), grammar guidelines, and custom pronoun mapping.
- **Faithful Lyrical Translation Framework** — Established the Semantic & Imagery Fidelity Law across all prompt engines to preserve 100% of core imagery, metaphors, and narrative structure while adapting natural lyrical flow and vocal prosody without rigid syllable-counting or forced rhymes that distort meaning.
- **Unified Multi-Provider Manual Search** — Upgraded the manual search dialog into a unified multi-provider search interface (`NetEase`, `LRCLIB`, `Musixmatch`) with interactive filter chips, track duration scoring, and status badges (`Synced`, `Unsynced`).
- **Model Presets: Gemini 3.8 Flash & Gemini 3.7 Flash** — Added Google's latest models (`gemini-3.8-flash` and `gemini-3.7-flash`) as clean model presets in the settings selector.
- **Dynamic Reasoning Effort & Thinking Budget** — Added user-configurable AI reasoning effort (`off`, `low`, `medium`, `high`, `auto`) in Settings, with automated stripping of unclosed thought blocks (`<thought>`, `<think>`) to eliminate reasoning leakage.
- **Modernized Update Service** — Added automated update checks on startup, bilingual release notifications, and a manual check button in Settings → Advanced.
- **Dedicated Cloudflare Worker CORS Proxy** — Integrated a secure dedicated proxy as the default gateway for NetEase and lyrics APIs, resolving CORS restrictions and code -462 errors.

### Changed

- **YouTube Video Background Recommendation & Cinema Mode** — Refined candidate scoring to closely mirror YouTube's native recommendation algorithm (official channel verification, title normalization); added full-window cinema mode (`100vw x 100vh`) with disabled iframe pointer events to prevent hover overlays.
- **YouTube Ad-Bypass Engine** — Automatically bypasses YouTube video ads using start offset seeking and fast-forward stream reloads, keeping background playback in sync with audio.
- **Reactive Conversions Modal** — Redesigned conversions modal to dynamically react to target language switching without modal reloads, with dual-mode timing race protection preventing fast phonetic results from prematurely replacing main lines before full translation completes.

### Fixed

- **API Error Notification Visibility** — Fixed suppressed error notifications on API failures. Spotify now surfaces clear toast notifications for Rate Limit Exceeded (429), Service Unavailable / High Demand (503), Request Timeouts, and Authentication errors instead of only logging them to the DevTools console.
- **Romaji CJK Character Leakage Guard** — Added post-processing sanity check ensuring Japanese/Chinese characters never leak into Romanized output.
- **Abort Reason & Timeout Calibration** — Improved AbortSignal error forwarding and timeout notifications during network retries and API key failover.
- **Instrumental Candidate Penalty** — Enhanced NetEase track candidate selection to penalize instrumental tracks when searching for lyrical songs.

## [1.8.0] - 2026-07-22

### Added

- **Clean Lyrics Origin Filtering** — Automatically filters empty dummy provider lines (`durationToNext < 9000ms`) during initial LRC parsing while strictly protecting true singing lines and instrumental tracks.
- **Automatic Cache Invalidation** — Automatically purges stale IndexedDB cache entries when lyric line counts mismatch (`cached.length !== lyrics.length`), preventing line-shifts and missing Romaji lines.
- **Dynamic Line Transitions & Idling Rest Animation** — Combined tempo-adaptive line transition timing (`--line-transition-duration`) with smooth 3-dot rest animations (`• • •`), upward rise, and staggered drop timing for musical rests.
- **AI Furigana Transliteration** — Added Japanese Furigana support using HTML `<ruby>` tags powered by AI for inline kanji readings.
- **Full-Window Settings Layout** — Added setting option allowing the configuration panel to cover the entire window.
- **Visual Video Background Modal** — Added an intuitive modal interface with thumbnail previews for picking top 5 matching YouTube background videos and controlling blur/dim settings.
- **Multi-Key API Rotation & Quota Failover** — Supported round-robin rotation across multiple Gemini API keys with instant failover on HTTP 429 quota errors.

### Changed

- **NetEase Search & Lyrics Matching** — Refined search logic with visual status badges (`Synced`, `Unsynced`, `No Lyrics`) and lowered matching threshold for Japanese/Korean tracks.
- **YouTube Video Search & Captions** — Refined YouTube background video search logic and automatically disables native YouTube closed captions.
- **Phonetic Model Routing** — Routed mechanical phonetic transcriptions (Romaji, Furigana, Pinyin) to `gemini-3.5-flash-lite` while keeping primary translations on `gemini-3.6-flash`.

### Fixed

- **Prompt Engineering Tag Cleanup** — Enhanced closing tag regex to strip all variations of malformed model tags (`</17>`, `</19>`) in prompt engineering mode.
- **Toolbar SVG Icons & Action Buttons** — Restored 16x16 SVG toolbar icons, removed deprecated unavailable buttons, and fixed theme color inheritance for Adjustment setting buttons.

## [1.7.0] - 2026-06-05

### Added

- **Multi-Video Background Options** — Added the option to display and choose from the top 5 matching videos in the Video Background settings.
- **Prompt Type Safety** — Added comprehensive JSDoc type annotations across all prompt builder functions in `utils/Prompts.js`.

### Changed

- **Invidious Migration** — Migrated the background video search architecture from `ivLyrics` client-side proxy to direct `Invidious` API queries.
- **Improved UI Localization** — Achieved more complete and synchronized UI localization across languages (localizing all remaining notifications and NetEase modal strings, and wrapping setting titles to a single line).

### Fixed

- **NetEase Provider Refactoring** — Corrected and simplified the NetEase API search flow by removing deprecated music download functions and prioritizing clean lyrics matching.
- **Chorus Translation Repetition** — Fixed translation prompt rules to exempt verbatim repeated lines (choruses and hooks) from Hán-Việt word repetition limits, ensuring consistent translation.
- **Duplicate Search Queries** — Resolved redundant network calls by caching background search results and sharing them directly with the settings modal.

## [1.6.0] - 2026-05-01

### Added

- **NetEase Cloud Music Provider** — Integrated as a high-quality synced lyrics source. Supports automatic matching and manual search via popup modal. Supports internal NetEase translations (`tlyric`).
- **Video Background Blur** — New slider in Settings → Appearance to adjust background blur intensity for better lyric readability.

### Changed

- **Theme Consistency** — Removed all hardcoded hex colors (`#1ed760`, etc.). UI elements (buttons, highlights) now dynamically inherit from the active Spicetify theme variables (`--spice-button`, `--spice-text`, etc.).
- **LRC Parser Upgrade** — Enhanced robustness to handle NetEase's non-standard timestamp formats (e.g., `[mm:ss:xx]`) and unified timestamp removal to prevent display artifacts.

### Fixed

- **Metadata Decluttering** — Automatically detects and removes artist credit lines (Composer, Lyricist, etc.) from NetEase lyrics to provide a cleaner listening experience.
- **Manual Search Persistence** — Fixed an issue where manually selected lyrics wouldn't apply or survive re-renders. Manual selections are now persisted in the IDB cache.

## [1.5.0] - 2026-04-21

### Added

- **Multi-language UI** — Settings interface now supports 5 languages: English, Tiếng Việt, 한국어, 日本語, 中文（简体）. Language files: `i18n/LangKO.js`, `i18n/LangJA.js`, `i18n/LangZH.js` (previously only EN + VI existed). Switch via Settings → General → Language.
- **Appearance tab** — New dedicated tab in the settings modal for color customization. Allows per-channel overrides for Active lyric color, Inactive lyric color, and Accent/highlight color. Color picker shows a native swatch; "Reset" button restores the Spicetify theme default (CSS variable) instantly without a reload.
- **Provider descriptions** — All 6 lyric providers (local, musixmatch, netease, lrclib, spotify, genius) now display a translated description below their row in the Providers tab, fully localized in all 5 languages.
- **Multi-language README** — Added `assets/readme/` directory with `README_EN.md`, `README_KO.md`, `README_JA.md`, `README_ZH.md`, `README_VI.md`. Each file has a language navigation bar at the top. Root `README.md` and `README_VI.md` link to this directory.
- **`AGENTS.md`** — Architecture documentation for the project: global-scope concatenation model, `manifest.json` ↔ `install.ps1` sync invariant, deploy commands, commit conventions.

### Changed

- **Settings UI — description hierarchy**: Setting descriptions are now visually grouped with their control row inside a `.setting-group` wrapper. Descriptions render as a smaller, muted `<p>` below the row instead of as the row label. Hover effect applies to the whole group. Both `OptionList` and `ServiceOption` components updated.
- **CORS proxy section**: Restructured with a section header (`h2`), description text above the input, and a note below — consistent with the rest of the settings layout.
- **Modal title localized**: Settings modal title now uses `getText("modal.title")` so it renders in the active language (e.g. "Lyrics Plus 설정", "Lyrics Plus 設定", "Lyrics Plus 设置").
- **i18n switch statement**: `getCurrentLang()` in `I18n.js` expanded from a binary `vi/en` check to a full `switch` covering `vi`, `ko`, `ja`, `zh`, with `en` as the default fallback.

## [1.4.2] - 2026-04-20

### Fixed

- **Idling indicator (♪) popping up mid-line** on ballads and songs with short lyrics + held notes.
- **Reasoning Effort** on non-thinking models (Gemma 4 26B A4B, GPT-4o, Claude Haiku, etc.): no more spam warn toast, no more API rejection on Gemma 4 31B and Claude Haiku.

### Changed

- **Translation prompts**: Steer Vietnamese toward modern V-pop wording (avoid overused tics like "khẽ khàng"; cap repeated poetic words to once per song). Youth story style: clarify **heavy/obscure** Sino-Vietnamese only, not everyday words like "thanh xuân".

## [1.4.1] - 2026-04-19

### Added

- **Reasoning Effort selector** (`Off` / `Low` / `Medium` / `High`) replaces the old boolean "Disable AI Thinking" toggle. Maps to the correct per-provider field (Gemini `thinking_budget`, OpenAI `reasoning_effort`, OpenRouter `reasoning.max_tokens`, Qwen `enable_thinking`, Claude `effort`, Ollama `think`). Defaults to **Low** — the sweet spot for lyric translation. Existing users who had "Disable AI Thinking" on are migrated to `Off`.
- **Anti-redraft stream abort**: Deterministic client-side detector watches the SSE content channel for a second `<1>` tag (the signature of a full-song redraft during model audit passes). When detected, the stream is proactively aborted and truncated at the first complete draft, preventing wasted tokens and rate-limit hits on chatty models.
- **Targeted-revision thinking rules**: Added prompt rules #7/#8 to discourage full-lyric redrafts during reasoning — model is instructed to emit minimal per-line patches and cap itself at one revision pass over fewer than 5 lines.

### Changed

- **Default model** updated to `gemma-4-26b-a4b-it` (MoE, no thinking mode — ~6× faster than dense reasoning models at comparable lyric-translation quality, with 15 RPM / 1500 RPD on Google's free tier).

## [1.4.0] - 2026-04-19

### Added

- **Mini Lyrics in Picture-in-Picture**: Inject synchronized lyrics into Spotify's native PiP mini player. Toggle from PiP settings panel or with `Ctrl+Shift+M`.
- **Endpoint & Model Presets**: New dropdown picker for popular LLM providers (Google Gemini/Gemma, OpenRouter, OpenAI, DeepSeek, Anthropic Claude, local Ollama) with curated model lists; custom URL/model still accepted.
- **Live AI Reasoning Window**: Brain icon next to the translating indicator opens a draggable, auto-scrolling window that streams the model's thinking in real time, with separate tabs for translation and phonetic streams.
- **Response Format selection**: Choose between *Prompt Engineering* (universal) and *JSON Schema* (stricter parsing) — auto-falls back to Prompt Engineering when the model doesn't support it.
- **Pre-translation lead time**: Configure how many seconds before the current song ends to start translating the next track.
- **Disable AI Thinking** config option for models that support it.

### Changed

- **Settings UI rewrite**: Removed Direct API / ProxyPal modes. Translation tab now exposes a flat layout with Endpoint, Model, API Key 1/2, Response Format, and Pre-translation lead time.
- **Translation completion time**: Now reports true wall-clock duration instead of summing parallel task durations. Output is human-readable (`3.5s`, `1m 24s`) instead of raw milliseconds.
- **Smart idle indicator (♪)**: Per-song adaptive timing based on tempo estimation, with a grace period to prevent premature appearance on lines that end abruptly.
- **Reasoning window UI**: Redesigned for a less "AI generated" look, fixed initial position and size, draggable, auto-scrolls to the newest line.
- **Reasoning window persistence**: Position and size are now saved across closes, song changes, and Spotify restarts. Window also stays open when switching tracks — new song's translation/phonetic stream replaces the previous content in place.
- **Streaming throttling**: `onProgress` callbacks throttled so the reasoning window doesn't slow down responses on long songs.
- **Removed** unused `.gitignore` file.

### Fixed

- **Pre-translate indicator** floating layout — now stacks correctly with translating indicator and matches its size, fixed unsynced issue with songs.
- **Local LRC sync stuck after enabling display mode** — phonetic conversion (Romaji/Pinyin/Romaja) and legacy cached translations no longer drop per-line `startTime`, restoring active-line highlighting and click-to-seek.
- **README** image placeholders restored (`preview.gif`, conversion previews, manual download).

### Documentation

- `README.md` and `README_VI.md` rewritten Key Features and Configuration sections to cover the new features and the flattened settings UI.

## [1.3.0] - 2026-01-23

### Added

- **Client-side Video Migration**: Video Background search to run directly on the client using `ivLyrics`.
- **Modern UI**: Simplified modal designs by removing redundant background layers, creating a clean "1-layer" aesthetic.

### Fixed / Improved

- **Gemini/Gemma**: Improved translation format for Gemma model to fix missing line, improve translation quality for Gemini/Gemma model.

## [1.2.7] - 2026-01-08

### Added

- **Vietnamese Language Support**: Full interface translation is now available! (Đã hỗ trợ hoàn toàn Tiếng Việt 🇻🇳).

### Fixed / Improved

- **Cache Logic**: Resetting translation cache now only affects active Display Modes.
- **Cache Persistence**: Cached translations are now preserved when changing Style or Pronoun settings.
- **General**: Added and improved various minor functions for better stability.

## [1.2.6] - 2026-01-05

### Fixed

- **Cached Translation Display Bug**: Fixed critical race condition where cached Gemini translations would briefly appear then disappear when switching tracks
  - Root cause: `fetchLyrics()` was overwriting `currentLyrics` with original lyrics after `lyricsSource()` had already loaded cached translations
  - Applied fix to both code paths (new song and same song scenarios)
  - Prevented `_dmResults` from being reset on repeated `lyricsSource()` calls
  - Added early return when cached translations exist to skip unnecessary API calls
- **Rate Limit Notification Spam**: Silenced 429 error notifications (logged to console only) and added global throttling to prevent duplicate error messages

---

## [1.2.5] - 2026-01-05

### Added

- **Skip Update**: Added "Skip This Version" button to update notification to mute future alerts for specific versions
- **Update Check**: Changed update check to run on every startup (removed 24h delay)

### Fixed

- **Lyric Alignment**: Fixed translation misalignment caused by empty line filtering (preserved 1:1 line mapping)
- **Scrollbar**: Refined scrollbar hiding logic without breaking scroll behavior
- **Prompts**: Explicitly preserved Japanese quotation marks style in translation rules

---

## [1.2.4] - 2026-01-05

### Added

- **Vietnamese README**: Added `README_VI.md` with full Vietnamese documentation
- **Installer Improvements**: Admin check, auto-close Spotify, retry logic for locked files

### Improved

- **Gemma Translation Accuracy**:
  - Changed prompt format from JSON array to numbered list (prevents line shifting)
  - Reduced temperature from 1.0 to 0.5 for more deterministic output
  - Added concrete input/output examples in prompt
  - Added mixed-language rule (keep English, translate CJK)
- **Number Romanization**: Numbers now convert to words (2000 → "ni-sen" JP, "i-cheon" KR)
- **Error Handling**:
  - Distinguish between Official API and ProxyPal errors
  - Network error detection with helpful messages
  - Show user notifications for all error types
  - Added handling for 400, 502, 503, 504 status codes
- **Settings Persistence**: `gemini:api-mode` now survives `spicetify apply` using persistent storage

### Fixed

- Fixed settings reset to "proxy" after `spicetify apply`
- Fixed ProxyPal: removed invalid models from dropdown
- Improved numbered list parser for Gemma responses

---

## [1.2.3] - 2026-01-03

### Added

- **One-Click Update**: Beautiful update modal with copy-to-clipboard install command
- One-liner installation via PowerShell: `iwr -useb .../install.ps1 | iex`
- Uninstall script for easy removal
- Settings button in lyrics header for quick access
- Synchronous cache preload for instant translation display
- `GeminiClient.cancelAllQueues()` - Cancel all pending API requests
- `CacheManager.stats` - Get cache statistics
- Queue status monitoring via `queue.status`

### Performance

- Request deduplication: Prevents duplicate API calls for same content
- Adaptive queue delay: 100ms normal, 500ms when rate limited (was fixed 200ms)
- True exponential backoff: 1s → 2s → 4s retry delays
- Queue cancellation: Cancel pending requests when track changes
- Cache TTL increased from 1 hour to 7 days (translations don't change)
- Cache size increased from 200 to 500 songs
- Persistent cache: Translations survive browser restart via localStorage

### Fixed

- **Translations not displaying**: Fixed issue where cached translations wouldn't show until display mode was toggled to "none" and back
- **Duplicate idling indicators (♪)**: Added `isNoteLineObject()` helper to check all text fields (`text`, `originalText`, `text2`) instead of just `text`, fixing detection after translation processing
- Robust note detection with `isReallyNote` helper for Unicode handling
- Look-back merge strategy to prevent consecutive note artifacts
- Refactored `updateCombinedLyrics` to read directly from `_dmResults` instead of stale closure variables

### Improved

- Update notification now shows command directly in modal
- Removed excessive debug logs for cleaner console output

---

## [1.2.2] - 2025-12-31

### Fixed

- Fixed lyrics invisible when "Transparent Background" is OFF
- Fixed Proxy Mode not working when Official API Key is missing
- Fixed Proxy Mode ignoring Smart Phonetic (Romaji/Pinyin) settings
- Changed default Proxy Model to `gemini-3-flash-preview` for better performance

## [1.2.1] - 2025-12-31

### Changed

- Renamed project to **Lyric Plus Translate**
- Updated README with local assets and better documentation
- Added CHANGELOG.md

---

## [1.2.0] - 2025-12-31

### Added

- Modularized architecture: separated code into GeminiClient, Prompts, Translator modules
- Pre-translation feature for next song in queue
- Smart deduplication for similar translations
- Idling indicator animation (♪) for long pauses

### Changed

- Renamed project to **Lyric Plus Translate**
- Improved translation race condition handling
- Enhanced error handling with null provider guards

### Fixed

- CACHE reassignment issues
- Race conditions in translation flow
- Null pointer exceptions on Spicetify Player access

---

## [1.1.0] - 2025-12-29

### Changed

- Major refactoring of Gemini API methods and rules
- Improved translation logic

---

## [1.0.0] - 2025-12-19

### Added

- Initial versioned release
- Improved Auto mode with Pronoun selection
- Increased temperature to 0.3 and max timeout to 60000ms

---

## Pre-release Updates

### 2025-11-23

- Updated README documentation

### 2025-10-02

- Optimized performance and fixed bugs
- Added Auto-scroll feature for unsynced lyrics

### 2025-09-16

- Fixed various UI issues
- Reorganized project structure

### 2025-09-15

- Added artwork background setting
- Added background brightness control
- Improved Gemini prompt

### 2025-09-10

- Added "Reset translation cache" button
- Made Cache lyrics work with Gemini mode

### 2025-09-05

- Big update with display error fixes

### 2025-08-29 ~ 2025-08-30

- Improved Vietnamese translation prompt
- Improved AI prompt quality
- Fixed Furigana/Kuromoji at Replace Original Display

### 2025-08-28

- Improved Romaji translation and error handling
- Updated OptionsMenu

### 2025-08-26

- Initial commit
- Basic lyrics display with Gemini translation support

