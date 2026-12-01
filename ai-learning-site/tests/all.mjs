/* 全量测试入口：按阶段顺序运行所有测试套件
 * 运行：node tests/all.mjs
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const phases = [
  'phase1.test.mjs',
  'phase2.test.mjs',
  'phase3.test.mjs',
  'phase4.test.mjs',
  'phase5.test.mjs',
  'phase6.test.mjs',
  'phase7.test.mjs',
  'phase8.test.mjs',
  'phase9.test.mjs'
];

const titles = {
  'phase1.test.mjs': '阶段一 · 新视觉静态骨架',
  'phase2.test.mjs': '阶段二 · 课程数据与新页面结构',
  'phase3.test.mjs': '阶段三 · 章节练习做题流程',
  'phase4.test.mjs': '阶段四 · 本地记录与状态联动',
  'phase5.test.mjs': '阶段五 · 阅读笔记与本地备份恢复',
  'phase6.test.mjs': '阶段六 · 整体验收',
  'phase7.test.mjs': '阶段七 · 闯关玩法与学习记录页',
  'phase8.test.mjs': '阶段八 · 新视觉设计系统',
  'phase9.test.mjs': '阶段九 · 新交互与动效'
};

console.log('AI 启航 · 全量测试');
console.log(`共 ${phases.length} 个测试套件，顺序执行（每个套件使用独立的浏览器配置目录）`);

const results = [];
let passedSuites = 0;

for (const file of phases) {
  const full = path.join(__dirname, file);
  if (!fs.existsSync(full)) {
    console.error(`缺少测试文件：${file}`);
    results.push({ file, ok: false, reason: '文件不存在' });
    continue;
  }
  const started = Date.now();
  const res = spawnSync(process.execPath, [full], { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' });
  const ok = res.status === 0;
  if (ok) passedSuites += 1;
  results.push({ file, ok, seconds: ((Date.now() - started) / 1000).toFixed(1) });
}

console.log('\n========== 套件汇总 ==========');
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${titles[r.file] || r.file}${r.seconds ? `（${r.seconds}s）` : ''}`);
}
console.log(`\n套件结果：${passedSuites} / ${phases.length} 通过`);

if (passedSuites !== phases.length) {
  console.log('存在失败的测试套件，请查看上方明细。');
  process.exit(1);
}
console.log('全部测试通过。');
