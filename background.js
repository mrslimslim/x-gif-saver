importScripts('db.js', 'media.js');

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
        if (!mediaSource.kind(msg.url)) throw new Error('无法读取这个媒体地址');
        const response = await fetch(msg.url, {
          credentials:'omit', redirect:'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45000)])
        });
        if (response.status !== 200 || !response.body) throw new Error('未取得完整文件 (' + response.status + ')');
        const maxSize = 96 * 1024 * 1024;
        const tooLarge = '文件超过 96 MiB，无法下载';
        if (Number(response.headers.get('content-length')) > maxSize) {
          await response.body.cancel();
          throw new Error(tooLarge);
        }
        const reader = response.body.getReader();
        let total = 0;
        for (;;) {
          const {value, done} = await reader.read();
          if (done) break;
          total += value.length;
          if (total > maxSize) {
            await reader.cancel();
            throw new Error(tooLarge);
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
