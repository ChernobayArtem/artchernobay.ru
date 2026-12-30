// Запуск из корня проекта: node _checks/gallery.cjs [--live]
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');
const {chromium, webkit} = require('playwright');

const live = process.argv.includes('--live');
const base = live ? 'https://artchernobay.ru/' : pathToFileURL(resolve('index.html')).href;
const expected = {
  'japan-vibe': 7, 'night-post': 4, 'not-a-robot': 7, 'not-a-plane': 7,
  'not-a-flag': 4, 'not-a-house': 7, ruins: 5, 'coffee-shop': 4,
  presents: 3, 'hawaiian-island': 6, 'forest-road': 6, donuts: 3
};

// Рамка сохраняет полную высоту. Измеряем часть, которую открывает clip-path.
function visibleFrames() {
  return [...document.querySelectorAll('.sframe')].map(el => {
    const r = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const crop = css.clipPath.match(/^inset\(0px 0px ([\d.]+)px/);
    const h = r.height * (1 - (crop ? Number(crop[1]) / el.offsetHeight : 0));
    const media = el.firstElementChild;
    return {
      w:r.width, h, top:r.top, bottom:r.top+h, opacity:Number(css.opacity),
      mediaHeight:media.offsetHeight, loaded:!!(media.naturalWidth || media.videoWidth)
    };
  });
}

async function checkFrame(page, index, total) {
  // Дождаться смены кадра и реального окончания перехода, не отключая анимацию.
  await page.waitForFunction(i => document.querySelectorAll('.sdot')[i]?.classList.contains('active'), index);
  await page.waitForFunction(() => !document.querySelector('.stack-stage[data-moving]') &&
    [...document.querySelectorAll('.sframe')].every(el =>
    !el.getAnimations().some(a => a.playState === 'running')));
  const frames = await page.evaluate(visibleFrames);
  const active = frames[index];
  const stage = await page.locator('.stack-stage').boundingBox();
  const label = page.url() + ' #' + (index + 1);
  assert.equal(frames.length, total, label);
  assert.ok(active.loaded && active.opacity > 0.95, label + ' — пустой кадр');
  assert.ok(active.w >= 0.7 * Math.min(stage.width,stage.height) &&
    active.h >= 0.55 * Math.min(stage.width,stage.height), label + ' — кадр сжался');
  assert.ok(active.top >= stage.y && active.bottom <= stage.y + stage.height, label + ' — кадр вне сцены');
  const video = page.locator('.sframe video');
  if (await video.count()) {
    await page.waitForFunction(i => [...document.querySelectorAll('.sframe')].every((frame,j) => {
      const v = frame.querySelector('video');
      return !v || (i === j ? !v.paused && v.currentTime > 0 : v.paused);
    }), index);
  }
  for (const i of [index - 1, index + 1]) {
    const strip = frames[i];
    if (!strip) continue;
    assert.ok(strip.opacity > 0 && strip.w > active.w * 0.85 &&
      strip.h > 4 && strip.h < active.h * 0.2, label + ' — пропала широкая полоса');
    assert.ok(Math.abs(strip.mediaHeight - active.h) < 2, label + ' — сжалось само медиа');
    assert.ok(i < index ? strip.bottom < active.top : strip.top > active.bottom, label + ' — кадры перекрыты');
  }
}

async function checkMotion(page, count) {
  // Замеряем промежуточные кадры. Проверки конечного размера недостаточно.
  await page.evaluate(() => {
    window.samples = [];
    const container = document.querySelector('.stack-stage');
    const stage = container.getBoundingClientRect();
    function sample() {
      const frames = window.visibleFrames();
      const [a,b] = frames;
      const inside = frames.every(f => f.opacity === 0 || (f.top >= stage.top-1 && f.bottom <= stage.bottom+1));
      const clear = ['::before','::after'].every(pseudo => {
        const style = getComputedStyle(container,pseudo);
        return style.content === 'none' || style.content === 'normal' || style.display === 'none';
      });
      window.samples.push([a.top,a.bottom,b.top,b.bottom,b.h,inside,clear]);
      window.sampling = requestAnimationFrame(sample);
    }
    sample();
  });
  await page.mouse.wheel(0,120);
  await checkFrame(page,1,count);
  const samples = await page.evaluate(() => {
    cancelAnimationFrame(window.sampling);
    return window.samples;
  });
  const gap = samples[0][2] - samples[0][1];
  assert.ok(samples.every(s => s[6]), 'При прокрутке осталась неподвижная подложка');
  assert.ok(samples.every(s => s[5]), 'Полоса попала на заголовок или кнопки');
  assert.ok(samples.some(s => s[4] > samples[0][4]+1 && s[4] < samples.at(-1)[4]-1),
    'Пропущена анимация');
  for (let i=1; i<samples.length; ++i) {
    const r=samples[i], prev=samples[i-1];
    assert.ok(r.slice(0,4).every((v,k) => v <= prev[k]+1) && r[4] >= prev[4]-1,
      'Обратный рывок при раскрытии кадра');
    assert.ok(Math.abs(r[2]-r[1]-gap) < 1, 'Меняется зазор между кадрами');
  }
  // От второго кадра возвращаемся на первый, разворачиваясь во время анимации.
  let index=1;
  for (const dir of [1,-1,1,-1,-1,-1,1,-1]) {
    await page.mouse.wheel(0,120*dir);
    index = Math.max(0, Math.min(count-1,index+dir));
    await page.waitForFunction(i => document.querySelectorAll('.sdot')[i].classList.contains('active'),
      index, {timeout:500});
    await page.waitForTimeout(55);
  }
  await checkFrame(page,0,count);
  // Инерция одного жеста трекпада не должна перелистнуть всю галерею.
  const steps = await page.evaluate(() => {
    const stage = document.querySelector('.stack-stage');
    function send(deltas,deltaMode=0) {
      for (const deltaY of deltas) {
        stage.dispatchEvent(new WheelEvent('wheel',{deltaY,deltaMode,bubbles:true,cancelable:true}));
      }
      return Number(document.querySelector('.sdot.active').dataset.i);
    }
    return [send([1,2,3,14,30,58,32,14,8,2,1]),send([-2,-2,-6,-3,-1]),send([1,1],1),send([-1,-1],1)];
  });
  assert.deepEqual(steps, [1,0,2,0]);
  await checkFrame(page,0,count);

  // Подставляем один поздний кадр, не блокируя браузер тяжёлой работой.
  const firstStep = await page.evaluate(() => {
    const stage = document.querySelector('.stack-stage');
    const before = window.visibleFrames();
    const raf = window.requestAnimationFrame;
    let tick;
    try {
      window.requestAnimationFrame = fn => { tick=fn; return 0; };
      stage.dispatchEvent(new WheelEvent('wheel',{deltaY:120,bubbles:true,cancelable:true}));
    } finally {
      window.requestAnimationFrame = raf;
    }
    tick(performance.now()+120);
    const after = window.visibleFrames();
    return (after[1].h-before[1].h)/(before[0].h-before[1].h);
  });
  assert.ok(firstStep > 0 && firstStep < 0.12, 'Скачок после задержки отрисовки');
  await checkFrame(page,1,count);
  await page.keyboard.press('ArrowUp');
  await checkFrame(page,0,count);
}

async function run(engine) {
  const useChrome = engine === chromium && !existsSync(chromium.executablePath());
  const browser = await engine.launch(useChrome ? {channel:'chrome'} : {});
  try {
    const page = await browser.newPage({viewport:{width:1917, height:1071}});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript({content:'window.visibleFrames = '+visibleFrames.toString()});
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
        await page.waitForFunction(() => {
          const m = document.querySelector('.stack-stage > img,.stack-stage > video');
          return m.naturalWidth || (m.videoWidth && !m.paused && m.currentTime > 0);
        });
        assert.ok(await page.locator('.stack-stage').evaluate(el => [120,-120].every(deltaY =>
          el.dispatchEvent(new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true})))));
        continue;
      }
      await page.waitForFunction(() => [...document.querySelectorAll('.sframe img')].every(im => im.naturalWidth));
      if (await page.locator('.sframe:first-child video').count()) {
        await page.waitForFunction(() => document.querySelector('.sframe video').currentTime > 0);
      }
      await checkFrame(page, 0, count);
      await page.mouse.move(900, 520);
      await checkMotion(page, count);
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
