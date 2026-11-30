// 截小遊戲畫面給美術設定對照用（開發機工具，不進 App）。
// 用法：先開 dev server（http://localhost:3100），再
//   node tools/gallery/game-shots.mjs <輸出資料夾> [light|dark]
// 會開無頭 Chrome（自己啟動、記下 PID、結束時只關這一個），390×844、2 倍像素，
// 依序截：圖卡頁入口、遊戲開場、遊玩中（數個時間點）。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const OUT = resolve(process.argv[2] ?? 'shots');
const SCHEME = process.argv[3] === 'dark' ? 'dark' : 'light';
const URL = process.env.GAME_URL ?? 'http://localhost:3100/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const VIEW = { width: 390, height: 844, scale: 2 };
/** 遊玩中截圖的時間點（毫秒，從按下出發算） */
const PLAY_SHOTS_MS = [2500, 6000, 11000];

mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${join(tmpdir(), `cb-game-shots-${process.pid}`)}`,
    '--force_high_performance_gpu',
    '--disable-features=UseGammaContrastRegistrySettings',
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
console.log(`chrome pid=${chrome.pid}`);

let ws;
let seq = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

async function connect() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Chrome 還沒起來
    }
    await wait(250);
  }
  throw new Error('連不到無頭 Chrome');
}

async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result?.value;
}

async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(OUT, `${name}-${SCHEME}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(file);
}

const clickText = (re) =>
  `(() => { const b = [...document.querySelectorAll('button')].find((x) => ${re}.test(x.textContent)); b?.click(); return !!b; })()`;

try {
  ws = new WebSocket(await connect());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    const p = msg.id && pending.get(msg.id);
    if (p) {
      pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message));
      else p.res(msg.result);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: VIEW.width,
    height: VIEW.height,
    deviceScaleFactor: VIEW.scale,
    mobile: true,
  });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: SCHEME }] });
  await send('Page.navigate', { url: URL });
  await wait(3000);
  console.log('gpu', await evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()`));
  // 關掉更新紀錄之類的對話框，進圖卡頁
  await evaluate(`(() => { [...document.querySelectorAll('[role=dialog] button')].find((x) => /知道了|關閉|好/.test(x.textContent))?.click(); return true; })()`);
  await wait(400);
  await evaluate(`(() => { const t = [...document.querySelectorAll('.cb-tabs button, .cb-tabs a')].find((x) => x.textContent.includes('圖卡')); t?.click(); return !!t; })()`);
  await wait(800);
  await shot('01-cards-entry');
  // 有大廳就先截大廳，再從大廳闖關；沒有就直接闖關
  const lobby = await evaluate(clickText('/進入遊戲|選關/'));
  if (lobby) {
    await wait(800);
    await shot('02-lobby');
  }
  await evaluate(clickText('/闖關/'));
  await wait(800);
  await shot('03-intro');
  await evaluate(clickText('/出發奪回/'));
  let last = 0;
  for (const [i, ms] of PLAY_SHOTS_MS.entries()) {
    await wait(ms - last);
    last = ms;
    await shot(`04-play-${i + 1}`);
  }
} finally {
  try {
    ws?.close();
  } catch {
    // 忽略
  }
  // 只結束自己啟動的那個 Chrome
  chrome.kill();
}
