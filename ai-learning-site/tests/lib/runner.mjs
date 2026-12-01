/* 极简测试运行器：顺序执行异步用例，输出结果并统计 */
export class Suite {
  constructor(name) {
    this.name = name;
    this.cases = [];
  }

  test(title, fn) {
    this.cases.push({ title, fn });
  }

  async run() {
    let passed = 0;
    const failures = [];
    console.log(`\n=== ${this.name} ===`);
    for (const c of this.cases) {
      try {
        await c.fn();
        passed += 1;
        console.log(`  PASS  ${c.title}`);
      } catch (err) {
        failures.push({ title: c.title, err });
        console.log(`  FAIL  ${c.title}`);
        console.log(`        ${(err && err.message) || err}`);
      }
    }
    console.log(`  小计：${passed} 通过 / ${failures.length} 失败 / 共 ${this.cases.length}`);
    return { passed, failures, total: this.cases.length };
  }
}

export function assert(cond, message) {
  if (!cond) throw new Error(message || '断言失败');
}

export function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message || '值不相等'}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
}

export function assertDeepEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${message || '结构不相等'}：期望 ${b}，实际 ${a}`);
}

export async function expectThrows(fn, message) {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  throw new Error(message || '期望抛出错误，但没有');
}

export function summarize(results) {
  const failed = results.reduce((n, r) => n + r.failures.length, 0);
  const passed = results.reduce((n, r) => n + r.passed, 0);
  console.log(`\n========== 合计：${passed} 通过 / ${failed} 失败 ==========`);
  if (failed > 0) process.exitCode = 1;
  return failed;
}
