// Optional acceptance run using a locally exported V2 tree. No access to production.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { start, disk, seed, prefer, eq, titles, reload, TUE, WED, THU, goDay, assert } from './lib.mjs';

const { MAHAMI_BASE: base, MAHAMI_SHOTS: out } = process.env;
assert.ok(base && out);
const lab = await start();
try {
  const site = lab.server;
  const current = site.root;
  site.root = base;
  const ctx = await lab.context({width:1280,height:575});
  const old = await lab.open({ctx});
  await prefer(old,{language:'en',accent:'blue',theme:'light'});
  await seed(old,[{title:'Old item',date:TUE,col:'later',steps:[1,3]}, {title:'Old item',date:THU,col:'later'}, {title:'Other',date:WED,col:'doing'},{title:'Inbox',date:null}]);
  const before=await disk(old);
  await old.close();
  site.root=current;
  const fresh=await ctx.newPage();
  await (await ctx.newCDPSession(fresh)).send('Network.clearBrowserCache');
  await fresh.close();
  const p=await lab.open({ctx});
  const after=await disk(p);
  eq(after.tasks.map(t=>t.id),before.tasks.map(t=>t.id));
  eq(after.events.length,before.events.length+2);
  eq(after.meta.find(x=>x.id==='prefs').accent,'blue');
  eq(await p.locator('html').getAttribute('data-density'),'compact');
  await goDay(p,WED);
  eq(await titles(p,'doing'),['Other']);
  eq(await titles(p,'later'),['Old item','Old item']);
  await reload(p);
  eq((await disk(p)).events.length,after.events.length);
  console.log('V2 upgrade and second launch OK');
  for (const scale of [1.25,1.5]) {
    const width=Math.round(1920/scale),height=Math.round(864/scale);
    const scaled=await lab.browser.newContext({viewport:{width,height},deviceScaleFactor:scale,serviceWorkers:'block'});
    const page=await lab.open({ctx:scaled});
    await seed(page,Array.from({length:10},(_,i)=>({title:'Review '+i,date:TUE})));
    const count=await page.evaluate(()=>{
      const r=document.querySelector('[data-list="todo"]').getBoundingClientRect();
      return [...document.querySelectorAll('[data-list="todo"] .card')].filter(x=>x.getBoundingClientRect().bottom<=r.bottom).length;
    });
    console.log('Emulated scale',scale,width,height,count);
    assert.ok(count>=5);
    await scaled.close();
  }
  eq(lab.errors,[]);
  eq(lab.foreign,[]);
  const page=await lab.browser.newPage({viewport:{width:2220,height:1400}});
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode();}));});
  await page.locator('#modes').screenshot({path:join(out,'density-comparison.png')});
  for(const button of await page.locator('nav button').all()) {
    await button.click(); await page.locator('#main').evaluate(img=>img.decode());
  }
  console.log('Gallery OK');
} finally { await lab.close(); }
