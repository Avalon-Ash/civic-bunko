// 截小遊戲畫面給美術設定對照用（開發機工具，不進 App）。
// 用法：先開 dev server（http://localhost:3100），再
//   node tools/gallery/game-shots.mjs <輸出資料夾> [light|dark] [top|behind：從關卡列表點第一個背後視角的關卡]
// 390×844、2 倍像素，依序截：圖卡頁入口、大廳、遊戲開場、遊玩中（數個時間點）。
import { resolve } from 'node:path';
import { GOTO_CARDS, clickText, openChrome, wait } from './cdp.mjs';

const OUT = resolve(process.argv[2] ?? 'shots');
const SCHEME = process.argv[3] === 'dark' ? 'dark' : 'light';
const VIEW = process.argv[4] === 'behind' ? 'behind' : 'top';
const URL = process.env.GAME_URL ?? 'http://localhost:3100/';
/** 遊玩中截圖的時間點（毫秒，從按下出發算） */
const PLAY_SHOTS_MS = [2500, 6000, 11000];

const page = await openChrome({ port: 9333, width: 390, height: 844, scale: 2, scheme: SCHEME, out: OUT });
try {
  await page.send('Page.navigate', { url: URL });
  await wait(3000);
  console.log('gpu', await page.gpu());
  await page.evaluate(GOTO_CARDS);
  await wait(800);
  await page.shot('01-cards-entry');
  // 有大廳就先截大廳，再從大廳闖關；沒有就直接闖關
  if (await page.evaluate(clickText('/進入遊戲|選關/'))) {
    await wait(800);
    await page.shot('02-lobby');
  }
  if (VIEW === 'behind') {
    await page.evaluate(`[...document.querySelectorAll('.cb-game-lobby-level')].find((el) => el.textContent.includes('背後視角'))?.click()`);
  } else {
    await page.evaluate(clickText('/闖關/'));
  }
  await wait(800);
  await page.shot('03-intro');
  await page.evaluate(clickText('/出發奪回/'));
  let last = 0;
  for (const [i, ms] of PLAY_SHOTS_MS.entries()) {
    await wait(ms - last);
    last = ms;
    await page.shot(`04-play-${i + 1}`);
  }
} finally {
  page.close();
}
