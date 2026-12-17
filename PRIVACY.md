# LoopBox · X GIF Saver — Privacy Policy / 隐私政策

[English](#english) · [简体中文](#简体中文)

## English

Updated December 17, 2026 · Applies to LoopBox versions 1.1.0 and 1.2.0.

LoopBox helps you save animations from X and create animated images from video clips. The extension processes media on your device. It has no developer-operated server, analytics, advertising, or account system.

### What the extension reads

- On supported X and Twitter pages, LoopBox looks for video elements, media addresses, poster images, and GIF labels so it can display save controls. When you choose to save a clip, it may read the post URL, public handle, post ID, playback position, and frames to name the file, show its source, and create the animation.
- If you choose or drag in a local video, LoopBox reads that file and its name to preview and convert the selected clip. It does not scan other files.
- The extension uses its own library tab to open or focus the library. It does not request access to your browser history, passwords, or cookies.

### Storage and deletion

The extension stores GIF and APNG files, thumbnails, titles, source links when available, dimensions, duration, frame count, size, save time, and favorites in the browser’s local IndexedDB. It saves preferences such as quality, automatic downloads, and library layout in local extension storage. It does not sync this data to a developer service.

Open the library to view, rename, or delete saved items. They remain in that browser profile until you delete them, clear the extension’s data, or uninstall it. The extension does not retain the input video in the library. Original downloads and other copies saved to disk remain until you delete them separately.

### Network requests and sharing

When you request a download or conversion, LoopBox may retrieve an MP4 over HTTPS from X’s media host, `video.twimg.com`. In version 1.2.0, when you request an original GIF image, LoopBox may also fetch it from `https://pbs.twimg.com/media/`. Direct downloads bypass the library. These direct requests omit credentials. The host receives the media URL and ordinary network information such as the IP address. Seeking in an X player may also cause the site to load more video. Opening X or an original post takes you to X, which has its own [privacy policy](https://x.com/en/privacy).

The developer does not receive, sell, or share your media, saved links, or preferences. LoopBox does not upload files to a conversion service or use data for advertising, credit decisions, or unrelated purposes.

### Questions and updates

Changes to this policy will appear on this page with a revised date. For questions, use the [project’s issue tracker](https://github.com/mrslimslim/x-gif-saver/issues). Issues are public. Please leave out private files, account details, and sensitive links.

## 简体中文

更新日期为 2026 年 12 月 17 日，适用于 LoopBox 浏览器扩展 1.1.0 和 1.2.0 版。

LoopBox 用于保存 X 动图、将视频片段制作成动图。扩展在你的设备上处理媒体。开发者没有为扩展设置后台服务器、统计分析、广告或账号系统。

### 扩展会读取什么

- 在支持的 X 和 Twitter 页面上，扩展查找视频元素、媒体地址、封面和 GIF 标识，以便显示保存按钮。当你选择保存时，扩展可能读取帖子链接、公开账号名、帖子编号、播放位置和视频画面，用于命名文件、显示来源和制作动图。
- 当你选择或拖入本地视频时，扩展读取该文件和文件名，用于预览和转换所选片段。扩展不会扫描其他文件。
- 扩展会查找自己的动图库标签页，以便打开或切换到该页面。扩展不申请访问浏览历史、密码或 Cookie 的权限。

### 保存与删除

扩展使用浏览器本地的 IndexedDB 保存 GIF、APNG、缩略图、名称、可用的来源链接、尺寸、时长、帧数、大小、保存时间和收藏状态。画质、自动下载、动图库布局等偏好保存在扩展的本地存储中。这些数据不会同步到开发者的服务器。

你可以在动图库中查看、重命名或删除作品。数据保留在当前浏览器配置中，直到你删除项目、清除扩展数据或卸载扩展。动图库不保留输入视频。已下载到磁盘的原文件和其他副本需单独删除。

### 网络请求与数据共享

当你发起下载或转换时，扩展可能通过 HTTPS 从 X 的媒体域名 `video.twimg.com` 获取 MP4。在 1.2.0 版中，当你选择下载原生 GIF 图片时，扩展还可能从 `https://pbs.twimg.com/media/` 获取该文件。直下的原文件不会写入动图库。扩展直接发出的请求不携带登录凭据。媒体服务器会收到媒体地址和 IP 地址等常规网络信息。在 X 播放器中跳转时，网站也可能加载更多视频内容。打开 X 或查看原帖会前往 X，适用 [X 的隐私政策](https://x.com/zh/privacy)。

开发者不会接收、出售或分享你的媒体、已保存链接或偏好设置。扩展不会将文件上传到转换服务，也不会将数据用于广告、信用评估或无关用途。

### 联系与更新

隐私政策如有更新，将在本页标明修订日期。如有疑问，请通过 [项目反馈页](https://github.com/mrslimslim/x-gif-saver/issues) 联系。该页面公开可见，请勿附上私人文件、账号信息或敏感链接。
