/* 测试底座：启动 headless Edge，用 CDP 打开本地页面并执行断言脚本
 * 不依赖任何 npm 包（Node 22 自带 fetch / WebSocket）
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Page {
  constructor(ws, sessionInfo) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.closed = false;
    this.errors = [];
    this.autoAcceptDialogs = true;
    this.lastDialog = null;
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      } catch (e) {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
        return;
      }
      if (msg.method === 'Page.javascriptDialogOpening') {
        this.lastDialog = msg.params;
        this.send('Page.handleJavaScriptDialog', { accept: this.autoAcceptDialogs !== false }).catch(() => {});
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params && msg.params.exceptionDetails;
        this.errors.push((d && (d.text || (d.exception && d.exception.description))) || 'runtime exception');
      }
      this.events.push(msg);
    });
    this.info = sessionInfo;
  }

  send(method, params = {}, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error('page closed'));
    const id = (this.id += 1);
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeout);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        }
      });
      this.ws.send(payload);
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true
    });
    if (res.exceptionDetails) {
      const d = res.exceptionDetails;
      throw new Error(`页面脚本报错：${d.text || ''} ${(d.exception && d.exception.description) || ''}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async waitReady(timeout = 8000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try {
        const state = await this.eval('document.readyState');
        if (state === 'complete') return true;
      } catch (e) {
        /* 页面正在导航，忽略 */
      }
      await sleep(120);
    }
    throw new Error('页面加载超时');
  }

  async waitFor(expression, timeout = 8000, label = expression) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try {
        if (await this.eval(expression)) return true;
      } catch (e) {
        /* ignore */
      }
      await sleep(120);
    }
    throw new Error(`等待条件超时：${label}`);
  }

  async reload() {
    await this.send('Page.reload', { ignoreCache: true });
    await sleep(350);
    await this.waitReady();
  }

  async goto(url) {
    await this.send('Page.navigate', { url });
    await sleep(350);
    await this.waitReady();
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    try {
      await this.send('Page.close', {}, 2000);
    } catch (e) {
      /* ignore */
    }
    try {
      this.ws.close();
    } catch (e) {
      /* ignore */
    }
  }
}

export class Browser {
  constructor({ profileDir, port, exePath = EDGE }) {
    this.profileDir = profileDir;
    this.port = port;
    this.exePath = exePath;
    this.proc = null;
  }

  async start() {
    fs.mkdirSync(this.profileDir, { recursive: true });
    this.proc = spawn(
      this.exePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-sync',
        '--mute-audio',
        `--remote-debugging-port=${this.port}`,
        `--user-data-dir=${this.profileDir}`,
        'about:blank'
      ],
      { stdio: 'ignore' }
    );

    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${this.port}/json/version`);
        if (res.ok) return this;
      } catch (e) {
        /* 等待启动 */
      }
      await sleep(250);
    }
    throw new Error('浏览器启动超时，无法连接调试端口');
  }

  async newPage(url) {
    const res = await fetch(`http://127.0.0.1:${this.port}/json/new?${encodeURIComponent(url)}`, {
      method: 'PUT'
    });
    if (!res.ok) throw new Error(`创建标签页失败：HTTP ${res.status}`);
    const target = await res.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('WebSocket 连接失败')), { once: true });
    });
    const page = new Page(ws, target);
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page
      .send('Page.addScriptToEvaluateOnNewDocument', {
        source: 'window.__pageErrors = []; window.addEventListener("error", function(e){ window.__pageErrors.push(e.message); });'
      })
      .catch(() => {});
    await page.waitReady();
    return page;
  }

  openFile(filePath) {
    return this.newPage(pathToFileURL(path.resolve(filePath)).href);
  }

  /* 浏览器级命令（下载目录、浏览器关闭等） */
  async command(method, params = {}, timeout = 8000) {
    const info = await (await fetch(`http://127.0.0.1:${this.port}/json/version`)).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('浏览器调试连接失败')), { once: true });
    });
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`浏览器命令超时：${method}`)), timeout);
      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
        } catch (e) {
          return;
        }
        if (msg.id === 1) {
          clearTimeout(timer);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      });
      ws.send(JSON.stringify({ id: 1, method, params }));
    });
    try {
      ws.close();
    } catch (e) {
      /* ignore */
    }
    return result;
  }

  setDownloadPath(dir) {
    return this.command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  }

  async close() {
    // 1) 优先通过 CDP Browser.close 优雅退出，保证 localStorage 落盘
    let graceful = false;
    try {
      const info = await (await fetch(`http://127.0.0.1:${this.port}/json/version`)).json();
      const ws = new WebSocket(info.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
        setTimeout(resolve, 1500);
      });
      ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      await sleep(1200);
      try {
        ws.close();
      } catch (e) {
        /* ignore */
      }
      graceful = true;
    } catch (e) {
      graceful = false;
    }

    // 2) 等待进程自行退出
    if (this.proc && !this.proc.killed) {
      const exited = await Promise.race([
        new Promise((resolve) => this.proc.once('exit', () => resolve(true))),
        sleep(graceful ? 5000 : 1500).then(() => false)
      ]);
      if (!exited) {
        try {
          this.proc.kill();
        } catch (e) {
          /* ignore */
        }
      }
      await sleep(300);
    }

    // 3) 兜底：清理本 profile 的残留进程
    if (process.platform === 'win32') {
      try {
        const { execSync } = await import('node:child_process');
        const marker = path.basename(this.profileDir);
        execSync(
          `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='msedge.exe'\\" | Where-Object { $_.CommandLine -like '*${marker}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,
          { stdio: 'ignore' }
        );
      } catch (e) {
        /* ignore */
      }
    }
    await sleep(500);
  }
}

export function tempProfile(name) {
  const base = process.env.TEMP || process.env.TMP || '.';
  return path.join(base, `ai-learn-test-${name}-${Date.now()}`);
}
