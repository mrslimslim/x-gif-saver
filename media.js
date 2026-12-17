// Shared by the content script and the service worker. Only fetch X media files.
const mediaSource = (() => {
  function kind(raw) {
    if (!raw) return;
    let url;
    try { url = new URL(raw); } catch { return; }
    if (url.username || url.password) return;
    if (url.origin === 'https://video.twimg.com' &&
        /^\/(tweet_video|ext_tw_video|amplify_video)\/[\w./-]+\.mp4$/i.test(url.pathname)) return 'mp4';
    if (url.origin === 'https://pbs.twimg.com' && /^\/media\/[\w.-]+(?::\w+)?$/.test(url.pathname)) {
      const format = url.searchParams.get('format');
      if (format ? format.toLowerCase() === 'gif' : /\.gif(?::\w+)?$/i.test(url.pathname)) return 'gif';
    }
  }

  // The transport URL and the GIF badge do not guarantee a file's actual format.
  function mime(bytes) {
    const head = String.fromCharCode(...bytes);
    if (/^GIF8[79]a/.test(head)) return 'image/gif';
    if (head.slice(4, 8) === 'ftyp' && !/^(avif|avis|heic|mif1)$/.test(head.slice(8, 12))) return 'video/mp4';
    throw new Error('没有取得有效的 GIF 或 MP4 文件');
  }
  return {kind, mime};
})();
