# Lyric Plus Translate

**Language / 言語 / 언어 / Ngôn ngữ / 语言:**
[English](README_EN.md) | [Tiếng Việt](README_VI.md) | [한국어](README_KO.md) | [日本語](README_JA.md) | [中文（简体）](README_ZH.md)

[![Ko-fi](https://img.shields.io/badge/Donate-Ko--fi-F16061?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjoutuna)



<img width="720" height="720" alt="Lyric Plus Translate Preview" src="../preview.gif" />

---

> Spicetify向けの**Lyrics Plus**カスタムビルドです。単語同期カラオケ、分割アートワークパネル、Kawarp WebGLおよびYouTube動画背景、発音・ふりがな/ローマ字/ピンイン表示、Google Gemini APIによる歌詞翻訳に対応しています。

> [!NOTE]
> **9つの言語への翻訳をサポート:** ベトナム語 (`vi`)、英語 (`en`)、日本語 (`ja`)、韓国語 (`ko`)、中国語 (`zh`)、ウクライナ語 (`uk`)、スペイン語 (`es`)、インドネシア語 (`id`)、タイ語 (`th`)。

---

## 主な機能

### 1. 単語同期カラオケ・分割アートワーク・Kawarp背景

- **単語単位カラオケ & AMLL-TTML-DB**: AMLL (`TTML`)、`lrc.red` (`Lyricsfile`, TTML, LRC)、Musixmatch richsync、LRCLIB、ローカルのEnhanced LRCから単語ごとのタイミングを取得し、カラオケ > 行同期 > 非同期の順で自動優先します。
- **アルファマスクスイープ・ふりがな・デュエット**: 日本語 `<ruby>` ふりがなと両立する60fps CSSアルファマスクワイプ、高速な連続語の滑らかな繋ぎ、`ttm:agent` デュエットの左右配置とコーラス行整列に対応します。
- **スプリングスクロール & 拍インジケーター**: 上下フェードマスク付きの1列レイアウト、手動スクロール後の自動追従復帰、3段階ブラー、一時停止やシークに同期する拍インジケーターを備えています。
- **分割アートワークパネル & 表示モード**: 2列レイアウト（デフォルト `常にオン`、`自動`、`オフ`、ツールバー切替ボタン）で曲・アーティスト・アルバムリンク、いいね、シークバー、音量バーと3つのコントロール表示モード（`自動非表示`、`常に表示`、`ミニマル`）に対応します。
- **Kawarp WebGL2背景**: アートワークから生成されるDual Kawaseブラー、FBMワープ、IGNディザリング背景を設定画面のスライダーや数値入力で調整できます（動画背景が有効な場合は自動で譲ります）。

### 2. Google Gemini APIを使った歌詞翻訳

Google Gemini API（またはOpenAI互換エンドポイント）に接続し、自然かつ正確に歌詞を翻訳します。

- **9つのターゲット言語** — ベトナム語、英語、日本語、韓国語、中国語、ウクライナ語、スペイン語、インドネシア語、タイ語への翻訳に対応。
- **組み込みGemini / Gemmaモデル** — ワンクリックプリセット（`gemini-4-hydrogen`、`gemini-3.8-flash`–`3.5-flash`、`gemma-4-26b-a4b-it`、`gemma-4-31b-it`）またはカスタムモデル名の入力。
- **デュアル表示モード** — ふりがな（日本語 `<ruby>`）、ローマ字（日本語）、ローマ字（韓国語）、ピンイン（中国語）＋選択したターゲット言語へのAI翻訳。
- **翻訳スタイル** — 6つのトーン（スマート自動、詩的、青春・アニメ、ストリート・ラップ、ヴィンテージ、直訳）で曲の雰囲気に合わせた翻訳。
- **代名詞モード** — ベトナム語向けの文脈に応じた代名詞マッピング（自動、Anh-Em、Tớ-Cậu、Tao-Mày…）でトラック全体の一貫した語り口を維持。
- **複数APIキーのローテーション** — 複数のAPIキー（[Google AI Studio](https://aistudio.google.com/)で無料取得可能）を登録し、自動ラウンドロビンとクォータ時の即時フェイルオーバーに対応。
- **リアルタイムAI推論表示** — モデルの思考プロセスをリアルタイムでストリーミング表示（思考レベル：`off`、`low`、`medium`、`high`）。
- **事前翻訳** — 再生前にバックグラウンドで次のトラックを翻訳。リードタイムを調整可能。
- **レスポンス形式** — プロンプトエンジニアリング（汎用）またはJSONスキーマを選択。

| Japanese → Romaji | Korean → Romaja | Chinese → Pinyin |
| ----------------- | --------------- | ---------------- |
|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/e9b7f1f5-0c3c-474d-8fe1-8e2e37552bfb" />|<img width="1919" height="1018" alt="image" src="https://github.com/user-attachments/assets/e8b56a5e-621e-420f-be68-ffc69e3236c1" />|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/a9e36436-9027-4fbe-a31d-2ffc27d97574" />|

### 3. 動画背景

歌詞ページ向けのYouTubeミュージックビデオアニメーション背景。動画広告の自動スキップ、フルウィンドウのシネマモードに対応（スケール、明るさ、ブラー調整可能）。

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/51520969-7a8f-44e5-bf70-3262e9d658c7" />

### 4. 歌詞スタジオエディタ・バックアップ・マルチソース対応

- **右クリックメニュー & スタジオエディタ**: 任意の行を右クリックして即座に編集やコピー（1行または全曲の原文・翻訳・2言語・ルビ除去LRC）ができ、スタジオエディタでは単語タイミングを保ったまま歌詞変更や `Kanji[kana]` 記法によるふりがな編集を行えます。
- **統合ストレージ & 個人バックアップ**: ユーザーの編集内容はキャッシュ削除やアップデート後も保持され、設定からJSONのエクスポート／インポート／リセットが可能です。
- **マルチソース歌詞 & 手動検索**: AMLL TTML、Spotify、Musixmatch、`lrc.red` (`Lyricsfile`)、LRCLIB、NetEase、Localに加え、Karaoke／Synced種別を表示する統合手動検索モーダルに対応しています。
- **UIカスタマイズ**: 再生中行の拡大（`100%–135%`）、透明テーマ対応、提供元表記の表示切替、UIボタン色カスタム、5言語UI（日本語、英語、ベトナム語、韓国語、中国語簡体字）に対応しています。

---

## インストール

> **要件:** [Spotify](https://download.scdn.co/SpotifySetup.exe)はWebからインストールしてください。Microsoft Store版は**使用不可**。

Spicetifyのインストール:

```powershell
iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
```

### クイックインストール（推奨）

**PowerShell**を開いて実行:

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/install.ps1 | iex
```

### アンインストール

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/uninstall.ps1 | iex
```

### 手動インストール

1. このリポジトリをダウンロードして展開
2. `lyrics-plus`フォルダをSpicetifyのCustomAppsディレクトリにコピー:
   - **Windows:** `%AppData%\spicetify\CustomApps`
   - **MacOS/Linux:** `~/.config/spicetify/CustomApps`

<img width="498" height="367" alt="image" src="https://github.com/user-attachments/assets/31a5b810-ee06-447d-91f4-1e463a601dee" />

3. ターミナルで実行:
   ```bash
   spicetify config custom_apps lyrics-plus
   spicetify apply
   ```

---

## 設定

1. Spotifyを開き、アバターをクリック → **Lyric Plus Translate config**
2. **Translation**タブに移動して設定:
   - **API Endpoint** — デフォルトのGoogle Geminiエンドポイント（カスタムプロキシURLもサポート）。
   - **Model Name** — プリセット（`gemini-4-hydrogen`、`gemini-3.8-flash`、`gemma-4-31b-it`など）から選択またはカスタムモデル名を入力。
   - **API Keys** — 1つ以上のAPIキーを追加（[Google AI Studio](https://aistudio.google.com/)で無料枠あり）。複数キー登録時は自動ラウンドロビンとクォータ時フェイルオーバーが有効。
   - **Reasoning Effort** — 思考バジェットの調整（`off`、`low`、`medium`、`high`）。
   - **Response Format** — *Prompt Engineering*（汎用）または*JSON Schema*。
   - **Pre-translation** — オン/オフと先行時間の調整。
3. 歌詞の上にマウスを置き、翻訳アイコン（⇄）をクリックして**ターゲット言語**、**表示モード**、**翻訳スタイル**、**代名詞**をカスタマイズ。

---

## 対応言語

### ローカルモード（Kuroshiro、Koroman、OpenCC、pinyin-pro）

| ソース言語        | 表示モード 1                    | 表示モード 2 |
| ----------------- | ------------------------------- | ------------ |
| 日本語 (日本語)   | ローマ字、ひらがな、カタカナ     | —            |
| 韓国語 (한국어)   | ローマ字                        | —            |
| 中国語 (中文)     | ピンイン、簡体字、繁体字         | —            |

### AIモード（LLM翻訳）

| ソース言語        | 表示モード 1 (発音)               | 表示モード 2 (翻訳)                              |
| ----------------- | --------------------------------- | ------------------------------------------------ |
| 日本語 (日本語)   | ふりがな、ローマ字 (AI / Local)   | 9言語 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)      |
| 韓国語 (한국어)   | ローマ字 (AI / Local)             | 9言語 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)      |
| 中国語 (中文)     | ピンイン (AI / Local)             | 9言語 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)      |
| その他            | —                                 | 9言語 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)      |



---

## クレジット

- オリジナル [lyrics-plus](https://github.com/spicetify/cli/tree/main/CustomApps/lyrics-plus) by Spicetify team
- 単語同期 TTML データベース: [AMLL-TTML-DB](https://github.com/amll-dev/amll-ttml-db)
- 翻訳: [Google Gemini API](https://aistudio.google.com/)
- ローマ字・漢字変換: [Kuroshiro](https://github.com/hexenq/kuroshiro)、[Koroman](https://github.com/gerosyab/koroman)、[OpenCC](https://github.com/BYVoid/OpenCC)、[pinyin-pro](https://github.com/zh-lx/pinyin-pro)

---

<p align="center">
  <a href="https://ko-fi.com/gunjoutuna" target="_blank">
    <img src="https://storage.ko-fi.com/cdn/brandasset/kofi_bg_tag_dark.png" alt="Buy Me a Coffee at ko-fi.com" height="50" style="height: 50px !important; border-radius: 8px;">
  </a>
</p>

---

## ライセンス

[LGPL-2.1](../../LICENSE)

---

*このプロジェクトは活発に開発中です。問題や機能リクエストはお気軽にご報告ください！*


