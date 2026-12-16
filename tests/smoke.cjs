// Run with Node, Playwright, Chrome for Testing, ffmpeg and ffprobe.
const {chromium} = require('playwright');
const {execFileSync: run} = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loopbox-'));
const file = name => path.join(tmp, name);

function fixture(name, seconds, flags) {
  run('ffmpeg', ['-loglevel','error','-f','lavfi','-i','testsrc2=s=640x360:r=24:duration=' + seconds,
    '-c:v','libx264','-g','48','-pix_fmt','yuv420p','-movflags',flags,file(name)]);
}

async function checkGif(page, trigger, seconds) {
  const [saved] = await Promise.all([page.waitForEvent('download', {timeout:90000}), trigger()]);
  const result = await saved.path();
  const data = fs.readFileSync(result);
  assert.equal(data.subarray(0,6).toString(),'GIF89a');
  assert(data.includes(Buffer.from('NETSCAPE2.0\x03\x01\x00\x00')));
  const probe = JSON.parse(run('ffprobe', ['-v','error','-show_entries','stream=duration,nb_frames','-of','json',result]));
  assert.equal(+probe.streams[0].duration, seconds);
  assert.equal(+probe.streams[0].nb_frames, seconds * 12);
  console.log('OK', saved.suggestedFilename(), seconds, 's');
}

async function test() {
  fixture('gif.mp4', 2, '+faststart');
  fixture('twenty.mp4', 20, '+faststart');
  fixture('stream.mp4', 24, 'frag_keyframe+empty_moov+default_base_moof');
  const context = await chromium.launchPersistentContext('', {
    executablePath:process.env.CHROME_PATH || chromium.executablePath(), headless:true,
    args:['--disable-extensions-except=' + root, '--load-extension=' + root],
    viewport:{width:1440,height:920}, acceptDownloads:true
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const url = new URL('library.html',worker.url()).href;
    const page = context.pages()[0];
    page.setDefaultTimeout(10000);
    const cdp = await context.newCDPSession(page);
    // Buttons live in an isolated, closed shadow tree on X.
    async function press(label) {
      function find(node) {
        if (node.nodeName === 'BUTTON' && JSON.stringify(node.children || []).includes(label)) return node;
        for (const child of [...node.shadowRoots || [], ...node.children || []]) {
          const hit = find(child);
          if (hit) return hit;
        }
      }
      for (let i = 0; i < 100; i++) {
        const tree = await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
        const node = find(tree.root);
        if (node) {
          const {model} = await cdp.send('DOM.getBoxModel',{nodeId:node.nodeId});
          const [x,y,,,x2,y2] = model.border;
          await page.mouse.click((x+x2)/2, (y+y2)/2);
          return;
        }
        await page.waitForTimeout(100);
      }
      console.error(await cdp.send('Accessibility.getFullAXTree').then(tree => tree.nodes.map(n => n.name?.value).filter(Boolean)));
      throw Error('Missing button ' + label);
    }
    await context.route('https://video.twimg.com/**',route => route.fulfill({path:file('gif.mp4'),contentType:'video/mp4'}));
    await context.route('https://pbs.twimg.com/**',route => route.abort());
    await context.route('https://x.com/**',route => route.fulfill({
      contentType:'text/html', body:'<body><article><a href="/sample/status/123"><time>demo</time></a></article>'
    }));
    await page.goto('https://x.com/home');
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.dataset.testid = 'videoPlayer';
      box.style.cssText = 'position:relative;width:640px';
      const player = document.createElement('video');
      player.width = 640;
      player.controls = true;
      player.muted = true;
      player.poster = 'https://pbs.twimg.com/tweet_video_thumb/demo.jpg';
      box.append(player);
      document.querySelector('article').append(box);
    });
    await checkGif(page, () => press('保存 GIF'), 2);
    await press('×');
    // Use a MediaSource object URL, with no fetchable address on the player.
    await page.evaluate(async data => {
      const v = document.querySelector('video');
      v.removeAttribute('poster');
      const m = new MediaSource();
      v.src = URL.createObjectURL(m);
      await new Promise(resolve => m.addEventListener('sourceopen', resolve));
      const b = m.addSourceBuffer('video/mp4; codecs="avc1.64001e"');
      b.appendBuffer(Uint8Array.from(atob(data), c => c.charCodeAt(0)));
      await new Promise(resolve => { b.onupdateend = resolve; });
      m.endOfStream();
      v.currentTime = 3.125;
      await new Promise(resolve => { v.onseeked = resolve; });
    },fs.readFileSync(file('stream.mp4')).toString('base64'));
    await press('转 GIF');
    await press('取消');
    await page.waitForFunction(() => document.querySelector('video').currentTime === 3.125);
    await press('转 GIF');
    await checkGif(page, () => press('生成 GIF'), 20);
    await page.waitForFunction(() => document.querySelector('video').currentTime === 3.125);
    await page.goto(url);
    await page.locator('#file').setInputFiles(file('twenty.mp4'));
    await checkGif(page, () => press('生成 GIF'), 20);
    await press('完成');
    assert.equal(await page.locator('article').count(),3);
    await page.click('[data-view="local"]');
    await page.click('.like');
    await page.waitForSelector('.liked');
    await page.click('[data-view="favorite"]');
    await page.click('#list');
    await page.click('.name');
    await page.fill('#rename','测试');
    await page.press('#rename','Enter');
    await page.locator('.name',{hasText:'测试'}).waitFor();
    await page.click('#preview .close');
    await page.reload();
    await page.waitForSelector('.liked');
    await page.fill('[type=search]','nothing');
    assert.equal(await page.locator('article').count(),0);
    await page.fill('[type=search]','测试');
    assert.equal(await page.locator('article').count(),1);
    await page.click('.poster');
    await page.click('#delete');
    await page.click('#remove');
    await page.locator('article').waitFor({state:'detached'});
    await page.fill('[type=search]','');
    assert.equal(await page.locator('article').count(),2);
    console.log('OK library');
  } finally {
    await context.close();
  }
}
test().catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => fs.rmSync(tmp,{recursive:true,force:true}));
