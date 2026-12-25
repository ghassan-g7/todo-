import { answer, cardMenu, disk, eq, goDay, pick, prefer, reload, saves, seed, shot, titles, topDialog, TUE, WED } from './lib.mjs';

const fit = async (p) => eq(await p.locator('dialog[open], .dlg-body, .quick').evaluateAll(els => els.every(e => e.scrollWidth <= e.clientWidth + 1)), true);
const start = async (p, title) => {
  await p.locator('.new-btn').click();
  const d = topDialog(p);
  await d.locator('.title-input').fill(title);
  await d.locator('.repeat-tabs button').nth(1).click();
  return d;
};
const makeTemplate = async p => {
  await seed(p, [{ title: 'تدريب الكتابة', date: TUE, steps:[1, 3], estimate:30, cover:{type:'color',color:'blue'} }]);
  await cardMenu(p, 'تدريب الكتابة', 'حفظ كقالب');
  await answer(p, 'حفظ');
  await p.locator('.toast-x').first().click();
};
export default {
  'repeat-create': async ({open}) => {
    const p = await open({width:1280,height:660});
    const d = await start(p,'مراجعة الدرس');
    await d.getByLabel('كل كم يوم؟').fill('٣');
    await d.getByLabel('عمود النسخ القادمة').selectOption('doing');
    await d.getByLabel('نهاية التكرار').selectOption('count');
    await d.getByLabel('عدد المرات').fill('٢');
    await fit(p); await shot(p, 'repeat');
    await answer(p,'إضافة');
    eq(await titles(p,'todo'),['مراجعة الدرس']);
    await goDay(p,WED);
    eq(await titles(p,'doing'),[]);
    await goDay(p,'2026-11-13');
    await p.locator('[data-lane="doing"] .card').waitFor();
    eq(await titles(p,'doing'),['مراجعة الدرس']);
    await reload(p);
    eq((await disk(p)).tasks.length,2);
    await p.locator('.card-title').click();
    eq(await topDialog(p).getByLabel('عدد المرات').inputValue(),'١');
    await topDialog(p).getByLabel('عمود النسخ القادمة').selectOption('todo');
    await answer(p,'حفظ');
    eq((await disk(p)).series[0].segments.at(-1).fields.columnId,'todo');
  },
  'repeat-templates': async ({open}) => {
    const p = await open({width:1280,height:660});
    await makeTemplate(p);
    await p.locator('[data-focus="add-later"]').click();
    await p.locator('.quick-template select').selectOption({label:'تدريب الكتابة'});
    await fit(p); await shot(p,'quick-template');
    await p.locator('.quick-input').press('Enter'); await saves(p);
    const task=(await disk(p)).tasks.find(x=>x.columnId==='later');
    eq([task.title,task.date,task.estimate,task.cover.color],['تدريب الكتابة',null,30,'blue']);
    eq(task.checklist.map(x=>x.done),[false,false,false]);
    eq(await p.locator('.quick-template select').inputValue(),'');
    await p.locator('[data-focus="add-doing"]').click();
    await p.locator('.quick-input').fill('تدريب يومي');
    await p.locator('.quick-template select').selectOption({label:'تدريب الكتابة'});
    await p.locator('.quick-repeat').click();
    await answer(p,'إضافة');
    eq(await p.locator('.quick').count(),0);
    await goDay(p,WED);
    await p.locator('[data-lane="doing"] .card').waitFor();
    const next=(await disk(p)).tasks.find(x=>x.date===WED);
    eq([next.title,next.estimate,next.cover.color],['تدريب يومي',30,'blue']);
  },
  'repeat-date': async ({open}) => {
    const p=await open({width:1366,height:768});
    const d=await start(p,'مهمة مؤقتة');
    await d.getByLabel('نهاية التكرار').selectOption('date');
    await pick(p,WED);
    await answer(p,'إضافة');
    await goDay(p,WED);
    await p.locator('.card-title').waitFor();
    eq(await titles(p,'todo'),['مهمة مؤقتة']);
    await goDay(p,'2026-11-12');
    eq(await titles(p,'todo'),[]);
    await p.locator('[data-focus="add-todo"]').click();
    await p.locator('.quick-empty').click();
    await p.locator('.toast-text').filter({hasText:'لا توجد قوالب'}).waitFor();
  },
  'repeat-mobile': async ({open}) => {
    const p=await open({width:360,height:780,mobile:true});
    await makeTemplate(p);
    const d=await start(p,'تمرين');
    await d.getByLabel('نهاية التكرار').selectOption('count');
    await d.getByLabel('عدد المرات').fill('۰');
    await answer(p,'إضافة');
    eq((await disk(p)).series.length,0);
    await d.getByLabel('عدد المرات').fill('۳');
    await d.locator('.repeat-note').scrollIntoViewIfNeeded();
    await fit(p); await shot(p,'mobile-repeat');
    await answer(p,'إضافة');
    await prefer(p,{language:'en',theme:'light'});
    await p.locator('[data-focus="add-todo"]').click();
    await p.locator('.quick-template select').selectOption({label:'تدريب الكتابة'});
    await fit(p);
    await p.locator('.quick-repeat').click();
    await p.getByRole('button',{name:'Weekly',exact:true}).click();
    await p.getByLabel('Repeat ends').selectOption('count');
    await fit(p);await shot(p,'en-repeat');
    await answer(p,'Add');
    eq((await disk(p)).series.length,2);
  },
};
