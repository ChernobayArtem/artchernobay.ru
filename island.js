(() => {
  const hash = '#hawaiian-island';
  const base = 'cases/3d/hawaiian-island/';
  const cover = base + 'arrival.webp';
  const homeTitle = document.title;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.createElement('dialog');
  if (!dialog.showModal) {
    if (location.hash === hash) location.replace('case.html' + hash);
    return;
  }

  // Координаты меток в процентах от полного кадра island.webp.
  const shots = [
    {id:'island', name:'Остров', alt:'Песчаный остров с пальмами и красным фургоном'},
    {id:'camper', name:'Фургон', alt:'Красный фургон между пальмами и досками для сёрфинга', x:37, y:46, zoom:2.4},
    {id:'surfboards', name:'Доски', alt:'Доски для сёрфинга на крыше фургона и у двери', x:58, y:36, zoom:2.8},
    {id:'guitar', name:'Гитара', alt:'Акустическая гитара в тени пальмы', x:78, y:52, zoom:3.7},
    {id:'beach-chair', name:'Шезлонг', alt:'Полосатый шезлонг у кромки воды', x:58, y:64, zoom:3.2},
    {id:'campfire', name:'Костёр', alt:'Костёр и шезлонг рядом с фургоном', x:70, y:63, zoom:3.2}
  ];
  const paths = {
    back: 'M20 12H4 M11 5l-7 7 7 7',
    prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', skip: 'm6 5 10 7L6 19ZM19 5v14',
    replay: 'M3 4v6h6M3.5 10a8.6 8.6 0 1 1 .8 6',
    map: 'M8 4H4v4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6',
    marks: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    light: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M12 7a5 5 0 1 1 0 10 5 5 0 1 1 0-10',
    dark: 'M20.9 13A9 9 0 1 1 11 3a7.7 7.7 0 0 0 9.9 10Z'
  };
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  dialog.id = 'island';
  dialog.dataset.cover = cover;
  dialog.setAttribute('aria-labelledby', 'island-title');
  dialog.innerHTML = `
    <header class="island-head">
      <button class="island-back" aria-label="Вернуться к работам">${icon('back')}<span>Работы</span></button>
      <h2 class="sg" id="island-title" tabindex="-1" autofocus>HAWAIIAN ISLAND</h2>
      <button class="island-theme" aria-label="Сменить тему"></button>
    </header>
    <div class="island-window">
      <div class="island-stage">
        <div class="island-pictures"></div>
        <div class="island-pins">
          ${shots.slice(1).map(s => `
            <button class="island-pin" aria-label="${s.name}" style="left:${s.x}%;top:${s.y}%">
              <span>${s.name}</span>
            </button>`).join('')}
        </div>
        <img class="island-cover" alt="">
      </div>
    </div>
    <footer class="island-foot">
      <button class="island-skip">Пропустить ${icon('skip')}</button>
      <div class="island-tools">
        <div class="island-nav">
          <button class="island-prev" aria-label="Предыдущий кадр">${icon('prev')}</button>
          <div class="island-label" aria-live="polite" aria-atomic="true"><b></b><small></small></div>
          <button class="island-next" aria-label="Следующий кадр">${icon('next')}</button>
        </div>
        <div class="island-thumbs" role="group" aria-label="Кадры галереи">
          ${shots.map(s => `<button class="island-thumb" aria-label="${s.name}"><img alt=""></button>`).join('')}
        </div>
        <div class="island-actions">
          <button class="island-replay" title="Повторить полёт" aria-label="Повторить полёт">${icon('replay')}<span>Повторить</span></button>
          <button class="island-map"></button>
        </div>
      </div>
    </footer>`;
  document.body.append(dialog);

  const get = name => dialog.querySelector('.island-' + name);
  const stage = get('stage'), poster = get('cover'), pictures = get('pictures');
  const thumbs = [...get('thumbs').children], pins = get('pins'), map = get('map');
  const skip = get('skip'), replay = get('replay'), themeButton = get('theme');
  const card = () => document.querySelector('.case-card[href="' + hash + '"]');
  const focus = el => el.focus({preventScroll:true});
  let index = 0, marks = true, closing = false, drag = null;
  let film = null, timeout = 0, startTimer = 0;
  let transition = [];

  function updateTheme() {
    themeButton.innerHTML = icon(theme === 'dark' ? 'light' : 'dark');
    themeButton.title = theme === 'dark' ? 'Светлая тема' : 'Тёмная тема';
  }

  function caption() {
    get('label').firstChild.textContent = shots[index].name;
    get('label').lastChild.textContent = `0${index + 1} / 0${shots.length}`;
    thumbs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    get('prev').setAttribute('aria-disabled', String(index === 0));
    get('next').setAttribute('aria-disabled', String(index === shots.length - 1));
    const label = index ? 'Весь остров' : 'Метки';
    map.innerHTML = icon(index ? 'map' : 'marks') + `<span>${label}</span>`;
    map.title = index ? label : (marks ? 'Скрыть метки' : 'Показать метки');
    map.setAttribute('aria-label', index ? label : 'Метки деталей');
    if (index) map.removeAttribute('aria-pressed');
    else map.setAttribute('aria-pressed', String(marks));
    pins.hidden = !!index || !marks;
  }

  function loadPictures() {
    if (pictures.childElementCount) return;
    poster.src = cover;
    shots.forEach((s, i) => {
      const img = new Image();
      img.alt = s.alt;
      img.fetchPriority = i ? 'low' : 'high';
      img.src = base + s.id + '.webp';
      img.onerror = () => { img.onerror = null; img.src = cover; };
      thumbs[i].firstChild.src = img.src;
      pictures.append(img);
    });
  }

  function select(i, instant = false) {
    if (closing || !shots[i] || (!instant && i === index)) return;
    const previous = index;
    index = i;
    const shot = shots[i], overview = pictures.firstChild;
    const target = pictures.children[i];
    const reversing = target.classList.contains('under') && +getComputedStyle(target).opacity > 0;
    [...pictures.children].forEach((img, j) => {
      img.classList.toggle('reset', instant);
      img.classList.toggle('current', j === i);
      img.classList.toggle('under', !!i && !!previous && j === previous && !reversing);
      img.classList.toggle('leaving', reversing && j === previous);
      img.setAttribute('aria-hidden', String(j !== i));
    });
    caption();
    overview.style.transform = i
      ? `scale(${shot.zoom}) translate(${50-shot.x}%, ${50-shot.y}%)` : '';
  }

  function release(video) {
    if (!video?.hasAttribute('src')) return;
    video.removeAttribute('src');
    video.load();
  }

  function removeVideo() {
    const video = stage.querySelector('video');
    release(video);
    video?.remove();
  }

  function finishFilm() {
    if (!film) return;
    clearTimeout(timeout);
    clearTimeout(startTimer);
    film.autoplay = false;
    film.pause();
    film.classList.remove('playing');
    const video = film;
    film = null;
    // Остановить загрузку сразу или сохранить последний кадр до конца растворения.
    if (video.readyState < 2) release(video);
    else if (!closing && !video.ended) setTimeout(() => release(video), 230);
    if (closing) return;
    dialog.classList.remove('intro');
    if (document.activeElement === skip) focus(replay);
  }

  function play(delay = 0) {
    if (closing || film) return;
    removeVideo();
    const video = document.createElement('video');
    film = video;
    dialog.classList.add('intro');
    video.muted = video.defaultMuted = video.playsInline = true;
    video.preload = 'auto';
    video.poster = cover;
    video.setAttribute('aria-label', 'Полёт через открытую дверь фургона к фотографии острова');
    const end = () => { if (film === video) finishFilm(); };
    const watch = () => {
      if (film !== video) return;
      clearTimeout(timeout);
      timeout = setTimeout(end, 2400);
    };
    video.onerror = video.onended = end;
    video.ontimeupdate = watch;
    video.onplaying = () => {
      if (film !== video) return;
      video.classList.add('playing');
      watch();
    };
    video.src = base + 'arrival.mp4';
    stage.insertBefore(video, poster);
    const start = () => {
      watch();
      video.autoplay = true;
      video.play().catch(end);
    };
    if (delay) startTimer = setTimeout(start, delay);
    else start();
    if (document.activeElement === replay) focus(skip);
  }

  function step(dir) {
    if (film) return finishFilm();
    select(index + dir);
  }

  // Границы превью и кадра различаются. object-fit сохраняет пропорции
  // изображения, пока рамка меняет размер от карточки к формату фильма.
  function move(rect, leaving) {
    // При быстром «назад» разворачиваем переход с видимого кадра.
    if (!reduced.matches && transition[0]?.playState === 'running') {
      const time = transition[0].currentTime;
      transition.forEach(a => { a.currentTime = time; a.reverse(); });
      return transition[0].finished.catch(() => {});
    }
    transition.forEach(a => a.cancel());
    transition = [];
    if (!rect || reduced.matches) return Promise.resolve();
    const time = leaving ? 420 : 560;
    const bounds = stage.getBoundingClientRect();
    function animate(el, frames, duration = time, delay = 0) {
      transition.push(el.animate(frames, {
        duration, delay, direction:leaving ? 'reverse' : 'normal',
        easing:'cubic-bezier(.36,0,.18,1)', fill:'both'
      }));
    }
    animate(stage, [
      {left:rect.left-bounds.left+'px', top:rect.top-bounds.top+'px',
       width:rect.width+'px', height:rect.height+'px', borderRadius:'14px 14px 0px 0px'},
      {left:'0px',top:'0px',width:bounds.width+'px',height:bounds.height+'px',
       borderRadius:getComputedStyle(stage).borderRadius}
    ]);
    if (leaving || !film)
      animate(poster, [{opacity:1}, {opacity:0}], time*.45, leaving ? 0 : time*.55);
    animate(dialog, [{backgroundColor:'transparent'}, {backgroundColor:'var(--bg)'}],
            time*.66, leaving ? time*.34 : 0);
    for (const bar of [get('head'), get('foot')]) {
      animate(bar, [{opacity:0}, {opacity:1}], time*.46, leaving ? 0 : time*.54);
    }
    const current = transition;
    return Promise.all(current.map(a => a.finished.catch(() => {}))).then(() => {
      current.forEach(a => a.cancel());
    });
  }

  function origin() {
    return card()?.querySelector('.case-preview').getBoundingClientRect();
  }

  function show() {
    if (dialog.open && !closing) return;
    closing = false;
    document.title = 'HAWAIIAN ISLAND — Артём Чернобай';
    const rect = origin();
    document.documentElement.classList.add('island-open');
    if (!dialog.open) dialog.showModal();
    updateTheme();
    marks = true;
    const fly = rect && rect.top < innerHeight && rect.bottom > 0;
    if (!reduced.matches && !navigator.connection?.saveData) play(fly ? 490 : 0);
    loadPictures();
    select(0, true);
    move(fly ? rect : null, false);
  }

  async function hide() {
    if (closing || !dialog.open) return;
    closing = true;
    document.title = homeTitle;
    drag = null;
    finishFilm();
    // По прямой ссылке нужная карточка ещё не подгружена бесконечным списком.
    if (!card()) {
      filterCases('3d', document.querySelectorAll('.tab-btn')[2]);
      while (!card() && loadedCount < currentList.length) loadMore();
    }
    const target = card();
    const pos = target?.getBoundingClientRect();
    if (pos && (pos.bottom < 64 || pos.top > innerHeight))
      target.scrollIntoView({block:'center', behavior:'instant'});
    await move(origin(), true);
    if (!closing) return;
    removeVideo();
    dialog.classList.remove('intro');
    dialog.close();
    document.documentElement.classList.remove('island-open');
    if (target) focus(target);
    closing = false;
  }

  function close() {
    if (closing) return;
    if (history.state?.island) history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      hide();
    }
  }

  document.getElementById('casesGrid').addEventListener('click', e => {
    if (!e.target.closest('.case-card[href="' + hash + '"]') ||
        e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.pushState({island:true}, '', hash);
    show();
  });
  const sync = () => location.hash === hash ? show() : hide();
  window.addEventListener('hashchange', sync);
  window.addEventListener('popstate', sync);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  get('back').onclick = close;
  themeButton.onclick = () => { toggleTheme(); updateTheme(); };
  skip.onclick = finishFilm;
  replay.onclick = () => { select(0, true); play(); };
  get('prev').onclick = () => step(-1);
  get('next').onclick = () => step(1);
  map.onclick = () => {
    if (index) { marks = true; select(0); }
    else { marks = !marks; caption(); }
  };
  thumbs.forEach((b,i) => { b.onclick = () => select(i); });
  [...pins.children].forEach((b,i) => {
    b.onclick = () => { select(i+1); focus(thumbs[i+1]); };
  });
  reduced.addEventListener('change', () => { if (reduced.matches) finishFilm(); });

  dialog.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || closing) return;
    const dir = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.key];
    if (dir) { e.preventDefault(); step(dir); }
    else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); finishFilm(); select(e.key === 'Home' ? 0 : shots.length-1);
    } else if (e.key === ' ' && film) { e.preventDefault(); finishFilm(); }
  });

  // Отсекаем инерцию трекпада, но сразу реагируем на смену направления.
  let lastTime = -Infinity, lastDelta = 0, travel = 0, stepped = false;
  dialog.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || closing) return;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!d) return;
    e.preventDefault();
    const now = performance.now(), dt = now - lastTime;
    const notch = e.deltaMode || (d === lastDelta && (Math.abs(d) >= 80 || dt >= 35));
    if (notch || dt > 120 || d * lastDelta <= 0 || (dt > 50 && Math.abs(d) >= 6)) {
      travel = 0; stepped = false;
    }
    lastTime = now;
    lastDelta = d;
    travel += Math.abs(d);
    if (notch || (!stepped && travel >= 5)) {
      step(Math.sign(d));
      stepped = true;
    }
  }, {passive:false});

  stage.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || e.target.closest('button')) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('lostpointercapture', () => { drag = null; });
  stage.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId || closing) return;
    const x = e.clientX-drag.x, y = e.clientY-drag.y;
    drag = null;
    const dist = Math.max(Math.abs(x), Math.abs(y));
    if (film) return finishFilm();
    if (dist >= 34) step(Math.sign(Math.abs(x)>Math.abs(y) ? -x : -y));
    else if (dist < 8) {
      const rect = stage.getBoundingClientRect();
      const p = (e.clientX-rect.left)/rect.width;
      if (!index && p > .22 && p < .78) map.click();
      else step(p < .33 ? -1 : 1);
    }
  });
  sync();
})();
