const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const paths = {
  stack:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  heart:'M20.84 4.8a5.6 5.6 0 0 0-7.92 0L12 5.72l-.92-.92a5.6 5.6 0 0 0-7.92 7.92L12 21.3l8.84-8.58a5.6 5.6 0 0 0 0-7.92Z',
  gif:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Z M9 9H7q-1.5 0-1.5 2v2q0 2 1.5 2h2v-3H8 M12 9v6 M15 15V9h3.5 M15 12h2.5',
  film:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z M10 9l5 3-5 3Z',
  folder:'M2.5 7v11q0 2 2 2h15q2 0 2-2V9q0-2-2-2h-8l-2-3h-5q-2 0-2 2Z',
  drive:'M2 14l3-9h14l3 9 M4 13h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2v-3q0-2 2-2Z M6 16.5h.1 M10 16.5h.1',
  gear:'M10 2h4l.8 2.5 2.2 1.2 2.6-.5 2 3.6-1.8 2v2.4l1.8 2-2 3.6-2.6-.5-2.2 1.2L14 22h-4l-.8-2.5L7 18.3l-2.6.5-2-3.6 1.8-2v-2.4l-1.8-2 2-3.6 2.6.5 2.2-1.2Z M15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  plus:'M12 5v14M5 12h14',close:'M6 6l12 12M18 6 6 18',
  x:'M3 3h5.5L21 21h-5.5z M3 21l7.4-8.5M13.6 11l7-8',
  external:'M5 19 19 5M6 5h13v13',down:'M6 9l6 6 6-6',
  sort:'M9 6h12M9 11h9M9 16h6M4 4v16M1 17l3 3 3-3',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  upload:'M4 14v4q0 2 2 2h12q2 0 2-2v-4M12 15V3M7 8l5-5 5 5',
  download:'M4 15v3q0 2 2 2h12q2 0 2-2v-3M12 3v12M7 10l5 5 5-5',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7'
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
  for (const [key, value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'}))
    svg.setAttribute(key,value);
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
$$('i[data-icon]').forEach(i => i.append(icon(i.dataset.icon)));
const labels = {all:'全部动图',favorite:'我的收藏',gif:'X 动图',video:'X 视频',local:'本地视频'};
const search = $('.search input');
const prefs = {...converter.settings, showBanner:true, view:'grid', sort:'new'};
const sizeText = n => n && n < 1048576 ? Math.ceil(n/1024) + ' KB' : (n/1048576).toLocaleString('zh-CN',{maximumFractionDigits:2}) + ' MB';
let items = [], current = 'all', selected, timer, revision = 0;
function notice(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  timer = setTimeout(() => { $('#toast').hidden = true; }, 3500);
}
window.addEventListener('unhandledrejection', e => notice('操作失败，请重试。' + e.reason.message));
function action(parent, name, title, fn) {
  const btn = document.createElement('button');
  btn.className = 'icon';
  btn.ariaLabel = btn.title = title;
  btn.append(icon(name));
  btn.onclick = fn;
  parent.append(btn);
  return btn;
}
async function read(item) {
  const blob = await library.file(item.id);
  if (!blob) { notice('此动图已移除'); await refresh(); }
  return blob;
}
async function preview(item) {
  const blob = await read(item);
  if (!blob || $('#preview').open) return;
  selected = {...item,blob};
  $('#animated').src = URL.createObjectURL(blob);
  $('#rename').value = item.title;
  $('#save span').textContent = '下载 ' + (item.format || 'GIF');
  $('#info').textContent = [labels[item.source],item.width+' × '+item.height,item.duration+' 秒',sizeText(item.size),new Date(item.created).toLocaleString('zh-CN')].join('  ·  ');
  $('#source').hidden = !/^https:\/\/x\.com\/\w+\/status\/\d+$/.test(item.link);
  if (!$('#source').hidden) $('#source').href = item.link;
  $('#preview').showModal();
}
function card(item) {
  const root = document.createElement('article');
  root.className = 'card';
  const poster = document.createElement('button');
  poster.className = 'poster';
  poster.ariaLabel = '预览 ' + item.title;
  const cover = new Image();
  cover.loading = 'lazy';
  cover.alt = '';
  cover.src = item.cover;
  const time = document.createElement('span');
  time.textContent = item.duration + ' s';
  poster.append(cover, time);
  const details = document.createElement('div');
  details.className = 'details';
  const caption = document.createElement('div');
  const name = document.createElement('button');
  name.className = 'name';
  name.textContent = name.title = item.title;
  name.onclick = poster.onclick = () => preview(item);
  const summary = document.createElement('p');
  summary.textContent = [labels[item.source], item.format || 'GIF', sizeText(item.size)].join('  ·  ');
  caption.append(name,summary);
  details.append(caption);
  const like = action(details,'heart',item.favorite ? '取消收藏' : '收藏',async () => {
    await library.update(item.id,{favorite:!item.favorite});
    await refresh();
  });
  like.classList.add('like');
  like.classList.toggle('liked',item.favorite);
  like.setAttribute('aria-pressed',item.favorite);
  action(details,'download','下载 ' + (item.format || 'GIF'),async () => {
    const blob = await read(item);
    if (blob) converter.download(blob,item.title);
  });
  root.append(poster,details);
  return root;
}
function render() {
  const match = view => item => view === 'all' || (view === 'favorite' ? item.favorite : item.source === view);
  const query = search.value.toLowerCase().trim();
  const shown = items.filter(match(current)).filter(item => item.title.toLowerCase().includes(query));
  const order = {
    new:(a,b) => b.created - a.created,
    old:(a,b) => a.created - b.created,
    size:(a,b) => b.size - a.size,
    name:(a,b) => a.title.localeCompare(b.title,'zh-CN')
  };
  shown.sort(order[prefs.sort]);
  $$('nav button').forEach(button => {
    const view = button.dataset.view;
    button.classList.toggle('active',current === view);
    button.title = button.ariaLabel = labels[view];
    button.querySelector('small').textContent = items.filter(match(view)).length;
  });
  $('#size').textContent = '已使用 ' + sizeText(items.reduce((total,i) => total+i.size,0));
  $('#banner').hidden = !prefs.showBanner || current !== 'all' || Boolean(query);
  $('.toolbar h3').textContent = query ? '搜索结果' : labels[current];
  $('#count').textContent = shown.length;
  $('#sort').value = prefs.sort;
  for (const type of ['grid','list']) {
    const button = $('#' + type);
    button.classList.toggle('active',prefs.view === type);
    button.setAttribute('aria-pressed',prefs.view === type);
  }
  $('#items').className = prefs.view;
  $('#items').replaceChildren(...shown.map(card));
  $('#empty').hidden = Boolean(shown.length);
  $('#empty h4').textContent = query ? '没有匹配的动图' : current === 'favorite' ? '还没有收藏，点击动图上的爱心即可收藏' : '还没有保存的动图';
  $('#empty p').hidden = Boolean(query) || current === 'favorite' || current === 'gif' || current === 'video';
  if (!query && !shown.length && ['gif','video'].includes(current))
    $('#empty h4').textContent = '在 X 帖子上点击「' + (current === 'gif' ? '保存 GIF' : '转 GIF') + '」开始收藏';
}
async function refresh() {
  const version = ++revision;
  const data = await library.list();
  if (version === revision) { items = data; render(); }
}
function configure(change) {
  Object.assign(prefs,change);
  render();
  return chrome.storage.local.set(change);
}
function importVideo(file) {
  if (!file || document.querySelector('dialog[open]')) return;
  if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) return notice('请选择视频文件');
  converter.run({
    title:file.name.replace(/\.[^.]+$/, '').slice(0,90) || '本地视频', source:'local', link:'', file,
    save:async (meta,blob) => {
      await library.save(meta,blob);
      current = 'all';
      search.value = '';
      await refresh();
    }
  });
}
$('#import').onclick = $('#choose').onclick = () => $('#file').click();
$('#file').onchange = e => { importVideo(e.target.files[0]); e.target.value = ''; };
document.ondragover = event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  $('#drop').hidden = false;
};
document.ondragleave = event => { if (!event.relatedTarget) $('#drop').hidden = true; };
document.ondrop = event => {
  event.preventDefault();
  $('#drop').hidden = true;
  importVideo(event.dataTransfer.files[0]);
};
search.oninput = render;
document.onkeydown = event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault(); search.select(); search.focus();
  }
};
if (!navigator.platform.includes('Mac')) $('kbd').textContent = 'Ctrl K';
$$('nav button').forEach(btn => btn.onclick = () => {
  current = btn.dataset.view;
  search.value = '';
  render();
});
$('#sort').onchange = event => configure({sort:event.target.value});
for (const view of ['grid','list']) $('#' + view).onclick = () => configure({view});
$('#dismiss').onclick = () => configure({showBanner:false});
$$('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
for (const [key, preset] of Object.entries(converter.presets)) $('#quality').add(new Option(preset[2],key));
$('#settingsBtn').title = $('#settingsBtn').ariaLabel = '偏好设置';
$('#settingsBtn').onclick = () => {
  $('#quality').value = prefs.quality;
  $('#download').checked = prefs.download;
  $('#showBanner').checked = prefs.showBanner;
  $('#settings').showModal();
};
$('#apply').onclick = async () => {
  await configure({quality:$('#quality').value,download:$('#download').checked,showBanner:$('#showBanner').checked});
  $('#settings').close();
  notice('偏好设置已保存');
};
$('#rename').onkeydown = event => { if (event.key === 'Enter') event.target.blur(); };
$('#rename').onchange = async event => {
  const title = event.target.value.trim();
  if (!title) { event.target.value = selected.title; return; }
  selected.title = title;
  await library.update(selected.id,{title});
  await refresh();
};
$('#save').onclick = () => converter.download(selected.blob,selected.title);
$('#preview').onclose = () => {
  URL.revokeObjectURL($('#animated').src);
  $('#animated').removeAttribute('src');
  selected = null;
};
$('#delete').onclick = () => $('#confirm').showModal();
$('#remove').onclick = async () => {
  await library.remove(selected.id);
  $('#confirm').close();
  $('#preview').close();
  await refresh();
  notice('动图已删除');
};
chrome.runtime.onMessage.addListener(msg => { if (msg.type === 'changed') refresh(); });
chrome.storage.onChanged.addListener(changes => {
  for (const key of Object.keys(changes)) if (key in prefs) prefs[key] = changes[key].newValue;
  render();
});
chrome.storage.local.get(prefs).then(values => { Object.assign(prefs,values); return refresh(); });
