// Запуск из корня проекта: node _checks/gallery.cjs [--live]
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');
const {chromium, webkit} = require('playwright');

const live = process.argv.includes('--live');
const base = live ? 'https://artchernobay.ru/' : pathToFileURL(resolve('index.html')).href;
const expected = {'night-post': 4, 'not-a-robot': 7, 'not-a-house': 7, 'japan-vibe': 7};

async function checkFrame(page, index, total) {
  // Дождаться смены кадра и реального окончания перехода, не отключая анимацию.
  await page.waitForFunction(i => document.querySelectorAll('.sdot')[i]?.classList.contains('active'), index);
  await page.waitForFunction(() => [...document.querySelectorAll('.sframe')].every(el =>
    !el.getAnimations().some(a => a.playState === 'running')));
  const frames = await page.locator('.sframe').evaluateAll(nodes => nodes.map(el => {
    const r = el.getBoundingClientRect();
    const media = el.firstElementChild;
    return {
      w:r.width, h:r.height, top:r.top, bottom:r.bottom, opacity:Number(getComputedStyle(el).opacity),
      mediaHeight:media.offsetHeight, loaded:!!(media.naturalWidth || media.videoWidth)
    };
  }));
  const active = frames[index];
  const stage = await page.locator('.stack-stage').boundingBox();
  const label = page.url() + ' #' + (index + 1);
  assert.equal(frames.length, total, label);
  assert.ok(active.loaded && active.opacity > 0.95, label + ' — пустой кадр');
  assert.ok(active.w >= 0.7 * Math.min(stage.width,stage.height) &&
    active.h >= 0.55 * Math.min(stage.width,stage.height), label + ' — кадр сжался');
  assert.ok(active.top >= stage.y && active.bottom <= stage.y + stage.height, label + ' — кадр вне сцены');
  for (const i of [index - 1, index + 1]) {
    const strip = frames[i];
    if (!strip) continue;
    assert.ok(strip.opacity > 0 && strip.w > active.w * 0.85 &&
      strip.h > 4 && strip.h < active.h * 0.2, label + ' — пропала широкая полоса');
    assert.ok(Math.abs(strip.mediaHeight - active.h) < 2, label + ' — сжалось само медиа');
    assert.ok(i < index ? strip.bottom < active.top : strip.top > active.bottom, label + ' — кадры перекрыты');
  }
}

async function run(engine) {
  const useChrome = engine === chromium && !existsSync(chromium.executablePath());
  const browser = await engine.launch(useChrome ? {channel:'chrome'} : {});
  try {
    const page = await browser.newPage({viewport:{width:1917, height:1071}});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    if (!live) await page.route(/^https?:/, route => route.abort());
    await page.goto(base);
    const projects = await page.evaluate(() => CASES.filter(c => c.cat === '3d'));
    for (const slug of Object.keys(expected)) assert.ok(projects.some(p => p.slug === slug), slug);
    for (const c of projects) {
      assert.equal(c.title, c.title.toUpperCase());
      await page.goto('about:blank');
      await page.goto(new URL('case.html#' + c.slug, base).href);
      assert.equal(await page.locator('.stack-title').innerText(), c.title);
      const count = await page.locator('.sframe').count();
      if (expected[c.slug]) assert.equal(count, expected[c.slug], c.slug);
      if (!count) {
        assert.equal(await page.locator('.stack-hint,.stack-dots,.stack-count').count(), 0);
        assert.equal(await page.locator('.stack-stage > img,.stack-stage > video').count(), 1);
        continue;
      }
      await page.waitForFunction(() => [...document.querySelectorAll('.sframe img')].every(im => im.naturalWidth));
      if (await page.locator('.sframe:first-child video').count()) {
        await page.waitForFunction(() => document.querySelector('.sframe video').currentTime > 0);
      }
      await checkFrame(page, 0, count);
      await page.mouse.move(900, 520);
      for (let i = 1; i < count; i++) {
        await page.mouse.wheel(0, 120);
        await checkFrame(page, i, count);
      }
      await page.keyboard.press('ArrowUp');
      await checkFrame(page, count - 2, count);
      await page.locator('.sdot').first().click();
      await checkFrame(page, 0, count);
      await page.setViewportSize({width:390, height:844});
      await page.waitForFunction(() => document.querySelector('.sframe').offsetWidth < innerWidth);
      for (let i = 1; i <= 2; i++) {
        await page.mouse.move(175, 490);
        await page.mouse.down();
        await page.mouse.move(175, 424, {steps:5});
        await page.mouse.up();
        await checkFrame(page, i, count);
      }
      await page.setViewportSize({width:1917, height:1071});
      await page.waitForFunction(() => document.querySelector('.sframe').offsetWidth > 600);
      await checkFrame(page, 2, count);
      console.log(engine.name(), c.title, 'OK');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

Promise.all([run(webkit),run(chromium)]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
