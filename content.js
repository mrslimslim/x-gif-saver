(() => {
  const buttons = new Map();
  const playerBox = '[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="tweetPhoto"]';
  const thumbs = 'img[src*="/tweet_video_thumb/"],[style*="/tweet_video_thumb/"]';
  const gifPattern = /^https:\/\/(?:pbs\.twimg\.com\/tweet_video_thumb|video\.twimg\.com\/tweet_video)\/([\w-]+)(?=[.?:#]|$)/i;
  const gifImages = 'img[src*=".gif" i],img[src*="format=gif" i],img[srcset*=".gif" i],img[srcset*="format=gif" i]';
  const candidates = 'video,' + thumbs + ',' + gifImages;
  function media(box) {
    const player = box.querySelector('video');
    const thumb = box.querySelector(thumbs);
    // A recycled player can keep the previous post's currentSrc even after load().
    const sources = player ? [...player.querySelectorAll('source[src]')].map(s => s.src) : [];
    const active = sources.includes(player?.currentSrc) ? player.currentSrc : null;
    const direct = [player?.src, active, ...sources].find(src => mediaSource.kind(src) === 'mp4');
    const id = [direct, player?.poster, thumb?.src, thumb?.style.backgroundImage.match(/https:[^"')]+/)?.[0]]
      .map(src => src?.match(gifPattern)?.[1]).find(Boolean);
    const image = [...box.querySelectorAll(gifImages)].map(node => node.currentSrc || node.src)
      .find(src => mediaSource.kind(src) === 'gif');
    const gif = Boolean(id || image || [...box.querySelectorAll('span')].some(s => s.textContent.trim() === 'GIF'));
    const mp4 = direct || (id && 'https://video.twimg.com/tweet_video/' + id + '.mp4');
    return {player, gif, mp4, original:image || mp4, id};
  }

  function transfer(msg, blob, signal, onProgress) {
    return new Promise((resolve, reject) => {
      const port = chrome.runtime.connect({name:'loopbox'});
      const chunks = [];
      const abort = () => finish(signal.reason);
      function finish(error) {
        signal?.removeEventListener('abort', abort);
        port.disconnect();
        if (error) reject(error);
        else resolve(blob ? undefined : new Blob(chunks));
      }
      signal?.addEventListener('abort', abort, {once:true});
      port.onDisconnect.addListener(() => reject(new Error(chrome.runtime.lastError?.message || '连接已中断，请刷新后重试')));
      port.onMessage.addListener(reply => {
        if (reply.error) finish(new Error(reply.error));
        else if (reply.done) finish();
        else if (blob && reply.received) {
          onProgress(Math.floor(reply.received * 100 / blob.size));
          send(reply.received).catch(finish);
        } else {
          const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(reply.data)
            : Uint8Array.from(atob(reply.data), c => c.charCodeAt(0));
          chunks.push(bytes);
        }
      });
      // Wait for the previous slice to be stored before encoding the next JSON message.
      async function send(offset) {
        if (!blob || offset === blob.size) return port.postMessage(msg);
        const bytes = new Uint8Array(await blob.slice(offset, offset + 768 * 1024).arrayBuffer());
        if (bytes.toBase64) return port.postMessage({type:'chunk', data:bytes.toBase64()});
        let binary = '';
        for (let j = 0; j < bytes.length; j += 32768)
          binary += String.fromCharCode(...bytes.subarray(j, j + 32768));
        port.postMessage({type:'chunk', data:btoa(binary)});
      }
      send(0).catch(finish);
    });
  }

  async function fetchOriginal(url, signal) {
    if (!url) throw new Error('没有可用的原文件地址');
    const file = await transfer({type:'source', url}, null, signal);
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    return file.slice(0, file.size, mediaSource.mime(header));
  }

  function describe(box, {gif, id}) {
    const article = box.closest('article');
    const href = article?.querySelector('time')?.closest('a')?.href || location.href;
    const match = new URL(href).pathname.match(/^\/([\w]+)\/status\/(\d+)/);
    const link = match ? 'https://x.com/' + match[1] + '/status/' + match[2] : '';
    const title = match ? '@' + match[1] + ' · ' + match[2] : 'X ' + (gif ? 'GIF' : '视频') + ' ' + (id || Date.now());
    return {title, link, source:gif ? 'gif' : 'video'};
  }

  function convert(box) {
    const info = media(box);
    converter.run({
      ...describe(box, info), player:info.player,
      load:signal => fetchOriginal(info.mp4, signal),
      save:(meta, blob, progress) => transfer({type:'save', meta}, blob, null, progress),
      openLibrary:() => chrome.runtime.sendMessage({type:'library'})
    });
  }

  function mount(box) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;top:10px;right:10px;z-index:30;pointer-events:auto;width:max-content;max-width:calc(100% - 20px);height:max-content';
    const shadow = host.attachShadow({mode:'closed'});
    const style = document.createElement('style');
    style.textContent = `
      .actions{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}
      button,.status{color:white;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;
        background:#101016dc;border:1px solid #ffffff36;padding:8px 11px;cursor:pointer;
        border-radius:18px;backdrop-filter:blur(10px);box-shadow:0 2px 8px #0002}
      .original{background:#ff8067;color:#25100e;border-color:transparent}
      .original:before{content:'↓';margin-right:5px;font-weight:800}
      button:hover{filter:brightness(1.14)}
      button:focus-visible{outline:2px solid white;outline-offset:2px}
      button:disabled{cursor:wait;opacity:.82}
      .status{position:absolute;right:0;top:calc(100% + 6px);width:max-content;max-width:min(248px,72vw);
        text-align:left;cursor:default;pointer-events:none;line-height:1.5;border-radius:10px}
      [hidden]{display:none!important}
    `;
    const actions = document.createElement('div');
    actions.className = 'actions';
    const status = document.createElement('div');
    status.className = 'status';
    status.setAttribute('role','status');
    status.hidden = true;
    let timeout;
    function notify(message) {
      clearTimeout(timeout);
      status.textContent = message;
      status.hidden = false;
      timeout = setTimeout(() => { status.hidden = true; }, 4500);
    }
    function action(text, handler) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        if (!event.isTrusted) return;
        if (!chrome.runtime?.id) return notify('LoopBox 已更新，请刷新页面');
        handler();
      };
      actions.append(button);
      return button;
    }
    // Direct downloads never invoke a decoder, encoder, or the library save path.
    const original = action('下载原文件', async () => {
      const info = media(box);
      const {title} = describe(box, info);
      original.disabled = true;
      original.textContent = '下载中…';
      status.hidden = true;
      try {
        const blob = await fetchOriginal(info.original);
        converter.download(blob, title);
        notify('已请求下载 ' + (blob.type === 'image/gif' ? 'GIF' : 'MP4') + ' 原文件');
      } catch (err) {
        notify('下载失败：' + err.message);
      } finally {
        original.disabled = false;
        original.textContent = '下载原文件';
      }
    });
    original.className = 'original';
    const convertButton = action('转 GIF', () => convert(box));
    convertButton.title = '选择片段，生成 GIF 或 APNG';
    shadow.append(style, actions, status);
    for (const name of ['pointerdown','pointerup','mousedown','mouseup','keydown','keyup','dblclick'])
      host.addEventListener(name, e => e.stopPropagation());
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.append(host);
    return {host, original, convertButton};
  }

  function scan() {
    if (!chrome.runtime?.id) { observer.disconnect(); return; }
    const found = new Set();
    for (const node of document.querySelectorAll(candidates)) {
      if (node.matches(gifImages) && !node.matches(thumbs) &&
          mediaSource.kind(node.currentSrc || node.src) !== 'gif') continue;
      const box = node.closest('[data-testid="videoComponent"]') || node.closest(playerBox) || node.parentElement;
      if (!box || box === document.body || found.has(box)) continue;
      const {player, original, mp4} = media(box);
      if (!player && !original) continue;
      found.add(box);
      let control = buttons.get(box);
      if (!control?.host.isConnected) {
        control = mount(box);
        buttons.set(box, control);
      }
      control.original.hidden = !original;
      control.original.title = original ? '不转码，直接保存 ' + mediaSource.kind(original).toUpperCase() : '';
      control.convertButton.hidden = !player && !mp4;
    }
    for (const [box, control] of buttons) {
      if (!found.has(box)) { control.host.remove(); buttons.delete(box); }
    }
  }

  let timer;
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = 0; scan(); }, 220);
  }
  const selector = 'source,' + candidates;
  const observer = new MutationObserver(records => {
    if (timer) return;
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches(selector) || (record.target.matches('img') && buttons.size)) return schedule();
        continue;
      }
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))) return schedule();
      }
    }
  });
  observer.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['src','srcset','poster']});
  document.addEventListener('loadedmetadata', schedule, true);
  document.addEventListener('load', event => {
    if (event.target.matches?.(gifImages)) schedule();
  }, true);
  scan();
})();
