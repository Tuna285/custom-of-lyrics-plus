# Lyric Plus Translate

**Language / 言語 / 언어 / Ngôn ngữ / 语言:**
[English](README.md) | [Tiếng Việt](README_VI.md) | [한국어](assets/readme/README_KO.md) | [日本語](assets/readme/README_JA.md) | [中文（简体）](assets/readme/README_ZH.md)

[![Ko-fi](https://img.shields.io/badge/Donate-Ko--fi-F16061?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjoutuna)

<img width="720" height="720" alt="Lyric Plus Translate Preview" src="assets/preview.gif" />

---

> Phiên bản **Lyrics Plus** tùy chỉnh cho Spicetify với karaoke từng chữ, cột artwork tách đôi, nền shader WebGL và video YouTube, phiên âm (Furigana, Romaji, Romaja, Pinyin) cùng dịch lời bằng Google Gemini API.

> [!NOTE]
> **Hỗ trợ dịch 9 ngôn ngữ:** Tiếng Việt (`vi`), English (`en`), 日本語 (`ja`), 한국어 (`ko`), 中文 (`zh`), Українська (`uk`), Español (`es`), Bahasa Indonesia (`id`), và ภาษาไทย (`th`).

---

## Tính năng chính

### 1. Karaoke Từng Chữ, Cột Artwork & Nền Kawarp

- **Karaoke theo âm tiết & AMLL-TTML-DB**: Hỗ trợ timing từng chữ từ AMLL (`TTML`), `lrc.red` (`Lyricsfile`, TTML, LRC), Musixmatch richsync, LRCLIB và Enhanced LRC local, tự động ưu tiên Karaoke > Synced theo dòng > Unsynced.
- **Mask quét 60fps, Furigana & Duet**: Dùng alpha mask CSS tương thích chữ Nhật `<ruby>` Furigana, nối mượt khi hát nhanh liên tiếp giữa các từ, nhận diện `ttm:agent` và lời hát bè trong ngoặc để căn hai bên kèm nhãn ca sĩ.
- **Cuộn lò xo & Bộ đếm nhịp**: Bố cục 1 cột dễ đọc với hiệu ứng mờ 2 đầu, cuộn tự do tự bắt nhịp lại, làm mờ 3 tầng và bộ đếm nhịp khi nghỉ nhạc.
- **Cột Artwork & 3 chế độ điều khiển**: Tùy chọn `Luôn bật` (mặc định), `Tự động`, `Tắt` cùng nút bật/tắt nhanh dưới góc phải; link bấm tới bài hát, nghệ sĩ, album, nút thích, thanh tua, âm lượng và 3 chế độ điều khiển (`Tự ẩn khi không hover`, `Luôn hiện`, `Tối giản`).
- **Nền động Kawarp WebGL2**: Tạo hiệu ứng Dual Kawase blur, FBM warp và khử banding IGN từ ảnh bìa bài hát, chỉnh bằng thanh trượt hoặc nhập số trực tiếp trong Cài đặt -> Nền (tự nhường cho Video Background khi bật).

### 2. Dịch lời bài hát với Google Gemini API

Sử dụng Google Gemini API (hoặc mọi endpoint tương thích OpenAI) để dịch lời bài hát tự nhiên và sát ngữ cảnh.

- **Hỗ trợ 9 ngôn ngữ dịch**: Dịch sang Tiếng Việt, Tiếng Anh, Tiếng Nhật, Tiếng Hàn, Tiếng Trung, Tiếng Ukraina, Tiếng Tây Ban Nha, Tiếng Indonesia hoặc Tiếng Thái.
- **Model có sẵn**: Chọn nhanh các model Gemini & Gemma (`gemini-4-hydrogen`, `gemini-3.8-flash`–`3.5-flash`, `gemma-4-26b-a4b-it`, `gemma-4-31b-it`) hoặc nhập model tùy ý.
- **Hai chế độ hiển thị đồng thời**: Furigana (Nhật `<ruby>`), Romaji (Nhật), Romaja (Hàn), Pinyin (Trung) và bản dịch AI theo ngôn ngữ lựa chọn.
- **Phong cách dịch & Khóa Pronoun**: 6 phong cách (Tự động, Thơ-Lãng mạn, Tuổi trẻ-Anime, Mạnh mẽ-Rap, Cổ điển, Sát nghĩa) cùng 9 cặp đại từ tiếng Việt giữ giọng dịch nhất quán suốt bài.
- **Multi-Key Rotation, AI Reasoning & Pre-translation**: Thêm nhiều API key miễn phí từ [Google AI Studio](https://aistudio.google.com/) để tự xoay vòng và dự phòng khi hết quota, xem AI suy luận real-time (`off`, `low`, `medium`, `high`), dịch sẵn bài kế tiếp ở nền và chọn Prompt Engineering hoặc JSON Schema.


| Japanese → Romaji | Korean → Romaja | Chinese → Pinyin |
| ----------------- | --------------- | ---------------- |
|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/e9b7f1f5-0c3c-474d-8fe1-8e2e37552bfb" />|<img width="1919" height="1018" alt="image" src="https://github.com/user-attachments/assets/e8b56a5e-621e-420f-be68-ffc69e3236c1" />|<img width="1919" height="1019" alt="image" src="https://github.com/user-attachments/assets/a9e36436-9027-4fbe-a31d-2ffc27d97574" />|

### 3. Nền video động

Tự động lấy MV YouTube làm nền động cho trang lyrics, tự bỏ qua quảng cáo, hỗ trợ chế độ Cinema toàn màn hình cùng tùy chỉnh phóng to, làm tối và làm mờ để kết hợp với nền trong suốt và mọi theme Spicetify.

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/51520969-7a8f-44e5-bf70-3262e9d658c7" />

### 4. Lyrics Studio Editor, Sao lưu & Nguồn lời đa dạng

- **Menu chuột phải & Studio Editor**: Chuột phải vào bất kỳ dòng lời nào để sửa nhanh tại chỗ, sao chép theo phạm vi (1 câu hoặc cả bài: lời gốc, bản dịch, song ngữ, hoặc LRC đã lọc tag ruby), hoặc mở Studio Editor giữ nguyên timing từng chữ khi sửa lời và hỗ trợ cú pháp `Kanji[kana]` cho Furigana.
- **Unified Storage & Sao lưu cá nhân**: Các chỉnh sửa thủ công, độ trễ theo bài và đại từ riêng được tách khỏi cache tạm để không bị mất khi xóa cache hay update; hỗ trợ Export / Import / Reset JSON trong Cài đặt.
- **Đa nguồn lời & Tìm kiếm thủ công**: Hỗ trợ AMLL TTML, Spotify, Musixmatch, `lrc.red` (`Lyricsfile`), LRCLIB, NetEase, Local, kèm hộp thoại tìm lời thủ công đa nguồn hiển thị rõ Karaoke hay Synced.
- **Tùy biến giao diện**: Phóng to câu đang hát (`100%–135%`), nền trong suốt hài hòa theme Spicetify, ẩn/hiện dòng ghi nguồn, tùy chỉnh màu UI/nút bấm và 5 ngôn ngữ giao diện (Tiếng Việt, English, 日本語, 한국어, 中文（简体）).



---

## Cài đặt

> **Yêu cầu:** [Spotify](https://download.scdn.co/SpotifySetup.exe) được cài đặt từ web, KHÔNG phải từ Microsoft Store.

Cài đặt Spicetify:

```powershell
iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
```

### Cài đặt nhanh (Khuyên dùng)

Mở **PowerShell** và chạy:

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/install.ps1 | iex
```

### Gỡ cài đặt

```powershell
iwr -useb https://raw.githubusercontent.com/Tuna285/custom-of-lyrics-plus/main/uninstall.ps1 | iex
```

### Cài đặt thủ công

1. Tải về và giải nén repository này
2. Sao chép thư mục `lyrics-plus` vào thư mục CustomApps của Spicetify:
   - **Windows:** `%AppData%\spicetify\CustomApps`
   - **MacOS/Linux:** `~/.config/spicetify/CustomApps`

<img width="498" height="367" alt="image" src="https://github.com/user-attachments/assets/31a5b810-ee06-447d-91f4-1e463a601dee" />

3. Chạy trong terminal:
   ```bash
   spicetify config custom_apps lyrics-plus
   spicetify apply
   ```

---

## Cấu hình

1. Mở Spotify, bấm vào avatar cá nhân → **Lyric Plus Translate config**
2. Vào tab **Dịch (Translation)** và thiết lập:
   - **API Endpoint** — mặc định sử dụng Google Gemini (hỗ trợ dán endpoint proxy nếu cần).
   - **Tên Model** — chọn model có sẵn (`gemini-4-hydrogen`, `gemini-3.8-flash`, `gemma-4-31b-it`, ...) hoặc nhập model tùy ý.
   - **API Keys** — thêm một hoặc nhiều API key (lấy miễn phí tại [Google AI Studio](https://aistudio.google.com/)). Nhiều key sẽ tự động xoay vòng và chuyển đổi khi hết hạn mức.
   - **Reasoning Effort** — chỉnh mức độ suy nghĩ (`off`, `low`, `medium`, `high`).
   - **Định dạng phản hồi** — *Prompt Engineering* hoặc *JSON Schema*.
   - **Pre-translation** — bật/tắt và chọn số giây dịch trước.
3. Rê chuột vào lời bài hát và bấm biểu tượng chuyển đổi (⇄) để tùy chỉnh **Ngôn ngữ đích**, **Chế độ hiển thị**, **Phong cách dịch** và **Đại từ**.

---

## Ngôn ngữ hỗ trợ

### Chế độ Local (Kuroshiro, Koroman, OpenCC, pinyin-pro)

| Ngôn ngữ gốc      | Kiểu hiển thị 1                 | Kiểu hiển thị 2 |
| ----------------- | ------------------------------- | --------------- |
| Tiếng Nhật (日本語) | Romaji, Hiragana, Katakana      | —               |
| Tiếng Hàn (한국어)  | Romaja                          | —               |
| Tiếng Trung (中文)  | Pinyin, Giản thể, Phồn thể      | —               |

### Chế độ AI (Dịch thuật LLM)

| Ngôn ngữ gốc      | Kiểu hiển thị 1 (Phiên âm)      | Kiểu hiển thị 2 (Bản dịch)                   |
| ----------------- | ------------------------------- | -------------------------------------------- |
| Tiếng Nhật (日本語) | Furigana, Romaji (AI / Local)   | 9 ngôn ngữ (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Tiếng Hàn (한국어)  | Romaja (AI / Local)             | 9 ngôn ngữ (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Tiếng Trung (中文)  | Pinyin (AI / Local)             | 9 ngôn ngữ (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |
| Mọi ngôn ngữ khác | Phiên âm chế độ Local           | 9 ngôn ngữ (VI, EN, JA, KO, ZH, UK, ES, ID, TH) |




---

## Credits

- Bản gốc [lyrics-plus](https://github.com/spicetify/cli/tree/main/CustomApps/lyrics-plus) bởi nhóm Spicetify
- Kho lời TTML từng chữ: [AMLL-TTML-DB](https://github.com/amll-dev/amll-ttml-db)
- Dịch thuật: [Google Gemini API](https://aistudio.google.com/)
- Phiên âm & Chuyển đổi: [Kuroshiro](https://github.com/hexenq/kuroshiro), [Koroman](https://github.com/gerosyab/koroman), [OpenCC](https://github.com/BYVoid/OpenCC), [pinyin-pro](https://github.com/zh-lx/pinyin-pro)

---

<p align="center">
  <a href="https://ko-fi.com/gunjoutuna" target="_blank">
    <img src="https://storage.ko-fi.com/cdn/brandasset/kofi_bg_tag_dark.png" alt="Buy Me a Coffee at ko-fi.com" height="50" style="height: 50px !important; border-radius: 8px;">
  </a>
</p>

---

## Giấy phép

[LGPL-2.1](LICENSE)

---

*Dự án này đang được phát triển. Vui lòng báo cáo bất kỳ lỗi cũng như đề xuất tính năng và vấn đề nào!*