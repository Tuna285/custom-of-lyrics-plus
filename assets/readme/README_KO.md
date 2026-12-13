# Lyric Plus Translate

**Language / 言語 / 언어 / Ngôn ngữ / 语言:**
[English](README_EN.md) | [Tiếng Việt](README_VI.md) | [한국어](README_KO.md) | [日本語](README_JA.md) | [中文（简体）](README_ZH.md)

[![Ko-fi](https://img.shields.io/badge/Donate-Ko--fi-F16061?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjoutuna)



<img width="720" height="720" alt="Lyric Plus Translate Preview" src="../preview.gif" />

---

> Spicetify를 위한 **Lyrics Plus** 커스텀 빌드입니다. 단어 단위 가라오케, 분할 아트워크 패널, Kawarp WebGL 및 YouTube 비디오 배경, 발음 표기(후리가나, 로마자, 병음), Google Gemini 가사 번역을 지원합니다.

> [!NOTE]
> **9개 대상 언어 번역 지원:** 베트남어 (`vi`), 영어 (`en`), 일본어 (`ja`), 한국어 (`ko`), 중국어 (`zh`), 우크라이나어 (`uk`), 스페인어 (`es`), 인도네시아어 (`id`), 태국어 (`th`).

---

## 주요 기능

### 1. 단어 단위 가라오케, 분할 아트워크 & Kawarp 배경

- **단어 단위 가라오케 & AMLL-TTML-DB**: AMLL (`TTML`), `lrc.red` (`Lyricsfile`, TTML, LRC), Musixmatch richsync, LRCLIB, 로컬 Enhanced LRC에서 단어 타이밍 가사를 불러오며, 가라오케 > 줄 동기화 > 비동기 순으로 자동 우선 선택합니다.
- **알파 마스크 스위프, 후리가나 & 듀엣**: 일본어 `<ruby>` 후리가나와 호환되는 60fps CSS 알파 마스크 스위프, 연속 빠른 단어 브리지, `ttm:agent` 듀엣 좌우 배치 및 백킹 보컬 정렬을 지원합니다.
- **스프링 스크롤 & 비트 인디케이터**: 양끝 페이드 마스크가 적용된 단일 열 레이아웃, 수동 스크롤 후 자동 복귀, 3단계 블러, 일시정지/탐색 동기화 비트 인디케이터를 제공합니다.
- **분할 아트워크 패널 & 컨트롤 모드**: 2열 분할 레이아웃(`항상 켜기` 기본값, `자동`, `끄기` 및 툴바 전환 버튼)에서 곡/아티스트/앨범 링크, 좋아요, 탐색 바, 볼륨 슬라이더와 3가지 표시 모드(`자동 숨김`, `항상 표시`, `미니멀`)를 지원합니다.
- **Kawarp WebGL2 배경**: 앨범 아트에서 생성되는 Dual Kawase 블러, FBM 워프, IGN 디더링 배경과 설정 내 슬라이더 및 숫자 직접 입력을 지원합니다(비디오 배경 활성 시 자동 양보).

### 2. Google Gemini API를 이용한 가사 번역

Google Gemini API(또는 OpenAI 호환 엔드포인트)에 연결하여 자연스럽고 정확하게 가사를 번역합니다.

- **9개 대상 언어** — 베트남어, 영어, 일본어, 한국어, 중국어, 우크라이나어, 스페인어, 인도네시아어, 태국어 번역을 지원합니다.
- **내장 Gemini 및 Gemma 모델 프리셋** — 원클릭 프리셋(`gemini-4-hydrogen`, `gemini-3.8-flash`–`3.5-flash`, `gemma-4-26b-a4b-it`, `gemma-4-31b-it`) 또는 커스텀 모델 이름 직접 입력.
- **이중 표시 모드** — 후리가나(일본어 `<ruby>`), 로마자(일본어), 로마자(한국어), 병음(중국어) + 선택한 대상 언어로의 AI 번역.
- **번역 스타일** — 6가지 톤(스마트 자동, 시적, 청춘-애니, 스트리트-랩, 빈티지, 직역)으로 곡의 분위기에 맞춤.
- **대명사 모드** — 베트남어를 위한 문맥별 대명사 매핑(자동, Anh-Em, Tớ-Cậu, Tao-Mày…)으로 곡 전체에서 일관된 어조 유지.
- **다중 API 키 로테이션** — 여러 API 키([Google AI Studio](https://aistudio.google.com/)에서 무료 제공)를 등록하여 자동 라운드로빈 및 할당량 초과 시 자동 장애 조치.
- **실시간 AI 추론 표시** — 모델의 사고 과정을 실시간으로 스트리밍 표시하며 추론 강도(`off`, `low`, `medium`, `high`)를 조절 가능.
- **사전 번역** — 재생 전에 백그라운드에서 다음 트랙을 번역, 리드 타임 조정 가능.
- **응답 형식** — 프롬프트 엔지니어링(범용) 또는 JSON 스키마 선택.

| Japanese → Romaji | Korean → Romaja | Chinese → Pinyin |
| ----------------- | --------------- | ---------------- |
|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/e9b7f1f5-0c3c-474d-8fe1-8e2e37552bfb" />|<img width="1919" height="1018" alt="image" src="https://github.com/user-attachments/assets/e8b56a5e-621e-420f-be68-ffc69e3236c1" />|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/a9e36436-9027-4fbe-a31d-2ffc27d97574" />|

### 3. 비디오 배경

가사 페이지를 위한 YouTube 뮤직비디오 애니메이션 배경. 비디오 광고 자동 건너뛰기, 전체 창 시네마 모드 지원(크기, 밝기, 블러 조정 가능).

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/51520969-7a8f-44e5-bf70-3262e9d658c7" />

### 4. 가사 스튜디오 에디터, 백업 및 다중 소스

- **우클릭 메뉴 & 스튜디오 에디터**: 가사 줄을 우클릭해 텍스트를 즉시 수정하거나 현재 줄/전체 곡(원문, 번역, 이중 표시, 루비 태그 제거 LRC)을 복사하고, 단어 타이밍을 유지한 채 `Kanji[kana]` 표기로 후리가나와 타임스탬프·가사·발음·번역을 편집할 수 있습니다.
- **통합 저장소 & 개인 백업**: 사용자 편집 내역이 캐시 삭제 및 업데이트 후에도 유지되며, 설정에서 JSON 내보내기/가져오기/초기화를 지원합니다.
- **다중 가사 소스 & 수동 검색**: AMLL TTML, Spotify, Musixmatch, `lrc.red` (`Lyricsfile`), LRCLIB, NetEase, Local과 Karaoke/Synced 태그가 표시되는 통합 수동 검색 모달을 지원합니다.
- **UI 커스터마이징**: 활성 가사 확대(`100%–135%`), 투명 테마 조화, 출처 표시 토글, 커스텀 UI 버튼 색상, 5개 UI 언어(한국어, 영어, 베트남어, 일본어, 중국어 간체)를 지원합니다.

---

## 설치

> **요구 사항:** [Spotify](https://download.scdn.co/SpotifySetup.exe)는 웹에서 설치하세요. Microsoft Store 버전은 **사용 불가**.

Spicetify 설치:

```powershell
iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
```

### 빠른 설치 (권장)

**PowerShell**을 열고 실행:

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/install.ps1 | iex
```

### 제거

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/uninstall.ps1 | iex
```

### 수동 설치

1. 이 저장소를 다운로드하고 압축 해제
2. `lyrics-plus` 폴더를 Spicetify의 CustomApps 디렉토리에 복사:
   - **Windows:** `%AppData%\spicetify\CustomApps`
   - **MacOS/Linux:** `~/.config/spicetify/CustomApps`

<img width="498" height="367" alt="image" src="https://github.com/user-attachments/assets/31a5b810-ee06-447d-91f4-1e463a601dee" />

3. 터미널에서 실행:
   ```bash
   spicetify config custom_apps lyrics-plus
   spicetify apply
   ```

---

## 구성

1. Spotify를 열고 아바타 클릭 → **Lyric Plus Translate config**
2. **Translation** 탭으로 이동하여 설정:
   - **API Endpoint** — 기본 Google Gemini 엔드포인트(커스텀 프록시 URL 지원).
   - **Model Name** — 프리셋(`gemini-4-hydrogen`, `gemini-3.8-flash`, `gemma-4-31b-it` 등)에서 선택하거나 커스텀 모델 이름 입력.
   - **API Keys** — 하나 이상의 API 키 추가([Google AI Studio](https://aistudio.google.com/)에서 무료 제공). 여러 키 등록 시 자동 라운드로빈 및 할당량 초과 시 자동 장애 조치.
   - **Reasoning Effort** — 생각 예산 조정(`off`, `low`, `medium`, `high`).
   - **Response Format** — *Prompt Engineering*(범용) 또는 *JSON Schema*.
   - **Pre-translation** — 켜기/끄기 및 리드 타임 설정.
3. 가사 위에 마우스를 올리고 번역 아이콘(⇄)을 클릭하여 **대상 언어**, **표시 모드**, **번역 스타일**, **대명사** 설정.

---

## 지원 언어

### 로컬 모드 (Kuroshiro, Koroman, OpenCC, pinyin-pro)

| 소스 언어         | 표시 모드 1                 | 표시 모드 2 |
| ----------------- | --------------------------- | ----------- |
| 일본어 (日本語)    | 로마자, 히라가나, 가타카나   | —           |
| 한국어 (한국어)    | 로마자                      | —           |
| 중국어 (中文)     | 병음, 간체, 번체             | —           |

### AI 모드 (LLM 번역)

| 소스 언어         | 표시 모드 1 (발음)             | 표시 모드 2 (번역)                               |
| ----------------- | ------------------------------ | ------------------------------------------------ |
| 일본어 (日本語)    | 후리가나, 로마자 (AI / Local)  | 9개 언어 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 한국어 (한국어)    | 로마자 (AI / Local)            | 9개 언어 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 중국어 (中文)     | 병음 (AI / Local)              | 9개 언어 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |
| 기타              | —                              | 9개 언어 (VI, EN, JA, KO, ZH, UK, ES, ID, TH)   |



---

## 크레딧

- 원본 [lyrics-plus](https://github.com/spicetify/cli/tree/main/CustomApps/lyrics-plus) by Spicetify team
- 단어 단위 TTML 가사 DB: [AMLL-TTML-DB](https://github.com/amll-dev/amll-ttml-db)
- 번역 지원: [Google Gemini API](https://aistudio.google.com/)
- 로마자 및 한자 변환: [Kuroshiro](https://github.com/hexenq/kuroshiro), [Koroman](https://github.com/gerosyab/koroman), [OpenCC](https://github.com/BYVoid/OpenCC), [pinyin-pro](https://github.com/zh-lx/pinyin-pro)

---

<p align="center">
  <a href="https://ko-fi.com/gunjoutuna" target="_blank">
    <img src="https://storage.ko-fi.com/cdn/brandasset/kofi_bg_tag_dark.png" alt="Buy Me a Coffee at ko-fi.com" height="50" style="height: 50px !important; border-radius: 8px;">
  </a>
</p>

---

## 라이선스

[LGPL-2.1](../../LICENSE)

---

*이 프로젝트는 활발히 개발 중입니다. 문제나 기능 제안이 있으면 알려주세요!*


