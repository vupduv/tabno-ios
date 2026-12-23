#!/usr/bin/env node
// Does m.youtube.com still have what Web/car.js holds on to? Opens the real site in Chrome, as an
// iPhone in the car's window, with the real car.js, and uses it like a driver does.
//
//   node ci/youtube-check.mjs [--car path/to/car.js] [--out folder for the pictures]
//
// Every item ends as ĐẠT, HỎNG or KHÔNG KIỂM ĐƯỢC. A robot check, a cookie page or a video that does
// not play says nothing about the site's layout: that is KHÔNG KIỂM ĐƯỢC, never HỎNG. HỎNG takes two
// runs without a pass, and only HỎNG makes the exit code 1. Chrome is not the iPhone's
// WebKit: this finds YouTube's changes, not WebKit's bugs. Runs on the WSL machine with Windows' Chrome,
// and every week on GitHub (.github/workflows/youtube-check.yml).
//
// Needs Node 22 or later and Chrome (CHROME=path if it is not found; CDP_PORT, 9366).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const here = import.meta.dirname;
const { values: opt } = parseArgs({ options: {
  car: { type: 'string', default: path.join(here, '../Web/car.js') },
  out: { type: 'string', default: 'youtube-check' },
} });
const PORT = +(process.env.CDP_PORT ?? 9366);
const SITE = 'https://m.youtube.com';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';
const OPEN = 300, TYPING = 176, WIDE = 380; // the test car: page height without and with the keyboard
const LOAD = 40000; // ms for a page: several load at once
const LOW = [444, 245]; // an 800x480 car, after the app's zoom

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- Chrome

async function startChrome() {
  const windows = ['/mnt/c/Program Files/Google/Chrome/Application/chrome.exe', '/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe'];
  const bin = process.env.CHROME ?? [...windows, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
  if (!bin) throw new Error('Không thấy Chrome: đặt CHROME=đường dẫn');
  if (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false))
    throw new Error(`Cổng ${PORT} đang có Chrome khác: đặt CDP_PORT`);
  // From WSL Chrome runs on Windows, where a Linux folder will not do for the profile.
  const profile = bin.endsWith('.exe') ? `C:\\Windows\\Temp\\tabno-youtube-check-${process.pid}` : fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-check-'));
  spawn(bin, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    // Three tabs at work at once: none is to be slowed down as a hidden one.
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    'about:blank'], { stdio: 'ignore' }).unref();
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    const v = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r => r.json(), () => null);
    if (v) return v.webSocketDebuggerUrl;
  }
  throw new Error('Chrome không mở cổng điều khiển');
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = m => {
    const r = JSON.parse(m.data);
    waiting.get(r.id)?.(r);
    waiting.delete(r.id);
  };
  return (method, params = {}, sessionId) => new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error(`${method}: Chrome không trả lời`)), 20000);
    waiting.set(++id, r => {
      clearTimeout(timer);
      r.error ? no(new Error(`${method}: ${r.error.message}`)) : ok(r.result);
    });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

/** A tab with cookies of its own, an iPhone to YouTube, with car.js and an app that notes its messages. */
async function openTab(browser) {
  const { browserContextId } = await browser('Target.createBrowserContext');
  const { targetId } = await browser('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await browser('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser(method, params, sessionId);
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await send('Page.enable');
  await size(WIDE, OPEN);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: UA, platform: 'iPhone', acceptLanguage: 'vi-VN' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (window === top) {
    window.__msgs = [];
    window.webkit = { messageHandlers: { tabno: { postMessage: m => __msgs.push(m) } } };
    ${fs.readFileSync(opt.car, 'utf8')}
    // Without car.js too, YouTube stops a visitor's video in this Chrome seconds after its start (state 5,
    // the player empty) and plays on when asked: press play, as a driver would.
    setInterval(() => { const p = document.querySelector('#movie_player'); if (p?.getPlayerState?.() === 5) p.playVideo(); }, 300);
  }` });
  // Undefined while a page is being replaced by the next.
  const ev = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).catch(() => null);
    return r?.result?.value;
  };
  const until = async (expression, ms = 8000) => {
    for (const end = Date.now() + ms; ;) {
      const v = await ev(expression);
      if (v || Date.now() > end) return v;
      await sleep(150);
    }
  };
  const touch = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await sleep(60);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  return {
    size, ev, until,
    touch,
    /** A finger on the middle of the element the expression gives. */
    tap: async element => {
      const p = await ev(`(() => { const e = ${element}; e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await touch(p.x, p.y);
    },
    go: url => send('Page.navigate', { url }),
    shot: async name => {
      const r = await send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
      if (r) fs.writeFileSync(path.join(opt.out, `${name}.png`), Buffer.from(r.data, 'base64'));
    },
    close: () => browser('Target.disposeBrowserContext', { browserContextId }).catch(() => {}),
  };
}

// ---------------------------------------------------------------- results

const PASS = 'ĐẠT', FAIL = 'HỎNG', UNKNOWN = 'KHÔNG KIỂM ĐƯỢC';
class Unknown extends Error {}

/** One run's results. An item that needs an earlier one that did not pass is not its own failure. */
class Run {
  results = new Map();
  constructor(tab) { this.tab = tab; }

  /** test: a truthy value or [value, detail] passes, falsy fails, Unknown thrown is neither. */
  async check(name, test, needs = []) {
    let state, detail = '';
    const missing = needs.find(n => this.results.get(n)?.state !== PASS);
    if (missing) [state, detail] = [UNKNOWN, `cần "${missing}" trước`];
    else {
      try {
        const r = await test();
        const [ok, note] = Array.isArray(r) ? r : [r, ''];
        [state, detail] = [ok ? PASS : FAIL, note];
      } catch (error) {
        [state, detail] = [UNKNOWN, error.message];
      }
      if (state === FAIL) {
        // The page may have turned into something else meanwhile.
        const why = await blocked(this.tab);
        if (why) [state, detail] = [UNKNOWN, why];
      }
    }
    this.results.set(name, { state, detail });
    return state === PASS;
  }
}

/** Why the page on screen says nothing about YouTube's layout; empty if it does. */
async function blocked(tab) {
  const page = await tab.ev(`({ url: location.href, text: (document.body?.innerText ?? '').slice(0, 3000),
    consent: !!document.querySelector('ytm-consent-bump-v2-renderer,form[action*="consent."]') })`);
  if (!page) return 'trang không trả lời';
  if (page.url.startsWith('chrome-error:') || page.url === 'about:blank') return 'không tải được trang (mạng)';
  if (/^https:\/\/consent\./.test(page.url) || page.consent) return 'YouTube hỏi đồng ý cookie';
  if (/google\.com\/sorry/.test(page.url) || /unusual traffic|lưu lượng truy cập bất thường/i.test(page.text)) return 'Google chặn máy này';
  return '';
}

/** Opens a page and waits for YouTube's top bar, which every flow starts from. */
async function openPage(run, url, name) {
  const { tab } = run;
  await tab.go(url);
  await sleep(1000);
  if (await tab.ev(`location.protocol === 'chrome-error:'`)) await tab.go(url); // the network, for a moment
  return run.check(name, async () => {
    if (await tab.until(`location.href !== 'about:blank' && !!document.querySelector('ytm-mobile-topbar-renderer ytm-home-logo') && !!window.__tabno`, LOAD)) return true;
    // Only a page that is all there can lack something.
    if (!await tab.ev(`document.readyState === 'complete' && document.body.innerText.trim().length > 100`)) throw new Unknown('trang chưa tải xong');
    return [false, 'không còn ytm-mobile-topbar-renderer ytm-home-logo'];
  });
}

// ---------------------------------------------------------------- what is checked

const BOX = `document.querySelector('input[name="search_query"]')`;
const call = (tab, c) => tab.ev(`void __tabno.${c}`);

/** car.js opened YouTube's search box and asked the app for its keyboard. */
async function searchOpens(tab) {
  await tab.ev('void (__msgs.length = 0)');
  await call(tab, 'search()');
  // (search() goes to the home page when it finds no way in: that is no pass.)
  const at = await tab.ev('location.pathname');
  const ok = await tab.until(`${BOX}?.getBoundingClientRect().width > 0 && __msgs.some(m => m.type === 'keyboard' && m.open && m.kind === 'search') && location.pathname`, 5000);
  return [ok === at, ok === at ? '' : 'ô tìm không mở'];
}

/** What the page last told the app: { mode, playing, captions, qualities, ... } */
const STATE = `(__msgs.filter(m => m.type === 'state').at(-1) ?? {})`;
const HTML = 'document.documentElement.classList';
/** An element's place as [left, top, width, height], nothing without the element. */
const at = selector => `(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
  return r && [r.left, r.top, r.width, r.height].map(Math.round); })()`;
const near = (a, b) => !!a && a.every((n, i) => Math.abs(n - b[i]) <= 2);

/** The film itself, not an advertisement before it. */
async function plays(tab) {
  const state = `document.querySelector('#movie_player')?.getPlayerState?.()`, ad = `!!document.querySelector('#movie_player.ad-showing')`;
  if (await tab.until(`${state} === 1 && !${ad}`, 20000)) return;
  throw new Unknown(await tab.ev(ad) ? 'đang chạy quảng cáo' : `video không phát ở đây (trạng thái ${await tab.ev(state) ?? 'không rõ'})`);
}

/** Waits for a part of the watch page that YouTube loads after the video. */
async function comes(tab, expression) {
  if (await tab.until(expression, LOAD)) return true;
  if (!await tab.ev(`!!document.querySelector('ytm-single-column-watch-next-results-renderer')?.children.length`)) throw new Unknown('phần dưới video chưa tải xong');
  return false;
}

/** The picture has the whole window, and nothing of YouTube's page shows. */
async function pictureFills(tab) {
  // On a slow line the player comes long after the page. Without any video there is nothing to say about it.
  if (!await tab.until(`!!document.querySelector('#movie_player video')`, LOAD) && !await tab.ev(`!!document.querySelector('video')`))
    throw new Unknown('trình phát chưa tải xong');
  await tab.until(`${HTML}.contains('tabno-video') && ${STATE}.mode === 'video'`);
  const full = [0, 0, WIDE, OPEN], parts = ['#player-container-id', '#movie_player', '#movie_player video.html5-main-video'];
  // (YouTube may be laying the player out still.)
  await tab.until(`${JSON.stringify(parts)}.every(s => Math.abs((document.querySelector(s)?.getBoundingClientRect().height ?? 0) - ${OPEN}) <= 2)`, 5000);
  for (const part of parts) {
    const r = await tab.ev(at(part));
    if (!near(r, full)) return [false, `${part}: ${r ? r.join(',') : 'không còn'}, cần ${full}`];
  }
  const r = await tab.ev(`({ mode: ${STATE}.mode, page: getComputedStyle(document.querySelector('ytm-app')).visibility,
    top: !!document.elementFromPoint(${WIDE / 2}, ${OPEN / 2})?.closest('#player-container-id') })`);
  if (!r) return [false, 'không còn ytm-app'];
  return [r.mode === 'video' && r.page === 'hidden' && r.top,
    `${full.slice(2).join('x')}, chế độ "${r.mode}"${r.page === 'hidden' ? '' : ', trang YouTube còn hiện'}${r.top ? '' : ', có thứ khác đè lên hình'}`];
}

async function flowSearch(run) {
  const { tab } = run;
  if (!await openPage(run, SITE + '/', 'Mở trang chủ')) return;
  const home = ['Mở trang chủ'];
  await run.check('Tab dưới đã ẩn', async () => {
    const TABS = `(() => { const bar = document.querySelector('ytm-pivot-bar-renderer'), app = document.querySelector('ytm-app');
      return bar && app && { seen: getComputedStyle(bar).visibility, room: getComputedStyle(app).paddingBottom,
        tabs: !!bar.querySelector('.pivot-w2w') && !!bar.querySelector('.pivot-you') }; })()`;
    await tab.until(`${TABS}?.tabs`); // drawn after the bar itself
    const r = await tab.ev(TABS);
    if (!r) return [false, 'không còn ytm-pivot-bar-renderer hoặc ytm-app'];
    return [r.seen === 'hidden' && r.room === '0px' && r.tabs, `${r.seen}, chừa ${r.room}, ${r.tabs ? 'đủ tab' : 'thiếu tab Trang chủ hoặc Bạn'}`];
  }, home);

  const opened = 'Tìm kiếm ở trang chủ';
  await run.check(opened, () => searchOpens(tab), home);
  await tab.size(WIDE, TYPING);
  await run.check('Gõ chữ (insert)', async () => {
    for (const c of 'lofi chilx') await call(tab, `insert(${JSON.stringify(c)})`);
    const v = await tab.ev(`${BOX}?.value`);
    return [v === 'lofi chilx', `ô tìm: ${v}`];
  }, [opened]);
  await run.check('Xoá chữ (backspace)', async () => {
    await call(tab, 'backspace()');
    await call(tab, 'insert("l")');
    const v = await tab.ev(`${BOX}?.value`);
    return [v === 'lofi chill', `ô tìm: ${v}`];
  }, ['Gõ chữ (insert)']);
  await run.check('Có gợi ý', async () => {
    const n = await tab.until(`[...document.querySelectorAll('.ytSuggestionComponentMweb .ytSuggestionComponentText')].filter(e => e.getBoundingClientRect().height >= 40).length`, 15000);
    return [n > 0, `${n ?? 0} gợi ý`];
  }, ['Gõ chữ (insert)']);
  await tab.shot('go-chu');
  await run.check('Nút Tìm (submit)', async () => {
    await call(tab, 'submit()');
    const ok = await tab.until(`location.pathname === '/results' && new URLSearchParams(location.search).get('search_query') === 'lofi chill'
      && !!document.querySelector('ytm-mobile-topbar-renderer .search-bar-text')`, LOAD);
    return [ok, ok ? '' : await tab.ev('location.pathname')];
  }, ['Xoá chữ (backspace)']);
  await tab.size(WIDE, OPEN);

  // On a page of its own if the way there is broken: one break, one HỎNG.
  if (run.results.get('Nút Tìm (submit)').state !== PASS) await tab.go(`${SITE}/results?search_query=lofi`);
  await tab.until(`location.pathname === '/results' && !!document.querySelector('ytm-mobile-topbar-renderer ytm-home-logo') && !!window.__tabno`, LOAD);
  // Search mode opened before the page has loaded gets no history entry of its own, and leaving it goes
  // one page too far back.
  await tab.until(`document.readyState === 'complete'`, LOAD);
  await sleep(500);
  await run.check('Tìm kiếm ở trang kết quả', () => searchOpens(tab), home);
  await tab.shot('ket-qua');
  await sleep(1000); // a driver has to put the keyboard away first
  await run.check('Nút Bạn', async () => {
    await call(tab, 'you()');
    return [await tab.until(`/^\\/feed\\/(you|library)/.test(location.pathname)`), await tab.ev('location.pathname')];
  }, home);
  await run.check('Nút Trang chủ', async () => {
    await call(tab, 'home()');
    return [await tab.until(`location.pathname === '/'`), await tab.ev('location.pathname')];
  }, ['Nút Bạn']);
}

async function flowWatch(run) {
  const { tab } = run;
  // (Blender's films carry no advertising, which has a player of its own without the next button.)
  // As a driver gets there, with a tap: after a plain load of /watch YouTube leaves out the player's
  // buttons until the picture is touched.
  if (!await openPage(run, `${SITE}/results?search_query=big+buck+bunny+blender`, 'Mở trang kết quả')) return;
  const page = ['Chạm mở một video'];
  const opened = await run.check(page[0], async () => {
    const LINK = `[...document.querySelectorAll('ytm-app a[href*="/watch?v="]')].find(a => a.getBoundingClientRect().width > 150 && a.getBoundingClientRect().height > 80)`;
    if (!await tab.until(`!!${LINK}`, 10000)) return [false, 'không thấy video nào trong kết quả'];
    let ok = false;
    for (let i = 0; i < 2 && !ok; i++) { // the list may still have moved under the first
      await sleep(500);
      if (await tab.ev(`!!${LINK}`)) await tab.tap(LINK);
      ok = await tab.until(`location.pathname === '/watch'`);
    }
    return [ok, await tab.ev('location.pathname')];
  }, ['Mở trang kết quả']);
  if (!opened) return;
  const filled = 'Hình chiếm trọn cửa sổ', playing = 'Video phát';
  await run.check(filled, () => pictureFills(tab), page);
  await run.check(playing, async () => { await plays(tab); return true; }, page);
  await run.check('Nút trên hình', async () => {
    // YouTube builds the player's buttons when it first shows them: at a touch on the picture.
    const TOUCHES = `__msgs.filter(m => m.type === 'touch').length`, before = await tab.ev(TOUCHES);
    const BUTTONS = `document.querySelectorAll('#player-control-container .player-middle-controls-prev-next-button').length`;
    let n = 0;
    for (const end = Date.now() + LOAD; !n && Date.now() < end;) { // the first touch may only start the video
      await tab.touch(WIDE / 2, 48); // off the buttons in the middle
      n = await tab.until(BUTTONS, 3000);
    }
    const told = await tab.ev(TOUCHES) > before;
    if (!told) return [false, 'chạm vào hình mà app không được báo'];
    // Now and then YouTube leaves the place of its buttons empty for the whole visit.
    if (!n && await tab.ev(`document.querySelector('ytm-watch-player-controls')?.childElementCount === 0`)) throw new Unknown('lượt này YouTube không dựng nút trên hình');
    return [n === 2, `${n ?? 0} nút bài trước và bài kế, cần 2`];
  }, [filled, playing]);
  await tab.shot('xem-video');
  await run.check('Chừa chỗ cho thanh nút của app', async () => {
    const r = await tab.ev(at('.watch-page-progress-bar'));
    if (!r) return [false, 'không còn .watch-page-progress-bar'];
    const end = r[1] + r[3];
    return [r[3] > 0 && end <= OPEN - 44, `thanh tiến trình hết ở ${end}/${OPEN}`];
  }, ['Nút trên hình']);
  await run.check('Nút trùng của YouTube đã ẩn', async () => {
    const bad = await tab.ev(`['.player-controls-top', '.player-controls-bottom-right'].flatMap(s => {
      const all = [...document.querySelectorAll('#player-control-container ' + s + ',#player-control-overlay ' + s)];
      return !all.length ? ['không còn ' + s] : all.some(e => e.getClientRects().length) ? [s + ' còn hiện'] : []; })`);
    return [bad?.length === 0, bad?.join(', ')];
  }, ['Nút trên hình']);
  await run.check('Khung hình (fit)', async () => {
    // The picture as it is on the screen, whether car.js shapes it by object-fit or by scaling.
    const PICTURE = `(() => { const v = document.querySelector('#movie_player video.html5-main-video'), r = v.getBoundingClientRect(),
      W = v.offsetWidth, H = v.offsetHeight, shape = v.videoWidth / v.videoHeight, fit = getComputedStyle(v).objectFit;
      const w = fit === 'fill' ? W : (fit === 'cover' ? Math.max : Math.min)(W, H * shape), h = fit === 'fill' ? H : w / shape;
      return [w * r.width / W, h * r.height / H, shape]; })()`;
    const [,, shape] = await tab.ev(PICTURE), window = WIDE / OPEN;
    if (!(shape > window * 1.05 && shape < window * 1.6)) throw new Unknown('video này không phải dạng ngang thường');
    // Of a video wider than the window: filled it is too wide, stretched it is the window, whole it is too low.
    const want = [[OPEN * shape, OPEN], [WIDE, OPEN], [WIDE, WIDE / shape]], seen = [];
    let ok = true;
    for (const size of want) {
      await call(tab, 'fit()');
      const r = await tab.ev(PICTURE);
      seen.push(r.slice(0, 2).map(Math.round).join('x'));
      ok &&= size.every((n, i) => Math.abs(n - r[i]) <= 3);
    }
    return [ok, `${seen.join(', ')}; cần ${want.map(size => size.map(Math.round).join('x')).join(', ')}`];
  }, [filled, playing]);
  await run.check('Chất lượng (quality)', async () => {
    const NOW = `document.querySelector('#movie_player').getPlaybackQuality?.()`;
    if (!await tab.until(`${STATE}.qualities`, 20000)) {
      const have = await tab.ev(`document.querySelector('#movie_player').getAvailableQualityLevels?.()`);
      if (have?.length) throw new Unknown(`video này chỉ có ${have}`);
      return [false, 'không còn getAvailableQualityLevels'];
    }
    // One step at a time to a quality that is not the one on screen.
    const [name, want] = await tab.ev(NOW) === 'large' ? ['360p', 'medium'] : ['480p', 'large'];
    let said = '';
    for (let i = 0; i < 8 && !said?.endsWith(name); i++) {
      await sleep(500); // (a player that is starting has none to choose from)
      await call(tab, 'quality()');
      said = await tab.ev(`document.querySelector('#tabno-bubble')?.textContent`);
    }
    if (!said?.endsWith(name)) throw new Unknown(`video này không có ${name}`);
    const ok = await tab.until(`${NOW} === '${want}'`, 15000);
    return [ok, `chọn ${name}, đang phát ${await tab.ev(NOW)}`];
  }, [filled, playing]);

  const list = 'Danh sách tiếp theo (list)', LINK = `[...document.querySelectorAll('.related-items-container a[href*="/watch?v="]')].find(a => a.getBoundingClientRect().height > 60)`;
  await run.check(list, async () => {
    if (!await comes(tab, `!!document.querySelector('.related-items-container a[href*="/watch?v="]')`)) return [false, 'không có video nào trong .related-items-container'];
    // With YouTube's buttons just called up: they must not lie over the list, unseen.
    await tab.touch(WIDE / 2, 48);
    await sleep(400);
    await call(tab, 'list()');
    await tab.until(`${STATE}.mode === 'list' && !!${LINK}`, 3000);
    const r = await tab.ev(`(() => { const top = document.querySelector('.related-items-container').getBoundingClientRect().top;
      const over = [60, 110, 160, 220].map(y => document.elementFromPoint(${WIDE / 2}, y)).find(e => !e?.closest('.related-items-container'));
      return { mode: ${STATE}.mode, top: Math.round(top), link: !!${LINK}, over: over && (over.id || over.className || over.tagName),
        picture: getComputedStyle(document.querySelector('#player-container-id')).opacity }; })()`);
    // First thing on the screen, with the picture out of the way.
    return [r.mode === 'list' && Math.abs(r.top) < 20 && r.link && !r.over && r.picture === '0',
      `danh sách ở ${r.top}${r.over ? `, bị che bởi ${r.over}` : ''}${r.picture === '0' ? '' : ', hình video còn hiện'}`];
  }, [filled]);
  await tab.shot('tiep-theo');
  await run.check('Đóng danh sách, về lại hình', async () => {
    await call(tab, 'list()');
    return pictureFills(tab);
  }, [list]);
  await run.check('Chọn video trong danh sách', async () => {
    const before = await tab.ev('location.href');
    await call(tab, 'list()');
    await tab.until(`!!${LINK}`, 3000);
    await sleep(500);
    await tab.tap(LINK);
    if (!await tab.until(`location.href !== ${JSON.stringify(before)} && location.pathname === '/watch'`)) return [false, 'chạm mà không sang video khác'];
    return pictureFills(tab);
  }, [list]);
  await run.check('Tìm kiếm ở trang xem video', async () => {
    if (await tab.ev(`${HTML}.contains('tabno-list')`)) await call(tab, 'list()'); // left open by a failure above
    const r = await searchOpens(tab);
    if (!r[0]) return r;
    await sleep(400); // the picture leaves a moment after the box is there
    const covered = await tab.ev(`${HTML}.contains('tabno-video') || !${BOX}.contains(document.elementFromPoint(...(r => [r.left + r.width / 2, r.top + r.height / 2])(${BOX}.getBoundingClientRect())))`);
    return [!covered, covered ? 'hình video che ô tìm' : ''];
  }, page);

  // A visitor who has watched something gets a home page with videos and filters.
  await tab.ev(`void document.querySelector('#movie_player')?.playVideo?.()`);
  await tab.until(`document.querySelector('#movie_player video')?.currentTime > 5`, 12000);
  await tab.size(...LOW);
  await tab.go(SITE + '/');
  await run.check('Bộ lọc ẩn ở màn thấp', async () => {
    const CHIPS = `document.querySelector('ytm-feed-filter-chip-bar-renderer')`;
    if (!await tab.until(`location.pathname === '/' && !!${CHIPS}`, 10000)) {
      const cards = await tab.ev(`document.querySelectorAll('ytm-rich-item-renderer').length`);
      if (cards) return [false, 'không còn ytm-feed-filter-chip-bar-renderer'];
      throw new Unknown('trang chủ không có video cho khách mới');
    }
    const low = await tab.until(`${CHIPS}.getBoundingClientRect().height === 0`, 3000);
    await tab.shot('man-thap');
    await tab.size(WIDE, OPEN);
    const normal = await tab.until(`${CHIPS}.getBoundingClientRect().height > 0`, 3000);
    await tab.shot('trang-chu');
    return [low && normal, `${low ? 'ẩn' : 'còn hiện'} ở màn thấp, ${normal ? 'hiện' : 'mất'} ở EK95`];
  });
}

/** A mix: its list is in a panel of its own. The video has captions, from its makers. */
async function flowMix(run) {
  const { tab } = run;
  // First a page that is not a video: a visitor's very first page comes with less.
  if (!await openPage(run, `${SITE}/results?search_query=lofi`, 'Mở trang kết quả (danh sách phát)')) return;
  if (!await openPage(run, `${SITE}/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ`, 'Mở danh sách phát')) return;
  const page = ['Mở danh sách phát'];
  await run.check('Phụ đề (cc)', async () => {
    await plays(tab);
    const ON = `document.querySelector('#movie_player').isSubtitlesOn?.()`;
    if (!await tab.until(`${STATE}.captions`, 5000)) return [false, 'không đọc được danh sách phụ đề của video'];
    const seen = [];
    for (let i = 0; i < 2; i++) {
      const was = await tab.ev(ON);
      await call(tab, 'cc()');
      const turned = await tab.until(`${ON} === ${!was} && ${STATE}.captions === '${was ? 'off' : 'on'}'`, 5000);
      if (!turned) return [false, `${was ? 'tắt' : 'bật'} không được`];
      seen.push(was ? 'tắt' : 'bật');
    }
    return [true, `${seen.join(', ')} được`];
  }, page);

  const ROW = 'ytm-playlist-panel-video-renderer', shut = 'Thu gọn danh sách phát', list = 'Danh sách phát (list)';
  await run.check(shut, async () => {
    if (!await comes(tab, `document.querySelectorAll('${ROW}').length > 2`)) return [false, `không còn ${ROW}`];
    // YouTube's own button, first in the panel's head. What is left is the entry point that car.js opens it by.
    await tab.ev(`void document.querySelector('.engagement-panel-playlist .engagement-panel-section-list-header-wrapper button')?.click()`);
    const ok = await tab.until(`!!document.querySelector('ytm-playlist-panel-entry-point.entry-point-showing')`, 5000);
    return [ok, ok ? '' : 'không thấy ytm-playlist-panel-entry-point.entry-point-showing'];
  }, page);
  await run.check(list, async () => {
    await call(tab, 'list()');
    const TOP = `(() => { const e = document.querySelector('.engagement-panel-playlist .engagement-panel-content-wrapper ${ROW}'), r = e?.getBoundingClientRect();
      return r && { top: Math.round(r.top), shows: r.height > 0 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; })()`;
    await tab.until(`${STATE}.mode === 'list' && ${TOP}?.shows`, 6000);
    const r = await tab.ev(TOP);
    return [r?.shows && Math.abs(r.top) < 40, r ? `bài đầu ở ${r.top}${r.shows ? '' : ', bị che'}` : 'danh sách không mở'];
  }, [shut]);
  await tab.shot('danh-sach-phat');
  await run.check('Chọn bài trong danh sách phát', async () => {
    const before = await tab.ev(`new URLSearchParams(location.search).get('v')`);
    await sleep(500);
    await tab.tap(`document.querySelectorAll('${ROW}')[2]`);
    const ok = await tab.until(`(q => q.get('v') !== '${before}' && !!q.get('list'))(new URLSearchParams(location.search))`);
    if (!ok) return [false, 'chạm mà không sang bài khác'];
    return pictureFills(tab);
  }, [list]);
}

// ---------------------------------------------------------------- run

/**
 * A flow, and again on a fresh visit if something did not pass: only what fails twice and never passes
 * is broken. A third time for what failed once and was not reached the other time.
 */
async function repeated(browser, flow) {
  const seen = new Map(); // item: its results, one of each run that had it
  const has = (results, state) => results.some(r => r.state === state);
  const open = results => has(results, FAIL) && !has(results, PASS) && results.filter(r => r.state === FAIL).length < 2;
  for (let i = 0; i < 3; i++) {
    const tab = await openTab(browser);
    const run = new Run(tab);
    try {
      await flow(run);
    } catch (error) {
      run.results.set('Chạy kiểm tra', { state: UNKNOWN, detail: error.message });
    }
    await tab.close();
    for (const [name, r] of run.results) seen.set(name, [...seen.get(name) ?? [], r]);
    const all = [...seen.values()];
    if (!all.some(open) && (i > 0 || all.every(results => has(results, PASS)))) break;
  }
  return [...seen].map(([name, results]) => {
    const failed = results.filter(r => r.state === FAIL), passed = results.find(r => r.state === PASS);
    if (passed) return [name, { state: PASS, detail: passed.detail + (failed.length ? ` (có lượt hỏng: ${failed[0].detail})` : '') }];
    if (failed.length > 1) return [name, failed.at(-1)];
    if (failed.length) return [name, { state: UNKNOWN, detail: `chỉ hỏng một lượt, các lượt khác không tới: ${failed[0].detail}` }];
    return [name, results.at(-1)];
  });
}

const began = Date.now();
fs.mkdirSync(opt.out, { recursive: true });
const browser = await connect(await startChrome());
let rows;
try {
  rows = (await Promise.all([flowSearch, flowWatch, flowMix].map(f => repeated(browser, f)))).flat();
} finally {
  await browser('Browser.close').catch(() => {});
}

const count = s => rows.filter(([, r]) => r.state === s).length;
const total = `${count(PASS)} đạt, ${count(FAIL)} hỏng, ${count(UNKNOWN)} không kiểm được (${Math.round((Date.now() - began) / 1000)} giây)`;
for (const [name, r] of rows) console.log(`${r.state.padEnd(16)}${name}${r.detail ? `: ${r.detail}` : ''}`);
console.log(total);
if (process.env.GITHUB_ACTIONS) {
  for (const [name, r] of rows)
    if (r.state !== PASS) console.log(`::${r.state === FAIL ? 'error' : 'warning'}::${name}: ${r.state}. ${r.detail}`);
  const lines = rows.map(([name, r]) => `| ${r.state} | ${name} | ${r.detail.replaceAll('|', '/')} |`);
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['| Kết quả | Mục | Chi tiết |', '|---|---|---|', ...lines, '', total, ''].join('\n'));
}
process.exit(count(FAIL) ? 1 : 0);
