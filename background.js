importScripts('db.js');

async function openLibrary() {
  const url = chrome.runtime.getURL('library.html');
  const tab = (await chrome.tabs.query({})).find(t => t.url === url);
  if (tab) {
    await chrome.tabs.update(tab.id, {active:true});
    await chrome.windows.update(tab.windowId, {focused:true});
  } else await chrome.tabs.create({url});
}
chrome.action.onClicked.addListener(openLibrary);
chrome.runtime.onMessage.addListener(msg => {
  if (msg.type === 'library') openLibrary();
});

// Chrome ports use JSON. Keep each message small and discard unfinished jobs on disconnect.
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'loopbox' || !port.sender.tab) return;
  const controller = new AbortController();
  const chunks = [];
  let size = 0;
  port.onDisconnect.addListener(() => controller.abort());
  const send = obj => { if (!controller.signal.aborted) port.postMessage(obj); };
  port.onMessage.addListener(async msg => {
    try {
      if (msg.type === 'source') {
        const url = new URL(msg.url);
        if (url.origin !== 'https://video.twimg.com' ||
            !/^\/(tweet_video|ext_tw_video|amplify_video)\/[\w./-]+\.mp4$/i.test(url.pathname))
          throw new Error('无法读取这个视频地址');
        const response = await fetch(url, {
          credentials:'omit', redirect:'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45000)])
        });
        if (!response.ok) throw new Error('视频请求失败 (' + response.status + ')');
        const reader = response.body.getReader();
        let total = 0;
        for (;;) {
          const {value, done} = await reader.read();
          if (done) break;
          total += value.length;
          if (total > 96 * 1024 * 1024) {
            await reader.cancel();
            throw new Error('视频过大，请在网页播放器中打开后再试');
          }
          for (let i = 0; i < value.length; i += 32768)
            send({data:btoa(String.fromCharCode(...value.subarray(i, i + 32768)))});
        }
      } else if (msg.type === 'chunk') {
        const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(msg.data)
          : Uint8Array.from(atob(msg.data), ch => ch.charCodeAt(0));
        size += bytes.length;
        // High-detail 720p clips can exceed 128 MiB. Keep the heap bounded while receiving.
        if (size > 1024 * 1024 * 1024) throw new Error('文件过大，请降低画质或缩短时长');
        chunks.push(new Blob([bytes]));
        send({received:size});
        return;
      } else if (msg.type === 'save') {
        if (!size || !['gif','video'].includes(msg.meta.source)) throw new Error('动图数据无效');
        const type = msg.meta.format === 'APNG' ? 'image/apng' : 'image/gif';
        await library.save(msg.meta, new Blob(chunks, {type}));
      } else return;
      send({done:true});
    } catch (err) {
      send({error:err.message});
    }
  });
});
