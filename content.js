(() => {
  const buttons = new Map();
  const playerBox = '[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="tweetPhoto"]';
  const thumbs = 'img[src*="/tweet_video_thumb/"],[style*="/tweet_video_thumb/"]';
  const gifPattern = /^https:\/\/(?:pbs\.twimg\.com\/tweet_video_thumb|video\.twimg\.com\/tweet_video)\/([\w-]+)(?=[.?:#]|$)/i;
  function media(box, video) {
    const thumb = box.querySelector(thumbs);
    const direct = [video?.currentSrc, video?.src, video?.querySelector('source')?.src]
      .find(src => /^https:\/\/video\.twimg\.com\/.+\.mp4(?:\?|$)/i.test(src));
    const id = [direct, video?.poster, thumb?.src, thumb?.style.backgroundImage.match(/https:[^"')]+/)?.[0]]
      .map(src => src?.match(gifPattern)?.[1]).find(Boolean);
    const gif = Boolean(id || [...box.querySelectorAll('span')].some(s => s.textContent.trim() === 'GIF'));
    const url = direct || (id && 'https://video.twimg.com/tweet_video/' + id + '.mp4');
    return {gif, url, id};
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
        else resolve(blob ? undefined : new Blob(chunks, {type:'video/mp4'}));
      }
      signal?.addEventListener('abort', abort, {once:true});
      port.onDisconnect.addListener(() => reject(new Error(chrome.runtime.lastError?.message || '连接已中断，请刷新后重试')));
      port.onMessage.addListener(reply => {
        if (reply.error) finish(new Error(reply.error));
        else if (reply.done) finish();
        else if (blob && reply.received) {
          onProgress(Math.floor(reply.received * 100 / blob.size));
          send(reply.received).catch(finish);
        } else chunks.push(Uint8Array.from(atob(reply.data), c => c.charCodeAt(0)));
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

  function start(box, format = 'GIF') {
    if (!chrome.runtime?.id) { alert('LoopBox 已更新，请刷新页面。'); return; }
    const player = box.querySelector('video');
    const {gif, url, id} = media(box, player);
    const article = box.closest('article');
    const href = article?.querySelector('time')?.closest('a')?.href || location.href;
    const match = new URL(href).pathname.match(/^\/([\w]+)\/status\/(\d+)/);
    const link = match ? 'https://x.com/' + match[1] + '/status/' + match[2] : '';
    const title = match ? '@' + match[1] + ' · ' + match[2] : 'X ' + (gif ? 'GIF' : '视频') + ' ' + (id || Date.now());
    converter.run({
      player, title, link, format, source:gif ? 'gif' : 'video',
      load:signal => url ? transfer({type:'source', url}, null, signal) : Promise.reject(new Error('请先播放视频，再试一次')),
      save:(meta, blob, progress) => transfer({type:'save', meta}, blob, null, progress),
      openLibrary:() => chrome.runtime.sendMessage({type:'library'})
    });
  }

  function mount(box) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;top:10px;right:10px;z-index:30;pointer-events:auto;width:max-content;height:max-content';
    const shadow = host.attachShadow({mode:'closed'});
    const style = document.createElement('style');
    style.textContent = `
      button{display:flex;align-items:center;gap:6px;color:white;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;
        background:#101016da;border:1px solid #ffffff36;padding:8px 12px;cursor:pointer;
        border-radius:18px;backdrop-filter:blur(10px);box-shadow:0 2px 8px #0002}
      button:hover,button:focus-visible{background:#ff775d;color:#200e0b}
      .actions{display:flex;gap:4px;justify-content:flex-end}
      .more{padding:7px 9px}
      .formats{position:absolute;right:0;top:39px;padding:5px;border:1px solid #ffffff2b;background:#16171cf7;
        border-radius:13px;box-shadow:0 8px 20px #0004;width:162px}
      .formats button{width:100%;border:0;box-shadow:none;justify-content:flex-start;border-radius:9px;background:none;padding:10px}
      .formats button:hover,.formats button:focus-visible{background:#393941;color:white}
      [hidden]{display:none!important}
      b{font:bold 16px/14px sans-serif;transform:translateY(-1px);border-bottom:1.6px solid}
    `;
    const button = document.createElement('button');
    button.type = 'button';
    const icon = document.createElement('b');
    icon.textContent = '↓';
    icon.ariaHidden = 'true';
    const label = document.createElement('span');
    button.append(icon, label);
    const actions = document.createElement('div');
    actions.className = 'actions';
    const more = document.createElement('button');
    more.className = 'more';
    more.type = 'button';
    more.title = more.ariaLabel = '更多保存格式';
    more.textContent = '▾';
    const formats = document.createElement('div');
    formats.className = 'formats';
    function toggle(open) {
      formats.hidden = !open;
      more.setAttribute('aria-expanded', String(open));
    }
    toggle(false);
    more.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      toggle(formats.hidden);
    };
    const original = document.createElement('button');
    const apng = document.createElement('button');
    for (const [choice, format, text] of [[original, 'MP4', '原文件 MP4 · 不转码'], [apng, 'APNG', '全彩动图 APNG']]) {
      choice.type = 'button';
      choice.textContent = text;
      choice.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        toggle(false);
        if (e.isTrusted) start(box, format);
      };
      formats.append(choice);
    }
    actions.append(button, more);
    shadow.append(style, actions, formats);
    shadow.addEventListener('focusout', e => { if (!shadow.contains(e.relatedTarget)) toggle(false); });
    shadow.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !formats.hidden) { toggle(false); more.focus(); }
    });
    for (const name of ['pointerdown','pointerup','mousedown','mouseup','keydown','keyup','dblclick'])
      host.addEventListener(name, e => e.stopPropagation());
    button.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      if (e.isTrusted) start(box);
    };
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.append(host);
    return {host, label, more, original, toggle};
  }

  function scan() {
    if (!chrome.runtime?.id) { observer.disconnect(); return; }
    const found = new Set();
    for (const node of document.querySelectorAll('video,' + thumbs)) {
      const box = node.closest('[data-testid="videoComponent"]') || node.closest(playerBox) || node.parentElement;
      if (!box || box === document.body || found.has(box)) continue;
      const video = box.querySelector('video');
      const {gif, url} = media(box, video);
      if (!video && !url) continue;
      found.add(box);
      let control = buttons.get(box);
      if (!control?.host.isConnected) {
        control = mount(box);
        buttons.set(box, control);
      }
      control.more.hidden = !gif;
      control.original.hidden = !url || !gif || !gifPattern.test(url);
      if (!gif) control.toggle(false);
      control.label.textContent = gif ? '保存 GIF' : '转 GIF';
    }
    for (const [box, control] of buttons) {
      if (!found.has(box)) { control.host.remove(); buttons.delete(box); }
    }
  }

  let timer;
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = 0; scan(); }, 220);
  }
  const selector = 'video,source,' + thumbs;
  const observer = new MutationObserver(records => {
    if (timer) return;
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches(selector)) return schedule();
        continue;
      }
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))) return schedule();
      }
    }
  });
  observer.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['src','poster']});
  document.addEventListener('loadedmetadata', schedule, true);
  scan();
})();
