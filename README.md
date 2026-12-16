# LoopBox · X GIF Saver

在 X 帖子上保存循环 GIF，或把视频中最多 20 秒的片段做成动图。支持 Chrome 和基于 Chromium 的 Edge 桌面浏览器，使用 Manifest V3。视频解码、GIF 编码和动图库都在本机运行。

![LoopBox 动图库](docs/library.png)

## 安装

1. 在 GitHub 点击 **Code → Download ZIP**，解压后保留整个文件夹。也可以直接使用克隆的项目目录。
2. 打开 `chrome://extensions` 或 `edge://extensions`，启用「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。
4. 刷新已打开的 X 页面。点击浏览器工具栏中的 LoopBox 图标可打开动图库。

无需构建或配置 API 密钥。更新代码后，在扩展管理页点击重新加载，再刷新 X 标签页。

## 使用

| 入口 | 操作 |
| --- | --- |
| X 动图 | 点击媒体右上角的「保存 GIF」。20 秒以内直接转换，超过 20 秒时选择片段。 |
| X 视频 | 点击「转 GIF」，拖动预览滑块或输入起点和时长，选择画质后点击「生成 GIF」。 |
| 本地视频 | 将文件拖入动图库，或点击「视频转 GIF」。建议使用浏览器支持的 H.264 MP4 或 WebM。 |
| 动图库 | 点击封面预览，编辑名称后按回车保存。可收藏、搜索、按来源筛选、切换列表或网格、下载和删除。 |
| 偏好设置 | 可调整默认画质、自动下载和首页横幅。关闭自动下载后仍会保存到动图库。 |

20 秒以内的视频默认从头导出。较长视频默认从当前播放位置开始，接近末尾时会向前调整以保留 20 秒。起点和时长均可修改，超出片尾的部分会自动截短。导出为无声的无限循环 GIF。

| 画质 | 最长边上限 | 目标帧率 |
| --- | ---: | ---: |
| 小巧 | 360 px | 8 fps |
| 标准 | 480 px | 12 fps |
| 高清 | 640 px | 15 fps |

## 数据与限制

- 扩展在 X 和 Twitter 页面识别媒体。仅在触发转换后，才会按需从 `video.twimg.com` 读取可用的 MP4。不会将文件发送到第三方转换服务。
- 动图库使用扩展本地 IndexedDB。偏好使用 `chrome.storage.local`。卸载前请先下载需要保留的动图。删除库中项目不影响已下载的文件。
- 当 X 以视频形式提供动图时，扩展会重新采样并编码，输出的色彩、尺寸和帧率可能与上传前不同。
- 部分视频需要先播放并缓冲。使用页面播放器取帧时会暂停并跳转，结束后尝试恢复播放位置和状态。转换过程中请保持标签页打开、播放器可见。
- 不支持直播、无法读取画面的受限媒体或浏览器无法解码的文件。X 的页面结构变动可能影响识别。只处理有权保存的内容。

## 开发与验证

`content.js` 挂载 X 按钮，`converter.js` 负责预览和编码，`background.js` 处理媒体请求与跨页面存储，`db.js` 管理数据库，`library.*` 提供管理页。

冒烟测试需要 Node.js、Playwright、支持 H.264 的 Chrome for Testing、带 libx264 的 FFmpeg 和 ffprobe。测试生成自己的视频，模拟 X 帖子和媒体请求，使用临时浏览器配置，不需要 X 账号。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/smoke.cjs
```

若默认浏览器缺少 H.264 解码器，可通过环境变量 `CHROME_PATH` 指向 Chrome for Testing 可执行文件。测试覆盖动态插入的动图、MediaSource 播放器、20 秒本地文件、GIF 循环标记与时长、取消恢复、收藏、重命名、搜索、持久化和删除。

内置 [gifenc 1.0.3](https://github.com/mattdesl/gifenc)，保留其 [MIT 许可](vendor/gifenc-LICENSE.txt)。
