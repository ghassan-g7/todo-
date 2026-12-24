import { btn, card, dayCell, disk, drag, eq, goDay, inside, prefer, press, reload, saves, seed, titles, TUE, WED, THU, at, settle, quickAdd } from './lib.mjs';

const mode = (p) => p.locator('html').getAttribute('data-density');
export default {
  '30 Density defaults, persistent choice, reset and touch': async ({open}) => {
    for (const mobile of [false,true]) {
      const p = await open(mobile ? {mobile, width:390, height:844} : {width:1280,height:575});
      const initial = mobile ? 'comfortable' : 'compact';
      eq(await mode(p),initial);
      await seed(p,[{title:'Check',date:TUE,col:'later'}]);
      const before = await disk(p);
      await press(p,'الإعدادات');
      for (const d of ['spacious','compact','comfortable','spacious']) {
        await p.locator('[data-key="pick-density"] label:has(input[value="'+d+'"])').click();
        await saves(p);
        eq(await mode(p),d);
        eq(await p.locator('dialog[open]').count(),1);
      }
      await reload(p);
      eq(await mode(p),'spacious');
      await press(p,'الإعدادات');
      await btn(p,'استعادة المظهر الافتراضي').click();
      await saves(p);
      eq(await mode(p),initial);
      const after=await disk(p);
      for (const key of ['tasks','events','days','columns']) eq(after[key],before[key]);
    }
  },
  '31 Shared Later across midnight, two directions and scheduling': async ({open}) => {
    const p = await open({now:at(2026,11,10,23,59)});
    await quickAdd(p,'later','One','Two','Three','Four');
    await p.clock.fastForward(70000);
    await settle(p);
    await goDay(p,THU);
    eq(await titles(p,'later'),['One','Two','Three','Four']);
    await drag(p,card(p,'One'),inside(p,'todo'));
    eq(await titles(p,'todo'),['One']);
    await goDay(p,WED);
    eq(await titles(p,'todo'),[]);
    eq(await titles(p,'later'),['Two','Three','Four']);
    await goDay(p,THU);
    await drag(p,card(p,'One'),inside(p,'later'));
    await prefer(p,{language:'en',density:'comfortable'});
    await drag(p,card(p,'Two'),dayCell(p,TUE));
    await goDay(p,TUE);
    eq(await titles(p,'todo'),['Two']);
    await goDay(p,THU);
    await card(p,'Three').locator('.check').click(); await saves(p);
    eq(await titles(p,'done'),['Three']);
    await p.locator('.toast-btn').filter({hasText:'Undo'}).last().click(); await saves(p);
    eq(await titles(p,'done'),[]);
    await card(p,'Three').locator('.check').click(); await saves(p);
    await card(p,'Three').locator('.check').click(); await saves(p);
    await reload(p);
    eq((await titles(p,'later')).sort(),['Four','One','Three']);
    eq((await disk(p)).tasks.length,4);
  },
  '33 Later details and date picker keep Inbox independent': async ({open}) => {
    const p=await open();
    await prefer(p,{language:'en'});
    await seed(p,[{title:'Draft',date:TUE,col:'later'}, {title:'Inbox',date:null}]);
    await goDay(p,THU);
    await card(p,'Draft').locator('.card-title').click();
    await p.locator('dialog[open] select:has(option[value="later"])').selectOption('doing');
    await btn(p,'Save').click();
    await saves(p);
    eq(await titles(p,'doing'),['Draft']);
    await card(p,'Draft').locator('.card-title').click();
    await p.locator('dialog[open] select:has(option[value="later"])').selectOption('later');
    await btn(p,'Save').click();
    await saves(p);
    await goDay(p,WED);
    eq(await titles(p,'later'),['Draft']);
    const data=await disk(p);
    eq(data.tasks.filter(x=>!x.date && !x.columnId).map(x=>x.title),['Inbox']);
    eq(data.tasks.find(x=>x.title==='Draft').date,null);
    eq(data.events.find(e=>e.type==='stage').from.date,THU);
  },
  '32 IndexedDB v1 upgrade, previous preferences, titles and pins': async ({open}) => {
    const p = await open();
    const ids = await seed(p,[{title:'A',date:THU},{title:'A',date:TUE},{title:'Inbox',date:null}]);
    await prefer(p,{theme:'light',language:'en'});
    const dump=await disk(p);
    for(const task of dump.tasks) if(ids.slice(0,2).includes(task.id)) task.columnId='later';
    dump.days=[{id:TUE,pins:[ids[1]]}];
    delete dump.meta.find(m=>m.id==='prefs').density;
    // A separate database in this isolated profile exercises the real versionchange path.
    const result=await p.evaluate(async data=>{
      const {Store}=await import('/js/data/store.js');
      const name='upgrade-fixture';
      await new Promise((resolve,reject)=>{
        const req=indexedDB.open(name,1);
        req.onupgradeneeded=()=>{
          for(const [store,rows] of Object.entries(data)){
            const os=req.result.createObjectStore(store,{keyPath:'id'});
            if(store==='events'){os.createIndex('type','type');os.createIndex('task','taskId');}
            for(const row of rows) os.put(row);
          }
        };
        req.onsuccess=()=>{req.result.close();resolve();}; req.onerror=()=>reject(req.error);
      });
      const live=new Store(name);
      await live.open();
      const first=await live.dump();
      live.db.close();
      const second=new Store(name);
      await second.open();
      const again=await second.dump();
      second.db.close();
      return {first,again};
    },dump);
    eq(result.first,result.again);
    const {tasks,events,days,meta}=result.first;
    eq(tasks.filter(t=>t.columnId==='later').sort((a,b)=>a.rank.localeCompare(b.rank)).map(t=>[t.id,t.date]),[[ids[1],null],[ids[0],null]]);
    eq(tasks.find(t=>t.title==='Inbox').columnId,null);
    eq(events.filter(e=>e.type==='globalize').map(e=>e.from.date).sort(),[TUE,THU]);
    eq(days[0].pins,[]);
    eq(meta,dump.meta);
  },
};
