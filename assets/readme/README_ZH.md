# Lyric Plus Translate

**Language / 言語 / 언어 / Ngôn ngữ / 语言:**
[English](README_EN.md) | [Tiếng Việt](README_VI.md) | [한국어](README_KO.md) | [日本語](README_JA.md) | [中文（简体）](README_ZH.md)

[![Ko-fi](https://img.shields.io/badge/Donate-Ko--fi-F16061?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjoutuna)



<img width="720" height="720" alt="Lyric Plus Translate Preview" src="../preview.gif" />

---

> 专为 Spicetify 打造的 **Lyrics Plus** 定制版本，集成逐字卡拉 OK、双栏封面面板、Kawarp WebGL 与 YouTube 视频背景、多语言注音（振假名、罗马字、拼音）以及 Google Gemini 歌词翻译。

> [!NOTE]
> **现已支持 9 种目标语言翻译:** 越南语 (`vi`)、英语 (`en`)、日语 (`ja`)、韩语 (`ko`)、中文 (`zh`)、乌克兰语 (`uk`)、西班牙语 (`es`)、印尼语 (`id`) 和泰语 (`th`)。

---

## 主要功能

### 1. 逐字卡拉 OK、双栏封面与 Kawarp 动态背景

- **逐字卡拉 OK 与 AMLL-TTML-DB**: 支持来自 AMLL (`TTML`)、`lrc.red` (`Lyricsfile`、TTML、LRC)、Musixmatch richsync、LRCLIB 和本地 Enhanced LRC 的逐字时间轴，并按卡拉 OK > 逐行 > 无时间轴自动优先选用。
- **透明度遮罩扫掠、振假名与合唱分段**: 60fps CSS Alpha 遮罩兼容日语 `<ruby>` 振假名，优化快速连词过渡，并识别 `ttm:agent` 与括号和声实现左右对唱排版。
- **弹簧滚动与间奏节拍器**: 单列歌词流配合上下边缘渐隐、自由滚轮后自动回位、3 级景深模糊以及跟随暂停与跳转同步的 4 拍间奏提示。
- **双栏封面面板与控件模式**: 默认 `始终开启`（可选 `自动`、`关闭` 及右下角快捷切换按钮），提供歌曲/歌手/专辑跳转链接、红心按钮、进度条、音量条和 3 种控件模式（`自动隐藏`、`始终显示`、`极简模式`）。
- **Kawarp WebGL2 动态背景**: 基于封面实时渲染 Dual Kawase 模糊、FBM 扭曲与 IGN 抖动背景，可在设置中拖动滑块或直接输入数值（开启视频背景时自动让位）。

### 2. 使用 Google Gemini API 翻译歌词

连接 Google Gemini API（或任意 OpenAI 兼容端点），自然准确地翻译歌词。

- **9 种目标语言** —— 支持翻译成越南语、英语、日语、韩语、中文、乌克兰语、西班牙语、印尼语和泰语。
- **内置 Gemini 与 Gemma 模型预设** —— 一键选择模型预设（`gemini-4-hydrogen`、`gemini-3.8-flash`–`3.5-flash`、`gemma-4-26b-a4b-it`、`gemma-4-31b-it`）或输入自定义模型名称。
- **双显示模式** —— 振假名（日语 `<ruby>`）、罗马字（日语）、罗马字（韩语）、拼音（中文）+ 目标语言 AI 翻译。
- **翻译风格** —— 6 种风格（智能自适应、诗意、青春动漫、街头说唱、复古经典、直译）以匹配歌曲氛围。
- **代词模式** —— 针对越南语的语境代词映射（自动、Anh-Em、Tớ-Cậu、Tao-Mày…），在整个曲目中保持一致的人称叙事。
- **多 API 密钥轮询** —— 支持添加多个 API 密钥（可从 [Google AI Studio](https://aistudio.google.com/) 免费获取），具备自动轮询负载均衡和配额用尽时即时故障转移功能。
- **实时 AI 推理过程** —— 实时流式显示模型的思考过程，并可调节推理强度（`off`、`low`、`medium`、`high`）。
- **预翻译** —— 在播放前在后台翻译下一首曲目，可调整提前时间。
- **响应格式** —— 选择提示词工程（通用）或 JSON Schema。

| Japanese → Romaji | Korean → Romaja | Chinese → Pinyin |
| ----------------- | --------------- | ---------------- |
|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/e9b7f1f5-0c3c-474d-8fe1-8e2e37552bfb" />|<img width="1919" height="1018" alt="image" src="https://github.com/user-attachments/assets/e8b56a5e-621e-420f-be68-ffc69e3236c1" />|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/a9e36436-9027-4fbe-a31d-2ffc27d97574" />|

### 3. 视频背景

为歌词页面提供 YouTube MV 动态背景。自动跳过视频广告，并支持全窗口影院模式（可自由调节缩放、暗度和模糊度）。

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/51520969-7a8f-44e5-bf70-3262e9d658c7" />

### 4. 歌词工作室编辑器、个人备份与多源同步

- **右键菜单与工作室编辑器**: 右键任意歌词行即可原地修改或按范围复制（单句或整首的原文、译文、双语或去除注音标签的 LRC）；编辑器在修改文本时可自动保留逐字时间轴，并支持 `Kanji[kana]` 振假名语法。
- **统一存储与个人备份**: 个人修改与延时设置独立保存，清理缓存或更新后依然保留，并在设置中提供 JSON 导出／导入／重置功能。
- **多歌词源与手动搜索**: 支持 AMLL TTML、Spotify、Musixmatch、`lrc.red` (`Lyricsfile`)、LRCLIB、NetEase 和本地来源，并在手动搜索弹窗中区分卡拉 OK 与逐行歌词。
- **界面自定义**: 支持当前行缩放（`100%–135%`）、透明主题融合、来源署名开关、自定义按钮配色以及 5 种界面语言（简体中文、英语、越南语、日语、韩语）。

---

## 安装

> **要求：** [Spotify](https://download.scdn.co/SpotifySetup.exe) 需从官网安装，**不能**使用 Microsoft Store 版本。

安装 Spicetify：

```powershell
iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
```

### 快速安装（推荐）

打开 **PowerShell** 并运行：

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/install.ps1 | iex
```

### 卸载

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/uninstall.ps1 | iex
```

### 手动安装

1. 下载并解压此仓库
2. 将 `lyrics-plus` 文件夹复制到 Spicetify 的 CustomApps 目录：
   - **Windows：** `%AppData%\spicetify\CustomApps`
   - **MacOS/Linux：** `~/.config/spicetify/CustomApps`
<img width="498" height="367" alt="image" src="https://github.com/user-attachments/assets/31a5b810-ee06-447d-91f4-1e463a601dee" />

3. 在终端中运行：
   ```bash
   spicetify config custom_apps lyrics-plus
   spicetify apply
   ```

---

## 配置

1. 打开 Spotify，点击头像 → **Lyric Plus Translate config**
2. 进入 **Translation** 标签并配置：
   - **API Endpoint** —— 默认 Google Gemini 端点（支持自定义代理 URL）。
   - **Model Name** —— 从预设（`gemini-4-hydrogen`、`gemini-3.8-flash`、`gemma-4-31b-it` 等）中选择或输入自定义模型名称。
   - **API Keys** —— 添加一个或多个 API 密钥（可从 [Google AI Studio](https://aistudio.google.com/) 免费获取）。支持多密钥轮询及配额不足时自动切换。
   - **Reasoning Effort** —— 调节思考预算（`off`、`low`、`medium`、`high`）。
   - **Response Format** —— *Prompt Engineering*（通用）或 *JSON Schema*。
   - **Pre-translation** —— 开启/关闭并设置提前时间。
3. 将鼠标悬停在歌词上，点击翻译图标（⇄）自定义**目标语言**、**显示模式**、**翻译风格**和**代词**。

---

## 支持的语言

### 本地模式（Kuroshiro、Koroman、OpenCC、pinyin-pro）

| 源语言             | 显示模式 1                  | 显示模式 2 |
| ------------------ | --------------------------- | ---------- |
| 日语 (日本語)       | 罗马字、平假名、片假名       | —          |
| 韩语 (한국어)       | 罗马字                      | —          |
| 中文 (中文)         | 拼音、简体字、繁体字         | —          |

### AI 模式（LLM 翻译）

| 源语言             | 显示模式 1 (发音注音)             | 显示模式 2 (翻译)                                |
| ------------------ | -------------------------------- | ------------------------------------------------ |
| 日语 (日本語)       | 振假名、罗马字 (AI / Local)       | 9 种语言 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 韩语 (한국어)       | 罗马字 (AI / Local)              | 9 种语言 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 中文 (中文)         | 拼音 (AI / Local)                | 9 种语言 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 其他所有语言       | —                                | 9 种语言 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |



---

## 致谢

- 原版 [lyrics-plus](https://github.com/spicetify/cli/tree/main/CustomApps/lyrics-plus) by Spicetify team
- 逐字 TTML 歌词库：[AMLL-TTML-DB](https://github.com/amll-dev/amll-ttml-db)
- 翻译支持：[Google Gemini API](https://aistudio.google.com/)
- 注音与繁简转换：[Kuroshiro](https://github.com/hexenq/kuroshiro)、[Koroman](https://github.com/gerosyab/koroman)、[OpenCC](https://github.com/BYVoid/OpenCC)、[pinyin-pro](https://github.com/zh-lx/pinyin-pro)

---

<p align="center">
  <a href="https://ko-fi.com/gunjoutuna" target="_blank">
    <img src="https://storage.ko-fi.com/cdn/brandasset/kofi_bg_tag_dark.png" alt="Buy Me a Coffee at ko-fi.com" height="50" style="height: 50px !important; border-radius: 8px;">
  </a>
</p>

---

## 许可证

[LGPL-2.1](../../LICENSE)

---

*本项目正在积极开发中。欢迎报告任何问题或提出功能建议！*


