// 開發機工具共用：自己啟動一個無頭 Chrome（記下 PID、結束只關這一個），用 DevTools 協定操作頁面。
// game-shots.mjs、game-run.mjs 共用；不進 App。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ port: number, width: number, height: number, scale: number, scheme: 'light'|'dark', out: string, extraArgs?: string[], initScript?: string }} opt
 */
export async function openChrome(opt) {
  mkdirSync(opt.out, { recursive: true });
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${opt.port}`,
      `--user-data-dir=${join(tmpdir(), `cb-cdp-${process.pid}`)}`,
      '--force_high_performance_gpu',
      '--disable-features=UseGammaContrastRegistrySettings',
      '--no-first-run',
      ...(opt.extraArgs ?? []),
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  console.log(`chrome pid=${chrome.pid}`);

  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${opt.port}/json/list`)).json();
      wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null;
    } catch {
      // Chrome 還沒起來
    }
    if (!wsUrl) await wait(250);
  }
  if (!wsUrl) {
    chrome.kill();
    throw new Error('連不到無頭 Chrome');
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    const p = msg.id && pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.rej(new Error(msg.error.message));
    else p.res(msg.result);
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  if (opt.initScript) await send('Page.addScriptToEvaluateOnNewDocument', { source: opt.initScript });
  await send('Emulation.setDeviceMetricsOverride', {
    width: opt.width,
    height: opt.height,
    deviceScaleFactor: opt.scale,
    mobile: true,
  });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: opt.scheme }] });

  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result?.value;
  };
  const shot = async (name) => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const file = join(opt.out, `${name}-${opt.scheme}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(file);
  };
  const gpu = () =>
    evaluate(
      `(() => { const gl = document.createElement('canvas').getContext('webgl'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()`,
    );
  const close = () => {
    try {
      ws.close();
    } catch {
      // 忽略
    }
    chrome.kill();
  };
  return { send, evaluate, shot, gpu, close };
}

/** 點第一個文字符合 re 的按鈕（re 是 RegExp 原始碼字串），回傳有沒有點到 */
export const clickText = (re) =>
  `(() => { const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && ${re}.test(x.textContent)); b?.click(); return !!b; })()`;

/** 關掉更新紀錄之類的對話框、切到圖卡頁 */
export const GOTO_CARDS = `(async () => {
  [...document.querySelectorAll('[role=dialog] button')].find((x) => /知道了|關閉|好/.test(x.textContent))?.click();
  await new Promise((r) => setTimeout(r, 400));
  const t = [...document.querySelectorAll('.cb-tabs button, .cb-tabs a')].find((x) => x.textContent.includes('圖卡'));
  t?.click();
  return !!t;
})()`;
