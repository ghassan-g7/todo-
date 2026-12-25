// يوزّع الاختبارات على متصفحات متوازية مستقلة.
//   node e2e/run.mjs              كل الاختبارات
//   node e2e/run.mjs drag data    مجموعات محددة
//   node e2e/run.mjs 05 07        اختبارات تبدأ بهذه الأرقام
//   MAHAMI_WORKERS=2 node e2e/run.mjs
// ما يفشل أثناء التوازي يُعاد وحده مرة واحدة، ويُذكر ذلك في النتيجة: المتصفحات المتزاحمة قد تتأخر ثوانيَ عن الرسم.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const GROUPS = ['basics', 'drag', 'organize', 'data', 'i18n', 'offline', 'upgrade', 'repeat', 'layout'].filter((g) => existsSync(join(here, `${g}.mjs`)));
const load = async (group) => (await import(`./${group}.mjs`)).default;

if (process.argv[2] === '--worker') {
  const { start } = await import('./lib.mjs');
  const lab = await start();
  const results = [];
  for (const [group, name] of JSON.parse(process.argv[3])) {
    const run = (await load(group))[name];
    const began = Date.now();
    lab.errors.length = 0;
    lab.foreign.length = 0;
    let error = null;
    let note = null;
    let timer;
    try {
      note = await Promise.race([run(lab), new Promise((_, no) => { timer = setTimeout(() => no(new Error('انتهت مهلة الاختبار (٤٠ ثانية)')), 40000); })]);
      if (lab.errors.length) throw new Error(`أخطاء في الصفحة:\n${lab.errors.join('\n')}`);
      if (lab.foreign.length) throw new Error(`طلبات خارجية: ${lab.foreign.join(', ')}`);
    } catch (e) { error = `${e.message}\n${(e.stack ?? '').split('\n').filter((l) => /e2e/.test(l)).slice(0, 3).join('\n')}${lab.errors.length ? `\n${lab.errors.join('\n')}` : ''}`; }
    clearTimeout(timer);
    results.push({ group, name, ok: !error, error, note: typeof note === 'string' ? note : null, ms: Date.now() - began, browser: `${process.env.MAHAMI_BROWSER ?? 'msedge'} ${lab.browser.version()}` });
    await lab.clean();
  }
  await lab.close();
  process.stdout.write(`\n@@${JSON.stringify(results)}`, () => process.exit(0));
} else {
  const wanted = process.argv.slice(2);
  const jobs = [];
  for (const group of GROUPS) {
    for (const name of Object.keys(await load(group))) if (!wanted.length || wanted.includes(group) || wanted.some((w) => name.startsWith(w))) jobs.push([group, name]);
  }
  // الأطول أولاً حسب آخر تشغيل، ليتوازن التوزيع
  const history = process.env.MAHAMI_OUT ? join(process.env.MAHAMI_OUT, 'timing.json') : null;
  const timing = history && existsSync(history) ? JSON.parse(readFileSync(history, 'utf8')) : {};
  jobs.sort((a, b) => (timing[b[1]] ?? 6000) - (timing[a[1]] ?? 6000));
  const size = Math.min(jobs.length, Number(process.env.MAHAMI_WORKERS) || Math.max(1, Math.min(4, Math.floor(availableParallelism() / 3))));
  const share = Array.from({ length: size }, () => ({ ms: 0, list: [] }));
  for (const job of jobs) { const least = share.reduce((a, b) => (b.ms < a.ms ? b : a)); least.list.push(job); least.ms += timing[job[1]] ?? 6000; }

  if (jobs.some(([g]) => g === 'offline')) execFileSync(process.execPath, [join(here, '..', '..', 'tools', 'precache.mjs'), '--check'], { stdio: 'inherit' });
  const began = Date.now();
  const work = (list) => new Promise((resolve) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', JSON.stringify(list)], { env: process.env });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', () => {
      const json = out.split('\n@@')[1];
      resolve(json ? JSON.parse(json) : list.map(([group, name]) => ({ group, name, ok: false, error: `تعطلت العملية: ${err.slice(-800) || out.slice(-800)}`, ms: 0 })));
    });
  });
  const results = (await Promise.all(share.map(({ list }) => work(list)))).flat().sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  if (size > 1) {
    for (const [i, r] of results.entries()) {
      if (r.ok) continue;
      const [again] = await work([[r.group, r.name]]);
      results[i] = { ...again, first: r.error, note: again.ok ? `نجح وحده بعد فشل أثناء التوازي: ${r.error.split('\n')[0]}` : again.note };
    }
  }

  for (const r of results) { timing[r.name] = r.ms; console.log(`${r.ok ? '✔' : '✖'} ${r.name} (${r.ms}ms)${r.note ? `\n    ${r.note}` : ''}${r.error ? `\n${r.error.replace(/^/gm, '    ')}` : ''}`); }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} ناجحة · ${results[0]?.browser ?? ''} · ${size} متصفحات · ${((Date.now() - began) / 1000).toFixed(1)}s`);
  if (history) {
    writeFileSync(history, JSON.stringify(timing));
    writeFileSync(join(process.env.MAHAMI_OUT, 'results.json'), JSON.stringify(results, null, 2));
  }
  process.exit(failed ? 1 : 0);
}
