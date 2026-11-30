// 整場跑完一關（開發機工具，不進 App）：大廳點第 1 關 → 掛機打（這遊戲不會輸）→ 讀碎片 → 王 → 讀完圖卡收下 → 回關卡列表。
// 沿途截圖（王出場、五隻貓、過關、回到大廳），並記錄：
// - 每個階段排了幾個 Web Audio 音（patch createOscillator 計數；加 --autoplay-policy 讓無頭 Chrome 不必手勢就能出聲）
// - 五隻貓時的幀時間（requestAnimationFrame 間隔）
// 用法：先開 dev server，再 node tools/gallery/game-run.mjs <輸出資料夾> [light|dark] [第幾關，預設 2：4 層重點才會湊滿 5 隻貓] [top|behind：只數關卡列表裡標了背後視角的關卡]
import { resolve } from 'node:path';
import { GOTO_CARDS, clickText, openChrome, wait } from './cdp.mjs';

const OUT = resolve(process.argv[2] ?? 'run');
const SCHEME = process.argv[3] === 'dark' ? 'dark' : 'light';
const LEVEL = Number(process.argv[4] ?? 2);
const VIEW = process.argv[5] === 'behind' ? 'behind' : 'top';
const URL = process.env.GAME_URL ?? 'http://localhost:3100/';
/** 整關最多跑多久（毫秒） */
const RUN_LIMIT_MS = 300_000;
const POLL_MS = 400;

const COUNT_OSC = `(() => {
  window.__osc = 0;
  const P = (window.AudioContext || window.webkitAudioContext).prototype;
  const orig = P.createOscillator;
  P.createOscillator = function () { window.__osc += 1; return orig.call(this); };
})();`;

const page = await openChrome({
  port: 9334,
  width: 390,
  height: 844,
  scale: 2,
  scheme: SCHEME,
  out: OUT,
  extraArgs: ['--autoplay-policy=no-user-gesture-required'],
  initScript: COUNT_OSC,
});

const report = { gpu: '', phases: [], fiveCatFrameMs: null, done: false, backToLobby: false };
const osc = () => page.evaluate('window.__osc');
const text = () => page.evaluate(`document.querySelector('.cb-game-modal')?.innerText ?? ''`);

try {
  await page.send('Page.navigate', { url: URL });
  await wait(3000);
  report.gpu = await page.gpu();
  await page.evaluate(GOTO_CARDS);
  await wait(800);
  await page.evaluate(clickText('/進入遊戲/'));
  await wait(800);
  // 從關卡列表點第 LEVEL 關（自選路線：過關後應回到大廳）；behind 只數標了背後視角的關卡
  await page.evaluate(`[...document.querySelectorAll('.cb-game-lobby-level')]
    .filter((el) => ${VIEW === 'behind'} ? el.textContent.includes('背後視角') : true)[${LEVEL - 1}]?.click()`);
  await wait(1500);
  let mark = { name: 'intro', at: Date.now(), osc: await osc() };
  const phase = async (name) => {
    const now = { name, at: Date.now(), osc: await osc() };
    report.phases.push({ phase: mark.name, sec: (now.at - mark.at) / 1000, oscillators: now.osc - mark.osc });
    mark = now;
  };
  await phase('battle');
  await page.evaluate(clickText('/出發奪回/'));

  const shot = new Set();
  const t0 = Date.now();
  while (Date.now() - t0 < RUN_LIMIT_MS) {
    await wait(POLL_MS);
    const t = await text();
    if (!shot.has('boss') && /史萊姆王出現/.test(t)) {
      shot.add('boss');
      await phase('boss');
      await page.shot('05-boss-in');
    }
    if (!shot.has('five') && /🐱×5/.test(t) && !/記住了/.test(t)) {
      shot.add('five');
      await wait(1500);
      await page.shot('06-five-cats');
      // 按 X 翻滾，翻到一半（轉到正面）時截一張
      await page.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'x' }))`);
      await wait(190);
      await page.shot('06b-five-cats-roll');
      report.fiveCatFrameMs = await page.evaluate(`new Promise((res) => {
        const ds = []; let last = performance.now(); const end = last + 2000;
        const f = (now) => { ds.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else {
          ds.sort((a, b) => a - b); res({ frames: ds.length, median: ds[ds.length >> 1], p95: ds[Math.floor(ds.length * 0.95)] }); } };
        requestAnimationFrame(f);
      })`);
    }
    if (await page.evaluate(clickText('/記住了/'))) continue;
    if (await page.evaluate(clickText('/打開完整圖卡/'))) {
      await phase('clear');
      await wait(800);
      await page.shot('07-victory-review');
      continue;
    }
    if (/往下看完|正在整理|我看完了/.test(t)) {
      await page.evaluate(`(() => { const s = document.querySelector('.cb-game-overlay.is-scroll'); if (s) { s.scrollTop = s.scrollHeight; s.dispatchEvent(new Event('scroll')); } })()`);
      await wait(1400);
      if (await page.evaluate(clickText('/我看完了/'))) {
        await wait(600);
        await page.shot('08-victory-done');
        await phase('after-clear');
        report.done = true;
        await page.evaluate(clickText('/回關卡列表/'));
        await wait(1000);
        report.backToLobby = await page.evaluate(`!!document.querySelector('.cb-game-lobby')`);
        await page.shot('09-back-to-lobby');
        break;
      }
    }
  }
  console.log(JSON.stringify(report, null, 1));
} finally {
  page.close();
}
