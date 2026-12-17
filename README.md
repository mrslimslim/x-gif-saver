# LoopBox · X GIF Saver

**English** · [简体中文](README.zh-CN.md)

Download the GIF or MP4 file X serves without re-encoding, or use a separate converter to turn up to 20 seconds of video into a looping GIF or full-color APNG. LoopBox runs in desktop Chrome and Microsoft Edge. Your browser handles the conversion and stores your library locally.

![LoopBox library with source filters, favorites, and a drop zone for local videos](docs/library.png)

## Installation

1. On GitHub, choose **Code → Download ZIP** and extract the archive. If you cloned the repository, use the project folder directly.
2. Open `chrome://extensions` or `edge://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Refresh any open X tabs. Click the LoopBox toolbar icon to open your library.

No build step or API key is required. After updating the files, reload the extension on the extensions page and refresh X.

## Choosing a format

The extension interface is in Simplified Chinese. The labels below match the buttons on screen.

| Format | How to save | What to expect |
| --- | --- | --- |
| Original file | Click **下载原文件** (Download original). | Saves the complete file as served, without trimming, resizing or re-encoding. An animation labeled “GIF” on X often downloads as MP4. |
| GIF | Click **转 GIF** (Convert to GIF), then **生成 GIF**. | Widely supported. Each frame can contain up to 256 colors, so gradients may show banding even at high resolution. |
| Full-color APNG | Click **转 GIF**, choose APNG under **动图格式**, then click **生成 APNG**. | Preserves the pixels of each sampled frame losslessly. The quality preset still controls resizing and frame sampling. Files can be large, and some apps display only the first frame. |

![Example showing separate Download original and Convert to GIF buttons](docs/download.png)

## Saving and managing animations

- **Direct downloads** — The primary button saves the original file to disk. The 20-second limit, quality settings and library preferences apply only to conversions. A failed download never starts a conversion.
- **X animations and videos** — When X exposes a complete MP4, both buttons are available. A native GIF image only needs the download button. When the player exposes only a stream, you can still try **转 GIF**. LoopBox cannot restore quality lost before X served the file.
- **Conversion** — Drag the preview slider or enter a start time and duration. Choose the format and quality, then confirm. LoopBox saves the generated animation to your library.
- **Local videos** — Drop a video into the library or click **视频转 GIF**. Use a format your browser can decode, such as H.264 MP4 or WebM.
- **Library** — Click a thumbnail to preview an animation. Edit the name and press Enter to save it. You can mark favorites, search, filter by source, switch between grid and list views, download files, and delete items.
- **Preferences** — Open **偏好设置** to change the default quality, automatic downloads, or the home banner. Turning off automatic downloads still saves animations to the library.

Videos up to 20 seconds start at the beginning by default. For longer videos, the selection starts at the current playback position or moves back just enough to fit 20 seconds. You can change both the start time and duration. Clips stop at the end of the video. Exported animations are silent and loop indefinitely.

### Quality presets

| Preset | Longest side (max.) | Target frame rate |
| --- | ---: | ---: |
| Compact (小巧) | 360 px | 8 fps |
| Standard (标准) | 480 px | 12 fps |
| High (高清) | 640 px | 15 fps |
| **Ultra (超清, default)** | **1280 px** | **20 fps** |

LoopBox preserves the aspect ratio and never upscales smaller videos. At the default setting, a 20-second clip from a 1920 × 1080 video produces 400 frames at 1280 × 720. The source and the player’s current resolution affect the result. Choose a lower preset for smaller files.

Updates preserve your saved preferences. To switch to Ultra, open **偏好设置 → 默认画质** and select **超清**.

## Privacy and limitations

- LoopBox detects media on X and Twitter pages. It fetches MP4 files from `video.twimg.com` and native GIFs from `pbs.twimg.com/media/` only when needed for a download or conversion you request. See the [privacy policy](PRIVACY.md). It never uploads your files to a conversion service.
- The library uses IndexedDB, and preferences use `chrome.storage.local`. Download anything you want to keep before uninstalling. Deleting a library item leaves downloaded copies intact.
- Direct downloads from X are limited to 96 MiB. The limit for saving an animation from an X page to the library is 1 GiB.
- Some videos need to play and buffer first. When capturing frames from the page player, LoopBox pauses and seeks through the video, then tries to restore the playback position and state. Keep the tab open and the player visible until conversion finishes.
- Live streams, media that blocks frame capture, and unsupported codecs cannot be converted. Changes to X’s page layout may affect detection. Only save content you have permission to use.

## Development and testing

LoopBox uses Manifest V3. `content.js` adds controls to X, `converter.js` handles previews and GIF encoding, and `apng.js` encodes APNGs. The service worker in `background.js` handles media requests and saves from X pages. `db.js` manages storage, and `library.*` provides the library interface.

The smoke test requires Node.js, Playwright, a browser with H.264 support, FFmpeg with libx264, and ffprobe. It generates test videos and simulates X posts and media requests in a temporary browser profile. No X account is needed.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/smoke.cjs
```

If the default browser lacks H.264 support, set `CHROME_PATH` to the Chrome for Testing executable. The test covers dynamically added media, MediaSource playback, a 20-second local video, byte-for-byte GIF and MP4 downloads, player reuse, APNG decoding and re-downloads, GIF timing and looping, playback restoration after cancellation, favorites, renaming, search, persistence, and deletion.

LoopBox bundles [gifenc 1.0.3](https://github.com/mattdesl/gifenc) under its [MIT license](vendor/gifenc-LICENSE.txt).
