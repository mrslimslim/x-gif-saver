// Shared by the X content script and the extension library.
const converter = (() => {
  const presets = {
    small: [360, 8, '小巧 · 360px / 8 fps'],
    normal: [480, 12, '标准 · 480px / 12 fps'],
    high: [640, 15, '高清 · 640px / 15 fps'],
    ultra: [1280, 20, '超清 · 1280px / 20 fps']
  };
  const settings = {quality:'ultra', download:true};
  let busy = false;

  function download(blob, title) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const suffix = blob.type === 'image/apng' ? '.apng' : blob.type === 'video/mp4' ? '.mp4' : '.gif';
    a.download = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 90) + suffix;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function waitFor(video, event, signal, action) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('视频读取超时，请先播放并等待缓冲')), 15000);
      const ready = () => finish();
      const failed = () => finish(new Error('浏览器无法解码此视频，请尝试 H.264 MP4 文件'));
      const cancel = () => finish(signal.reason);
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener(event, ready);
        video.removeEventListener('error', failed);
        signal.removeEventListener('abort', cancel);
        if (error) reject(error);
        else resolve();
      }
      video.addEventListener(event, ready);
      video.addEventListener('error', failed);
      signal.addEventListener('abort', cancel, {once:true});
      try { action?.(); } catch (err) { finish(err); }
    });
  }

  async function seek(video, time, signal) {
    if (video.seeking || Math.abs(video.currentTime - time) > 0.0001)
      await waitFor(video, 'seeked', signal, () => { video.currentTime = time; });
    if (video.readyState < 2) await waitFor(video, video.seeking ? 'seeked' : 'canplay', signal);
  }

  function outputSize(video, quality) {
    const [edge, fps] = presets[quality];
    const scale = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
    return {
      width:Math.max(1, Math.round(video.videoWidth * scale)),
      height:Math.max(1, Math.round(video.videoHeight * scale)),
      fps
    };
  }

  async function encode(video, {start, duration, quality, format}, signal, progress) {
    const {width, height, fps} = outputSize(video, quality);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently:true, alpha:false});
    ctx.imageSmoothingQuality = 'high';
    // Flush completed frames in batches so a long HD clip never needs one growing JS buffer.
    const parts = [];
    const count = Math.max(1, Math.round(duration * fps));
    const apng = format === 'APNG' ? createAPNG(canvas, count) : null;
    const gif = apng ? null : gifenc.GIFEncoder({auto:false});
    gif?.writeHeader();
    const ticks = Math.max(2, Math.round(duration * 100));
    const boundary = n => Math.round(ticks * n / count);
    let cover;
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      if (!video.paused) video.pause();
      await seek(video, start + i * duration / count, signal);
      ctx.drawImage(video, 0, 0, width, height);
      if (!i) {
        const thumb = document.createElement('canvas');
        const ratio = Math.min(1, 480 / Math.max(width, height));
        thumb.width = Math.max(1, Math.round(width * ratio));
        thumb.height = Math.max(1, Math.round(height * ratio));
        const preview = thumb.getContext('2d');
        preview.imageSmoothingQuality = 'high';
        preview.drawImage(canvas, 0, 0, thumb.width, thumb.height);
        cover = thumb.toDataURL('image/webp', 0.86);
      }
      // Round frame boundaries to avoid cumulative timing drift.
      const delay = boundary(i + 1) - boundary(i);
      if (apng) {
        await apng.frame(delay);
      } else {
        const pixels = ctx.getImageData(0, 0, width, height).data;
        const palette = gifenc.quantize(pixels, 256, {format:'rgb444'});
        const indexed = gifenc.applyPalette(pixels, palette, quality === 'ultra' ? 'rgb565' : 'rgb444');
        gif.writeFrame(indexed, width, height, {first:i === 0, palette, repeat:0, delay:delay * 10});
        if (gif.bytesView().length >= 4 * 1024 * 1024) {
          parts.push(new Blob([gif.bytesView()]));
          gif.reset();
        }
      }
      progress(Math.floor(100 * (i + 1) / count));
    }
    gif?.finish();
    return {
      blob:apng ? apng.finish() : new Blob([...parts, gif.bytesView()], {type:'image/gif'}),
      meta:{format, width, height, cover, duration:ticks / 100, frames:count}
    };
  }

  function panel(controller) {
    const host = document.createElement('div');
    const shadow = host.attachShadow({mode:'closed'});
    function el(tag, parent, label, cls) {
      const elem = document.createElement(tag);
      if (label) elem.textContent = label;
      if (cls) elem.className = cls;
      parent.append(elem);
      return elem;
    }
    el('style', shadow, `
      dialog{box-sizing:border-box;color-scheme:dark;width:min(420px,94vw);max-height:90vh;overflow:auto;
        background:#1c1d25;color:#fafaff;border:1px solid #393944;border-radius:22px;padding:24px;
        font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 28px 80px #0007}
      dialog::backdrop{background:#07070eba;backdrop-filter:blur(6px)}
      header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:14px}
      header{font-size:18px;font-weight:650}header span:before{content:"";display:inline-block;background:#ff745a;width:10px;height:10px;border-radius:50%;margin-right:9px;vertical-align:2px}
      footer{justify-content:flex-end;margin-top:20px}button,input,select{font:inherit;color:inherit;border:0}
      button{cursor:pointer;background:#32333e;border-radius:10px;padding:9px 17px;font-weight:600}
      button:hover{filter:brightness(1.12)}button.primary{background:#ff785f;color:#200d08}
      button:disabled{opacity:.5;cursor:wait}header button{font-size:22px;padding:0 8px;color:#afb0bd;background:none}
      canvas{width:100%;height:180px;object-fit:contain;background:#101016;border-radius:12px;margin-top:16px}
      label{color:#bcbcc8;display:block;flex:1;margin-top:14px;font-size:13px}
      input,select{box-sizing:border-box;display:block;width:100%;min-width:0;background:#12131a;
        border-radius:9px;border:1px solid #3b3c47;color:white;padding:9px 10px;margin-top:5px;font-size:14px}
      input[type=range]{padding:0;accent-color:#ff785f;margin:8px 0}
      p{color:#b9bac5;margin:16px 0 0;overflow-wrap:anywhere}
      progress{width:100%;height:10px;accent-color:#ff785f;margin-top:16px}
    `);
    const dialog = el('dialog', shadow);
    const header = el('header', dialog);
    const title = el('span', header, 'LoopBox');
    const close = el('button', header, '×');
    close.ariaLabel = '关闭';
    const main = el('div', dialog);
    const note = el('p', dialog, '正在读取视频…');
    note.setAttribute('role','status');
    const footer = el('footer', dialog);
    const stop = () => {
      if (close.disabled) return;
      controller.abort();
      dialog.close();
      host.remove();
    };
    close.onclick = stop;
    dialog.oncancel = event => { event.preventDefault(); stop(); };
    document.body.append(host);
    dialog.showModal();
    function button(label, action, cls) {
      const btn = el('button', footer, label, cls);
      btn.onclick = action;
      return btn;
    }
    const clear = () => { main.replaceChildren(); footer.replaceChildren(); };
    return {main, note, title, el, stop, clear, button, close};
  }

  function trim(ui, video, prefs, signal, initial, initialFormat) {
    const {el, main, title, note, button} = ui;
    title.textContent = '视频转动图';
    const duration = video.duration;
    const preview = el('canvas', main);
    const factor = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    preview.width = Math.max(1, Math.round(video.videoWidth * factor));
    preview.height = Math.max(1, Math.round(video.videoHeight * factor));
    const paint = () => {
      if (!video.paused) video.pause();
      if (video.readyState >= 2) preview.getContext('2d').drawImage(video, 0, 0, preview.width, preview.height);
    };
    const slider = el('input', main);
    slider.type = 'range';
    slider.ariaLabel = '选择片段起点';
    const row = el('div', main, null, 'row');
    const start = el('input', el('label', row, '起点（秒）'));
    const length = el('input', el('label', row, '时长（最多 20 秒）'));
    const maxStart = Math.max(0, duration - 0.1);
    for (const input of [start, length, slider]) {
      if (input !== slider) input.type = 'number';
      input.step = '0.01';
      input.min = input === length ? '0.01' : '0';
      input.max = input === length ? '20' : String(maxStart);
    }
    start.value = slider.value = Math.min(initial, Math.max(0, duration - 20)).toFixed(2);
    length.value = Math.min(20, duration).toFixed(2);
    const format = el('select', el('label', main, '动图格式'));
    format.add(new Option('GIF · 最多 256 色 / 帧', 'GIF'));
    format.add(new Option('APNG · 采样帧无损全彩', 'APNG'));
    format.value = initialFormat;
    const select = el('select', el('label', main, '画质 · 最长边上限与帧率'));
    for (const [value, opt] of Object.entries(presets)) select.add(new Option(opt[2], value));
    select.value = prefs.quality;
    const dimensions = el('p', main);
    function showSize() {
      const {width, height, fps} = outputSize(video, select.value);
      dimensions.textContent = '输出 ' + width + ' × ' + height + ' · ' + fps + ' 帧/秒' +
        (format.value === 'APNG' ? ' · 文件可能很大' : select.value === 'ultra' ? ' · 文件较大' : '');
    }
    select.onchange = showSize;
    showSize();
    return new Promise((resolve, reject) => {
      const cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, {once:true});
      button('取消', ui.stop);
      const go = button('生成 ' + format.value, () => {
        signal.removeEventListener('abort', cancel);
        video.removeEventListener('seeked', paint);
        resolve({format:format.value, start:+start.value, duration:Math.min(+length.value, duration - +start.value), quality:select.value});
      }, 'primary');
      format.onchange = () => {
        go.textContent = '生成 ' + format.value;
        showSize();
      };
      function update(event) {
        if (event?.target === slider) start.value = slider.value;
        const pos = Number(start.value), seconds = Number(length.value);
        const valid = start.value && pos >= 0 && pos < duration && seconds > 0 && seconds <= 20;
        go.disabled = !valid;
        if (!valid) { note.textContent = '请输入有效起点，时长应大于 0 且不超过 20 秒。'; return; }
        slider.value = String(pos);
        const end = Math.min(pos + seconds, duration);
        note.textContent = '截取 ' + pos.toFixed(2) + ' – ' + end.toFixed(2) + ' 秒 · 全长 ' + duration.toFixed(2) + ' 秒';
        if (event?.target !== length) video.currentTime = pos;
      }
      slider.oninput = start.oninput = length.oninput = update;
      video.addEventListener('seeked', paint, {signal});
      paint();
      update();
    });
  }

  async function run({title, source, link, file, player, load, save, openLibrary, format = 'GIF'}) {
    if (busy) return;
    busy = true;
    const controller = new AbortController();
    const {signal} = controller;
    const ui = panel(controller);
    const before = player && {time:player.currentTime, paused:player.paused, src:player.currentSrc};
    let video, objectURL;
    try {
      if (format === 'MP4') {
        ui.title.textContent = '下载 X 动图原文件';
        const original = await load(signal);
        signal.throwIfAborted();
        if (!original.size) throw new Error('未获取到原文件');
        download(original, title);
        ui.title.textContent = '已请求下载原始 MP4';
        ui.note.textContent = '直接下载 X 提供的文件，未转码。原片不存入动图库。';
        ui.button('完成', ui.stop, 'primary');
        return;
      }
      const prefs = await chrome.storage.local.get(settings);
      if (!Object.hasOwn(presets, prefs.quality)) prefs.quality = settings.quality;
      async function fromFile(blob) {
        video = document.createElement('video');
        video.preload = 'auto';
        video.muted = true;
        objectURL = URL.createObjectURL(blob);
        await waitFor(video, 'loadeddata', signal, () => { video.src = objectURL; });
      }
      signal.throwIfAborted();
      if (file) await fromFile(file);
      else {
        let needCopy = source === 'gif' || !player;
        if (player && !needCopy) {
          if (player.readyState < 2) await waitFor(player, player.seeking ? 'seeked' : 'canplay', signal);
          const test = document.createElement('canvas').getContext('2d');
          test.drawImage(player, 0, 0, 1, 1);
          try { test.getImageData(0, 0, 1, 1); } catch { needCopy = true; }
        }
        if (needCopy) {
          try { await fromFile(await load(signal)); }
          catch (err) {
            if (!player || signal.aborted || source !== 'gif') throw err;
            video = player;
          }
        } else video = player;
        if (video === player) {
          video.pause();
          if (video.readyState < 2) await waitFor(video, video.seeking ? 'seeked' : 'canplay', signal);
        }
      }
      signal.throwIfAborted();
      if (!Number.isFinite(video.duration) || !video.duration) throw new Error('暂不支持直播或时长未知的视频');
      const clip = source === 'gif' && video.duration <= 20
        ? {format, start:0, duration:video.duration, quality:prefs.quality}
        : await trim(ui, video, prefs, signal, before?.time || 0, format);
      ui.clear();
      ui.title.textContent = '正在生成 ' + clip.format;
      ui.note.textContent = '请保持当前标签页打开';
      const bar = ui.el('progress', ui.main);
      bar.max = 100;
      ui.button('取消', ui.stop);
      const result = await encode(video, clip, signal, percent => {
        bar.value = percent;
        ui.title.textContent = '正在生成 ' + clip.format + ' · ' + percent + '%';
      });
      signal.throwIfAborted();
      ui.clear();
      ui.close.disabled = true;
      ui.note.textContent = '正在保存到动图库…';
      ui.title.textContent = '生成完成';
      const {blob, meta} = result;
      try {
        await save({...meta, source, link, title}, blob, percent => {
          ui.note.textContent = '正在保存到动图库 · ' + percent + '%';
        });
        ui.title.textContent = '已存入动图库';
        ui.note.textContent = [meta.width + ' × ' + meta.height, meta.duration + ' 秒', (blob.size / 1048576).toFixed(2) + ' MB'].join('  ·  ');
      } catch (err) {
        ui.note.textContent = '未能写入动图库，请直接下载。' + err.message;
      }
      ui.close.disabled = false;
      if (prefs.download) download(blob, title);
      if (openLibrary) ui.button('动图库', () => { ui.stop(); openLibrary(); });
      else ui.button('完成', ui.stop);
      ui.button(prefs.download ? '再次下载' : '下载 ' + clip.format, () => download(blob, title), 'primary');
    } catch (err) {
      if (!signal.aborted) {
        ui.clear();
        ui.title.textContent = format === 'MP4' ? '无法下载原文件' : '无法生成动图';
        ui.note.textContent = err.name === 'SecurityError' ? '播放器不允许读取画面。可以在动图库中选择本地视频转换。' : err.message;
        ui.button('关闭', ui.stop);
      }
    } finally {
      ui.close.disabled = false;
      if (objectURL) URL.revokeObjectURL(objectURL);
      if (player && video === player && player.isConnected && before.src === player.currentSrc) {
        try {
          if (player.currentTime !== before.time) player.currentTime = before.time;
          if (!before.paused) player.play().catch(() => {});
        } catch {}
      }
      busy = false;
    }
  }
  return {run, settings, presets, download};
})();
