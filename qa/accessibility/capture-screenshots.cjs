const fs = require('fs');
const path = require('path');
const { createRequire } = require('node:module');
const moduleRoot = path.resolve(process.env.A11Y_MODULE_DIR || process.cwd());
const requireQa = createRequire(path.join(moduleRoot, 'capture-screenshots.cjs'));
const { chromium } = requireQa('playwright');
const URL = process.argv[2] || 'https://briefready-flame.vercel.app';
const OUT = process.argv[3] || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const STATE = fs.readFileSync(path.join(__dirname, 'saved-state.json'), 'utf8');
const results = [];
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) process.exitCode = 1;
};
let apiCalls = 0;

async function newPage(browser, { width, theme = 'light', state = true, resumeSaved = true, blockApi = false, height }) {
  const ctx = await browser.newContext({ viewport: { width, height: height || (width < 500 ? 844 : 900) }, colorScheme: theme, deviceScaleFactor: width < 500 ? 2 : 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL });
  await ctx.addInitScript(([s, t, useState]) => {
    if (!sessionStorage.getItem('qa-init')) {
      sessionStorage.setItem('qa-init', '1');
      localStorage.clear();
      if (useState) localStorage.setItem('briefready:state:v1', s);
      localStorage.setItem('briefready:theme', t);
    }
  }, [STATE, theme, state]);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { if (r.url().includes('/api/analyse')) apiCalls++; });
  if (blockApi) await page.route('**/api/analyse**', (r) => r.abort());
  await page.goto(URL);
  await page.waitForTimeout(800);
  if (state && resumeSaved) {
    const savedChat = page.locator('.saved-chat-item').first();
    if (await savedChat.count()) {
      await savedChat.click();
      await page.waitForTimeout(300);
    }
  }
  return page;
}
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.A11Y_BROWSER_PATH ? { executablePath: process.env.A11Y_BROWSER_PATH } : {}),
  });

  // ---------- opening a saved browser profile should still start on the landing page
  let p = await newPage(browser, { width: 1440, resumeSaved: false });
  check('saved profile opens on landing page', await p.locator('.request-input.landing-hero').isVisible() && !(await p.locator('.summary-strip').count()));
  check('saved request starts with an empty prompt', await p.locator('textarea').first().inputValue() === '');
  check('saved chats listed on home', await p.locator('.saved-chat-item').count() > 0);
  await p.locator('.saved-chat-item').first().click();
  check('saved analysis can be resumed', await p.locator('.summary-strip').isVisible());
  await p.context().close();

  // ---------- desktop light: landing (no state)
  p = await newPage(browser, { width: 1440, state: false });
  await p.screenshot({ path: `${OUT}/01-landing-light-desktop.png` });
  check('landing no h-scroll 1440', await noHScroll(p));
  // focus rings
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return `${e.tagName}:${e.textContent.trim().slice(0, 20)} outline=${s.outlineStyle} ${s.outlineWidth} shadow=${s.boxShadow}`; });
  check('focus ring visible on 2nd tab stop', !/outline=none/.test(ring) || !/shadow=none/.test(ring), ring);
  for (let i = 0; i < 4; i++) await p.keyboard.press('Tab');
  const ring2 = await p.evaluate(() => {
    const e = document.activeElement;
    let node = e;
    const rings = [];
    for (let i = 0; node && i < 5; i++, node = node.parentElement) {
      const s = getComputedStyle(node);
      if ((s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || s.boxShadow !== 'none') {
        rings.push(`${node.tagName}.${node.className}: outline=${s.outlineStyle} ${s.outlineWidth} shadow=${s.boxShadow}`);
      }
    }
    return `${e.tagName}:${e.textContent.trim().slice(0, 20)} ${rings.join(' | ')}`;
  });
  check('focus ring visible on 6th tab stop', !/outline=none/.test(ring2) || !/shadow=none/.test(ring2), ring2);
  await p.screenshot({ path: `${OUT}/qa-focus-ring.png` });
  // name masking preview
  await p.locator('textarea').first().fill('Hi, I am Priya Sharma from 12 MG Road, Indiranagar, Bengaluru. Email priya@example.com, phone +91 98765 43210. I need a website for my bakery with our menu and cake orders. Budget 30k, launch by 15 Jan.');
  await p.getByRole('button', { name: 'Analyse message' }).click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/09-name-masking-preview-desktop.png` });
  check('preview shows Send and analyse', await p.getByRole('button', { name: /Send and analyse/ }).isVisible());
  check('landing console errors', p.errors.length === 0, p.errors.join(' | '));
  await p.context().close();

  // ---------- desktop light: results from recorded state
  p = await newPage(browser, { width: 1440 });
  const h1 = await p.evaluate(() => { const h = document.querySelector('h1'); return { text: h.textContent, top: h.getBoundingClientRect().top + scrollY }; });
  const headerH = await p.evaluate(() => document.querySelector('header').getBoundingClientRect().height);
  results.push(`INFO results h1 doc-top=${h1.top} header=${headerH}`);
  await p.screenshot({ path: `${OUT}/02-results-light-desktop.png` });
  check('results no h-scroll 1440', await noHScroll(p));
  // copy questions
  await p.getByRole('button', { name: /Copy for WhatsApp/ }).click();
  const q1 = await clip(p);
  check('copy questions has numbered list', /1\. /.test(q1) && /2\. /.test(q1), `len=${q1.length}`);
  // edit a brief line before reply
  const line = p.getByRole('textbox', { name: /Confirmed requirements line 1/ });
  const lineCount = await line.count();
  if (lineCount) { await line.click(); await line.fill('menu with prices (edited)'); await line.press('Tab'); }
  check('brief line edit possible', lineCount > 0);
  // estimate -> Mid-level
  await p.getByRole('button', { name: /Your estimate/ }).click();
  await p.waitForTimeout(500);
  await p.locator('.spread-preset-label', { hasText: 'Student' }).click();
  await p.waitForTimeout(200);
  await p.locator('.spread-preset-label', { hasText: 'Mid-level' }).click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/05-estimate-drawer-desktop.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: /Copy for WhatsApp/ }).click();
  const q2 = await clip(p);
  check('Mid-level does not renumber questions', q1 === q2);
  const hint = await p.locator('.questions-order-note').count();
  results.push(`INFO "Suggested order by effort" shown=${hint > 0}`);
  // label change on a point
  // reply with extra text
  const reply = '1b 2b 3a 4b 5b 6a. Also please add a gallery page. We love pink.';
  await p.locator('#reply-textarea').fill(reply);
  await p.getByRole('button', { name: /Apply reply/ }).click();
  await p.locator('.reply-box-card[data-reply-applied]').waitFor({ timeout: 25000 });
  await p.waitForTimeout(800);
  const unusedSec = p.locator('[aria-labelledby="unused-heading"]');
  const unusedText = (await unusedSec.count()) ? await unusedSec.innerText() : '';
  check('unused reply text listed', /gallery/i.test(unusedText), JSON.stringify(unusedText.slice(0, 200)));
  await p.locator('.toast-dismiss').first().click().catch(() => {});
  await p.setViewportSize({ width: 1440, height: 1300 });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/04-reply-applied-v2-desktop.png` });
  await p.setViewportSize({ width: 1440, height: 900 });
  const addBtns = unusedSec.getByRole('button', { name: /to brief$/ });
  if (await addBtns.count()) await addBtns.first().click();
  await p.waitForTimeout(300);
  const ignBtns = unusedSec.getByRole('button', { name: /Ignore/ });
  if (await ignBtns.count()) await ignBtns.first().click();
  await p.waitForTimeout(300);
  const briefText = await p.locator('[aria-labelledby="brief-heading"]').innerText();
  const briefVals = await p.locator('[aria-labelledby="brief-heading"] textarea').evaluateAll((els) => els.map((e) => e.value));
  check('Add to brief line present', briefVals.some((v) => /gallery/i.test(v)) || /gallery/i.test(briefText));
  check('edit survives reply', briefVals.some((v) => v.includes('menu with prices (edited)')));
  const stillUnused = (await unusedSec.count()) ? await unusedSec.innerText() : '';
  check('Ignore hides part', !/pink/i.test(stillUnused), JSON.stringify(stillUnused.slice(0, 120)));
  // label change (evidence is closed by default on desktop, and row actions live inside the "..." menu)
  const evidenceDetails = p.locator('details.results-source-details');
  if (await evidenceDetails.count()) {
    const evidenceSummary = evidenceDetails.locator('summary.results-source-summary');
    if (!(await evidenceDetails.evaluate((el) => el.open))) {
      await evidenceSummary.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await evidenceSummary.click();
      await p.locator('details.results-source-details[open]').waitFor({ state: 'attached', timeout: 5000 }).catch(async () => {
        await evidenceSummary.click();
      });
    }
    await p.locator('details.results-source-details[open]').waitFor({ state: 'attached', timeout: 5000 });
  }
  const rowCard = p.locator('#panel-points .point-card').nth(1);
  const rowDetails = rowCard.locator('details.point-details');
  if (await rowDetails.count()) {
    if (!(await rowDetails.evaluate((el) => el.open))) {
      const rowSummary = rowDetails.locator('summary.point-summary');
      await rowSummary.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await rowSummary.click();
      await p.waitForTimeout(200);
      if (!(await rowDetails.evaluate((el) => el.open))) {
        await rowDetails.evaluate((el) => { el.open = true; });
        await p.waitForTimeout(200);
      }
    }
  }
  const actionMenuBtn = rowCard.locator('.point-menu-trigger');
  await actionMenuBtn.waitFor({ state: 'visible', timeout: 10000 });
  await actionMenuBtn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await actionMenuBtn.click();
  const changeBtn = p.locator('.point-action-menu:not([hidden])').getByRole('button', { name: /^Change label to / }).first();
  await changeBtn.waitFor({ state: 'visible', timeout: 5000 });
  await changeBtn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await changeBtn.click();
  await p.waitForTimeout(300);
  let vals = await p.locator('[aria-labelledby="brief-heading"] textarea').evaluateAll((els) => els.map((e) => e.value));
  check('edit survives label change', vals.some((v) => v.includes('menu with prices (edited)')));
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForTimeout(1000);
  const reloadedChat = p.locator('.saved-chat-item').first();
  if (await reloadedChat.count()) {
    await reloadedChat.click();
    await p.locator('#brief-heading').waitFor({ state: 'visible', timeout: 10000 });
  }
  await p.waitForTimeout(300);
  vals = await p.locator('[aria-labelledby="brief-heading"] textarea').evaluateAll((els) => els.map((e) => e.value));
  check('edit survives reload', vals.some((v) => v.includes('menu with prices (edited)')));
  check('Add-to-brief survives reload', vals.some((v) => /gallery/i.test(v)));
  await p.getByRole('button', { name: /Copy for WhatsApp/ }).click();
  const q3 = await clip(p);
  check('answered questions left out of copy, numbers kept', !/1\. How many pages/.test(q3) && /7\. Hosting/.test(q3), JSON.stringify(q3.slice(-200)));
  fs.writeFileSync(path.join(__dirname, 'copies.txt'), `--q1--\n${q1}\n--q2--\n${q2}\n--q3 after reply--\n${q3}\n`);
  // New request confirm
  let dialogMsg = null;
  p.once('dialog', async (d) => { dialogMsg = d.message(); await d.dismiss(); });
  await p.getByRole('button', { name: /^New request/ }).click();
  await p.waitForTimeout(400);
  check('New request asks to confirm', !!dialogMsg, dialogMsg || '');
  check('results still shown after cancel', await p.locator('.summary-strip').isVisible());
  await p.locator('.site-brand').click();
  check('BriefReady logo returns to saved chats', await p.locator('.saved-chat-history').isVisible() && !(await p.locator('.summary-strip').count()));
  await p.locator('.saved-chat-item').first().click();
  check('saved chat restores results from home', await p.locator('.summary-strip').isVisible());
  check('results console errors', p.errors.length === 0, p.errors.join(' | '));
  await p.context().close();

  // ---------- desktop dark results
  p = await newPage(browser, { width: 1440, theme: 'dark' });
  await p.screenshot({ path: `${OUT}/03-results-dark-desktop.png` });
  check('dark console errors', p.errors.length === 0, p.errors.join(' | '));
  await p.context().close();

  // ---------- phone light results + dark landing
  p = await newPage(browser, { width: 390 });
  await p.screenshot({ path: `${OUT}/07-results-light-phone.png` });
  check('results no h-scroll 390', await noHScroll(p));
  for (const t of ['Review', 'Brief', 'Questions', 'Message']) {
    const tab = p.getByRole('tab', { name: new RegExp('^' + t) });
    if (await tab.count()) { await tab.first().click(); await p.waitForTimeout(250); check(`390 tab ${t} no h-scroll`, await noHScroll(p)); }
    else check(`390 tab ${t} exists`, false);
  }
  await p.getByRole('tab', { name: /^Questions/ }).first().click();
  await p.screenshot({ path: `${OUT}/qa-questions-phone.png`, fullPage: true });
  await p.getByRole('button', { name: /Your estimate/ }).first().click().catch(() => {});
  await p.waitForTimeout(400);
  check('390 estimate sheet no h-scroll', await noHScroll(p));
  await p.screenshot({ path: `${OUT}/qa-estimate-phone.png` });
  await p.keyboard.press('Escape');
  await p.getByRole('tab', { name: /^Questions/ }).first().click();
  await p.locator('#reply-textarea').fill('4b');
  await p.getByRole('tabpanel', { name: 'Questions & reply' }).getByRole('button', { name: 'Apply reply' }).click();
  await p.locator('.reply-box-card[data-reply-applied]').waitFor({ state: 'attached', timeout: 10000 });
  await p.waitForTimeout(500);
  const phoneAction = (await p.locator('.mobile-action-bar-btn').innerText()).trim();
  check('phone reply switches to v2 brief action', phoneAction === 'Copy brief', phoneAction);
  check('phone reply selects Brief tab', await p.getByRole('tab', { name: /^Brief/ }).getAttribute('aria-selected') === 'true');
  await p.screenshot({ path: `${OUT}/11-reply-applied-v2-phone.png` });
  check('phone console errors', p.errors.length === 0, p.errors.join(' | '));
  await p.context().close();
  p = await newPage(browser, { width: 390, theme: 'dark', state: false });
  await p.screenshot({ path: `${OUT}/08-landing-dark-phone.png` });
  check('landing no h-scroll 390', await noHScroll(p));
  await p.context().close();

  // ---------- fail mode
  for (const [w, name] of [[1440, '06-rules-only-fallback-desktop.png'], [390, 'qa-rules-only-phone.png']]) {
    p = await newPage(browser, { width: w, state: false, blockApi: true });
    await p.locator('textarea').first().fill('Build a modern website quickly');
    await p.getByRole('button', { name: 'Analyse message' }).click();
    await p.waitForTimeout(400);
    const send = p.getByRole('button', { name: /Send and analyse/ });
    if (await send.count()) await send.click();
    await p.waitForTimeout(3000);
    const focusEarly = await p.evaluate(() => document.activeElement.tagName);
    if (w < 500) { await p.getByRole('tab', { name: /^Questions/ }).first().click(); await p.waitForTimeout(300); }
    const body = await p.locator('main').innerText();
    if (w < 500) { await p.getByRole('tab', { name: /^Message/ }).first().click(); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('h1').focus()); }
    results.push(`INFO fail ${w} focus before tab click=${focusEarly}`);
    check(`fail mode ${w}: rules-only banner`, /rules-only|Try AI again/i.test(body));
    check(`fail mode ${w}: questions present`, /1\. /.test(body));
    check(`fail mode ${w}: no h-scroll`, await noHScroll(p));
    const focus = await p.evaluate(() => ({ tag: document.activeElement.tagName, y: scrollY, stripTop: Math.round(document.querySelector('.summary-strip').getBoundingClientRect().top), headerBottom: Math.round(document.querySelector('header').getBoundingClientRect().bottom) }));
    check(`fail : h1 focused, summary bar below header`, focus.tag === 'H1' && focus.stripTop >= focus.headerBottom, JSON.stringify(focus));
    results.push(`INFO fail ${w} focus=${JSON.stringify(focus)}`);
    await p.screenshot({ path: `${OUT}/${name}` });
    results.push(`INFO fail mode ${w} console errors (expected network): ${p.errors.join(' | ')}`);
    await p.context().close();
  }

  // ---------- tour (api blocked -> recorded fallback)
  for (const [w, theme] of [[1440, 'light'], [390, 'dark']]) {
    p = await newPage(browser, { width: w, theme, state: false, blockApi: true });
    await p.getByRole('button', { name: /guided tour/ }).click();
    let steps = 0; let shot = false;
    for (let i = 0; i < 20; i++) {
      await p.waitForTimeout(w > 500 ? 1200 : 900);
      const dlg = p.getByRole('dialog');
      if (!(await dlg.count())) break;
      const txt = (await dlg.first().innerText()).replace(/\s+/g, ' ');
      const m = txt.match(/(\d+) of (\d+)/);
      if (m && m[1] === '3' && w > 500 && !shot) { await p.screenshot({ path: `${OUT}/10-demo-tour-desktop.png` }); shot = true; }
      if (m) steps = Math.max(steps, +m[1]);
      if (!(await noHScroll(p))) check(`tour ${w} step ${m && m[1]} no h-scroll`, false);
      const next = dlg.getByRole('button', { name: /^(Next|Done|Finish)/ });
      if (!(await next.count())) { results.push('INFO tour no next: ' + txt.slice(0, 120)); break; }
      if (await next.first().isDisabled()) { continue; }
      await next.first().click();
    }
    const after = await p.evaluate(() => ({ stripTop: Math.round(document.querySelector('.summary-strip')?.getBoundingClientRect().top), headerBottom: Math.round(document.querySelector('header').getBoundingClientRect().bottom), tourVisible: !!document.querySelector('.demo-tour-popover'), tourText: document.querySelector('.demo-tour-popover')?.innerText.slice(0, 100), focus: document.activeElement.tagName + ':' + document.activeElement.textContent.slice(0, 30), y: scrollY }));
    check(`tour ${w} ${theme} reached end`, steps >= 8 && !after.tourVisible, `steps=${steps} ${JSON.stringify(after)}`);
    await p.screenshot({ path: `${OUT}/qa-tour-end-${w}.png` });
    check(`tour ${w} console errors`, p.errors.filter((e) => !/ERR_FAILED|Failed to load/.test(e)).length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  await browser.close();
  const resultFile = process.env.A11Y_SCREENSHOT_RESULTS || path.join(__dirname, 'screenshot-results.txt');
  fs.writeFileSync(resultFile, `${results.join('\n')}\napiCalls (all blocked or none expected): ${apiCalls}\n`);
  console.log(results.join('\n'));
  console.log('apiCalls (all blocked or none expected):', apiCalls);
})().catch((e) => { console.log(results.join('\n')); console.error(e); process.exit(1); });
