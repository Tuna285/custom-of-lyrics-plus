# Lyric Plus Translate

**Language / 言語 / 언어 / Ngôn ngữ / 语言:**
[English](README.md) | [Tiếng Việt](README_VI.md) | [한국어](assets/readme/README_KO.md) | [日本語](assets/readme/README_JA.md) | [中文（简体）](assets/readme/README_ZH.md)

[![Ko-fi](https://img.shields.io/badge/Donate-Ko--fi-F16061?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjoutuna)

<img width="720" height="720" alt="Lyric Plus Translate Preview" src="assets/preview.gif" />

---

> A personalized **Lyrics Plus** build for Spicetify featuring word-by-word karaoke, a split artwork column, WebGL shader and YouTube video backgrounds, phonetics (Furigana, Romaji, Romaja, Pinyin), and Google Gemini lyric translation.

> [!NOTE]
> **Supporting 9 target languages:** Tiếng Việt (`vi`), English (`en`), 日本語 (`ja`), 한국어 (`ko`), 中文 (`zh`), Українська (`uk`), Español (`es`), Bahasa Indonesia (`id`), and ภาษาไทย (`th`).

---

## Key Features

### 1. Word-by-Word Karaoke, Split Artwork & Kawarp Background

- **Word-by-Word Karaoke & AMLL-TTML-DB**: Parses syllable-timed lyrics across AMLL (`TTML`), `lrc.red` (`Lyricsfile`, TTML, LRC), Musixmatch richsync, LRCLIB, and local Enhanced LRC files, automatically picking Karaoke > line-synced > unsynced tracks.
- **Alpha-Mask Sweep, Furigana & Duets**: Runs a 60fps CSS alpha-mask wipe compatible with Japanese `<ruby>` Furigana, smooths consecutive rapid words, and aligns `ttm:agent` duets and parenthesized backing vocals with speaker badges.
- **Spring Scroll & Beat Indicator**: Single-column flow layout with edge fade masks, free wheel scrolling with auto-snap, analytic spring motion, 3-tier blur, and a pause-aware beat indicator.
- **Split Artwork Panel & Control Modes**: Two-column view (`Always On` default, `Auto`, `Off`, plus a toolbar toggle) with clickable track, artist, and album links, heart toggle, seek bar, volume slider, and three control display modes (`Auto-hide`, `Always Show`, `Minimal`).
- **Kawarp WebGL2 Background**: Dual Kawase blur, FBM warp, and IGN dithering generated from track artwork with adjustable sliders and numeric inputs in Settings -> Background (yields automatically when Video Background is active).

### 2. Lyric Translation with Google Gemini API

Connects to Google Gemini API (or any OpenAI-compatible endpoint) to translate lyrics naturally.

- **9 Target Languages**: Translate into Vietnamese, English, Japanese, Korean, Chinese, Ukrainian, Spanish, Indonesian, or Thai with prompt rules tuned to each language.
- **Built-in Gemini & Gemma Models**: One-click presets (`gemini-4-hydrogen`, `gemini-3.8-flash`–`3.5-flash`, `gemma-4-26b-a4b-it`, `gemma-4-31b-it`) or any custom model name.
- **Dual Display Modes**: Furigana (Japanese `<ruby>`), Romaji (Japanese), Romaja (Korean), Pinyin (Chinese), and AI Translation.
- **Translation Style & Pronouns**: 6 tones (Smart Adaptive, Poetic, Youth-Anime, Street-Rap, Vintage, Literal) plus contextual Vietnamese pronoun mapping (Auto, Anh-Em, Tớ-Cậu, Tao-Mày, etc.).
- **Multi-Key Rotation, Live Reasoning & Pre-translation**: Add multiple API keys from [Google AI Studio](https://aistudio.google.com/) for round-robin rotation and failover, stream model thinking (`off`, `low`, `medium`, `high`), pre-translate the next track in the background, and choose Prompt Engineering or JSON Schema mode.


| Japanese → Romaji | Korean → Romaja | Chinese → Pinyin |
| ----------------- | --------------- | ---------------- |
|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/e9b7f1f5-0c3c-474d-8fe1-8e2e37552bfb" />|<img width="1919" height="1018" alt="image" src="https://github.com/user-attachments/assets/e8b56a5e-621e-420f-be68-ffc69e3236c1" />|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/a9e36436-9027-4fbe-a31d-2ffc27d97574" />|

### 3. Video Background

Animated YouTube music-video backdrops for the lyrics page. Automatically skips ads, supports full-window Cinema Mode, and includes adjustable scale, dim, and blur controls that blend with transparent mode and Spicetify themes.

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/51520969-7a8f-44e5-bf70-3262e9d658c7" />
<img width="1919" height="1080" alt="image" src="https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/assets/Shintakarajima-Sakanaction.png" />

### 4. Lyrics Studio Editor, Backup & Multi-Source Sync

- **Right-Click Context Menu & Studio Editor**: Right-click any line to edit inline, copy by scope (current line or full song in original, translated, bilingual, or stripped LRC format), or open the Studio Editor, which preserves word-level timestamps on edits and uses `Kanji[kana]` notation for Furigana.
- **Unified Storage & Personal Backups**: Permanent user edits survive cache clears and updates, with JSON Export, Import, and Reset controls in Settings.
- **Multi-Source Lyrics & Manual Search**: Supports AMLL TTML, Spotify, Musixmatch, `lrc.red` (`Lyricsfile`), LRCLIB, NetEase, and Local cache/files, plus a unified Manual Search modal across providers showing Karaoke vs Synced tags.
- **UI Customization**: Dynamic active line scaling (`100%–135%`), theme blending, toggleable provider attribution, custom UI accent/button colors, and 5 UI languages (English, Tiếng Việt, 日本語, 한국어, 中文（简体）).

---

## Installation

> **Requirement:** [Spotify](https://download.scdn.co/SpotifySetup.exe) installed from web, NOT from Microsoft Store.

Install Spicetify:

```powershell
iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
```

### Quick Install (Recommended)

Open **PowerShell** and run:

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/install.ps1 | iex
```

### Uninstall

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/uninstall.ps1 | iex
```

### Manual Installation

1. Download and extract this repository
2. Copy the `lyrics-plus` folder to Spicetify's CustomApps directory:
   - **Windows:** `%AppData%\spicetify\CustomApps`
   - **MacOS/Linux:** `~/.config/spicetify/CustomApps`

<img width="498" height="367" alt="image" src="https://github.com/user-attachments/assets/31a5b810-ee06-447d-91f4-1e463a601dee" />

3. Run in terminal:
   ```bash
   spicetify config custom_apps lyrics-plus
   spicetify apply
   ```

---

## Configuration

1. Open Spotify, click on your avatar → **Lyric Plus Translate config**
2. Go to the **Translation** tab and configure:
   - **API Endpoint** — default Google Gemini endpoint (custom proxy URL supported).
   - **Model Name** — pick from presets (`gemini-4-hydrogen`, `gemini-3.8-flash`, `gemma-4-31b-it`, etc.) or type a custom model name.
   - **API Keys** — add one or more API keys (free tier available at [Google AI Studio](https://aistudio.google.com/)). Multiple keys automatically rotate round-robin with quota failover.

   - **Reasoning Effort** — adjust thinking budget (`off`, `low`, `medium`, `high`).
   - **Response Format** — *Prompt Engineering* (universal) or *JSON Schema*.
   - **Pre-translation** — toggle on/off and configure lead time.
3. Hover over lyrics and click the translation icon (⇄) to customize **Target Language**, **Display Modes**, **Translation Style**, and **Pronouns**.

---

## Supported Languages

### Local Mode (Kuroshiro, Koroman, OpenCC, pinyin-pro)

| Source Language   | Display Mode 1                  | Display Mode 2 |
| ----------------- | ------------------------------- | -------------- |
| Japanese (日本語)  | Romaji, Hiragana, Katakana      | —              |
| Korean (한국어)    | Romaja                          | —              |
| Chinese (中文)    | Pinyin, Simplified, Traditional | —              |

### AI Mode (LLM Translation)

| Source Language   | Display Mode 1 (Phonetics)      | Display Mode 2 (Translation)                   |
| ----------------- | ------------------------------- | ---------------------------------------------- |
| Japanese (日本語)  | Furigana, Romaji (AI / Local)   | 9 languages (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Korean (한국어)    | Romaja (AI / Local)             | 9 languages (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Chinese (中文)    | Pinyin (AI / Local)             | 9 languages (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Other             | —                               | 9 languages (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |



---

## Credits

- Original [lyrics-plus](https://github.com/spicetify/cli/tree/main/CustomApps/lyrics-plus) by Spicetify team
- Word-Synced TTML Database: [AMLL-TTML-DB](https://github.com/amll-dev/amll-ttml-db)
- Translation: [Google Gemini API](https://aistudio.google.com/)
- Romanization & Conversion: [Kuroshiro](https://github.com/hexenq/kuroshiro), [Koroman](https://github.com/gerosyab/koroman), [OpenCC](https://github.com/BYVoid/OpenCC), [pinyin-pro](https://github.com/zh-lx/pinyin-pro)

---

<p align="center">
  <a href="https://ko-fi.com/gunjoutuna" target="_blank">
    <img src="https://storage.ko-fi.com/cdn/brandasset/kofi_bg_tag_dark.png" alt="Buy Me a Coffee at ko-fi.com" height="50" style="height: 50px !important; border-radius: 8px;">
  </a>
</p>

---

## License

[LGPL-2.1](LICENSE)

---

*This project is under active development. Please report any issues!*
