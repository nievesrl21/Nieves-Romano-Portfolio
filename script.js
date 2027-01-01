(() => {
  const $ = (selector, from = document) => from.querySelector(selector);
  const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const FROM = 2014, SPAN = 13.6; // the years the timeline covers
  const SIDE = .58;               // size of the images next to the one in focus

  const page = $('.page'), show = $('.show'), hero = $('.hero'), work = $('.work');
  const stage = $('.stage'), ruler = $('.ruler'), end = $('.end');
  const links = $$('.needs a'), mark = $('.mark');
  const needs = links.map(link => link.hash.slice(1));
  const prev = $('.prev'), next = $('.next');
  const mail = $('.mail'), mailText = $('span', mail), mailTo = mail.getAttribute('href');

  /* Entries, oldest first */
  const entries = $$('.entry').map((el, i) => {
    const slide = $('.slide', el);
    const read = name => slide.dataset[name] && slide.dataset[name].split(',').map(Number);
    return {
      i, el, slide, cap: $('.cap', el), kind: el.dataset.kind, when: el.dataset.when,
      start: +el.dataset.start, end: +el.dataset.end, ratio: +slide.dataset.ratio,
      hero: read('hero'), heroSmall: read('heroSmall'),
      parts: $$('[data-need]', el), place: i, seen: 1, placeTo: i, seenTo: 1, w: 0, h: 0
    };
  });
  entries.forEach(entry => show.append(entry.slide)); // one shared layer, from opening to timeline
  const heroEntries = entries.filter(entry => entry.hero);

  /* Ruler */
  const at = year => (year - FROM) / SPAN * 100;
  ['Projects', 'Work', 'Studies'].forEach(name => {
    const lane = document.createElement('span');
    lane.className = 'lane'; lane.textContent = name; ruler.append(lane);
  });
  entries.forEach(entry => {
    // Projects that overlap in time stack up
    entry.row = 0;
    const clash = other => other.i < entry.i && other.kind === entry.kind && other.row === entry.row
      && other.end > entry.start && other.start < entry.end;
    while (entry.kind === 'project' && entries.some(clash)) entry.row++;
    const bar = document.createElement('button');
    bar.type = 'button'; bar.className = 'bar'; bar.dataset.kind = entry.kind;
    bar.setAttribute('aria-label', `${$('h3', entry.cap).textContent}, ${entry.when}`);
    bar.style.setProperty('--row', entry.row);
    bar.style.left = `${at(entry.start)}%`;
    bar.style.width = `max(6px, ${at(entry.end) - at(entry.start)}%)`;
    bar.addEventListener('click', () => goTo(active.indexOf(entry)));
    entry.bar = bar; ruler.append(bar);
  });
  const years = document.createElement('div');
  years.className = 'years'; years.setAttribute('aria-hidden', 'true');
  [2015, 2017, 2019, 2021, 2023, 2025, 2027].forEach(year => {
    const label = document.createElement('span');
    label.textContent = year; label.style.left = `${at(year)}%`; years.append(label);
  });
  const head = document.createElement('i'), when = document.createElement('span');
  head.className = 'head'; when.className = 'when';
  ruler.append(years, head, when);

  /* State */
  let active = entries, index = entries.length - 1, target = index, position = index;
  let need = 'all', box = {}, mouse = { x: 0, y: 0 }, drift = { x: 0, y: 0 };
  let drag = null, frame = 0, last = 0, began = 0;

  const measure = () => {
    const W = show.clientWidth, H = hero.offsetHeight, small = W <= 820 || W < innerHeight;
    let h = stage.offsetHeight;
    const w = Math.min(h * 1.5, W * .8);
    box = {
      W, H, small, w, step: w * (.5 + SIDE / 2) + W * .035, far: w * SIDE + W * .035,
      x: W / 2, y: work.offsetTop + stage.offsetTop + h / 2, ruler: ruler.offsetWidth
    };
    h = w / 1.5;
    entries.forEach(entry => {
      entry.h = h; entry.w = h * entry.ratio;
      entry.slide.style.width = `${entry.w}px`; entry.slide.style.height = `${h}px`;
    });
    placeMark();
    if (index in active && $('.line.shown')) fitLines();
    nameMail(true);
    wake();
  };

  // Make room for the entry with the most lines
  const fitLines = () => {
    const depths = active.map(entry => Math.max(...$$('.line.shown', entry.cap).map(line => line.offsetTop + line.offsetHeight)));
    $('.entries').style.minHeight = `${Math.max(...depths) + 8}px`;
  };

  const placeMark = () => {
    const link = links[needs.indexOf(need)];
    mark.style.transform = `translate(${link.parentNode.offsetLeft}px, ${link.parentNode.offsetTop + link.offsetHeight - 4}px) scaleX(${link.offsetWidth})`;
  };

  /* How far the opening has turned into the timeline: 0 to 1 */
  const travelled = () => {
    const p = clamp(scrollY / (box.H * .92));
    return calm ? (p > .5 ? 1 : 0) : p;
  };

  const draw = now => {
    const dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    if (!began) began = now;
    const follow = rate => calm ? 1 : 1 - Math.exp(-dt * rate);
    const glide = follow(7.5), p = travelled(), since = calm ? 9 : (now - began) / 1000;
    let moving = since < 2.2;

    position += (target - position) * (drag ? follow(22) : glide);
    drift.x += (mouse.x - drift.x) * follow(4);
    drift.y += (mouse.y - drift.y) * follow(4);
    moving ||= Math.abs(target - position) > .0006 || (p < 1 && Math.hypot(mouse.x - drift.x, mouse.y - drift.y) > .002);

    entries.forEach(entry => {
      entry.place += (entry.placeTo - entry.place) * glide;
      entry.seen += (entry.seenTo - entry.seen) * glide;
      moving ||= Math.abs(entry.placeTo - entry.place) + Math.abs(entry.seenTo - entry.seen) > .0012;

      // Where it sits on the timeline
      const away = entry.place - position, near = Math.min(Math.abs(away), 1);
      let x = box.x + Math.sign(away) * (near * box.step + Math.max(Math.abs(away) - 1, 0) * box.far);
      let y = box.y, scale = mix(1, SIDE, near) * mix(.72, 1, entry.seen);
      let opacity = entry.seen * mix(1, .5, near);

      if (entry.hero) {
        // Where it sits around the headline, and the way between the two
        const order = heroEntries.indexOf(entry);
        const t = ease(clamp(p * 1.24 - (heroEntries.length - 1 - order) * .04));
        const [hx, hy, hh] = box.small ? entry.heroSmall : entry.hero;
        const depth = 8 + order * 4, come = 1 - Math.pow(1 - clamp((since - .25 - order * .07) / 1.1), 4);
        const half = box.H * hh / 200 * entry.ratio + 14; // keep it inside the page
        x = mix(clamp(box.W * hx / 100, half, box.W - half) + drift.x * depth, x, t);
        y = mix(box.H * hy / 100 + drift.y * depth + (1 - come) * 60, y, t);
        scale = mix(box.H * hh / 100 / entry.h * mix(.8, 1, come), scale, t);
        opacity = mix(come, opacity, t);
        entry.slide.style.setProperty('--logo', clamp(1 - (t - .45) / .4).toFixed(3));
      } else {
        const t = ease(clamp((p - .55) / .45));
        y += (1 - t) * 90; opacity *= t;
      }
      entry.slide.style.transform = `translate3d(${(x - entry.w / 2).toFixed(2)}px, ${(y - entry.h / 2).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      entry.slide.style.opacity = opacity.toFixed(3);
      entry.slide.style.zIndex = Math.round(100 - Math.min(Math.abs(away), 9) * 10);
      entry.slide.style.pointerEvents = opacity < .1 ? 'none' : '';
    });

    work.style.setProperty('--here', clamp((p - .6) / .35).toFixed(3));

    // Playhead
    const low = clamp(Math.floor(position), 0, active.length - 1), high = Math.min(low + 1, active.length - 1);
    const middle = entry => (entry.start + entry.end) / 2;
    const px = at(mix(middle(active[low]), middle(active[high]), clamp(position - low))) / 100 * box.ruler;
    head.style.transform = `translateX(${px}px)`;
    const half = when.offsetWidth / 2;
    when.style.transform = `translateX(${clamp(px, half, box.ruler - half) - half}px)`;

    readAbout();
    frame = moving ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); } };

  /* Name, line and playhead for the entry in focus */
  const focus = i => {
    index = clamp(i, 0, active.length - 1);
    const current = active[index];
    entries.forEach(entry => {
      const on = entry === current;
      entry.cap.classList.toggle('on', on);
      entry.cap.classList.toggle('before', !on && entry.i < current.i);
      entry.cap.classList.toggle('after', !on && entry.i > current.i);
      entry.slide.classList.toggle('now', on);
      entry.bar.classList.toggle('now', on);
      if (on) entry.bar.setAttribute('aria-current', 'true'); else entry.bar.removeAttribute('aria-current');
    });
    when.textContent = current.when;
    prev.disabled = index === 0;
    next.disabled = index === active.length - 1;
  };
  const goTo = i => { focus(i); target = index; wake(); };

  /* The email button names what the visitor picked */
  const nameMail = still => {
    const link = links[needs.indexOf(need)], name = link.textContent, all = need === 'all';
    const topic = link.dataset.topic || (name.startsWith('AI') ? name : name.toLowerCase());
    const text = all ? 'Email me' : `Email me about ${topic}`;
    mail.href = all ? mailTo : `${mailTo}?subject=${encodeURIComponent(name)}`;
    mail.setAttribute('aria-label', text);
    const shown = innerWidth <= 820 ? 'Email me' : text; // small screens keep the short label
    if (mailText.textContent === shown) return;
    const before = mail.offsetWidth;
    mailText.textContent = shown;
    if (calm || still || !mail.animate) return;
    const timing = { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)' };
    mail.animate([{ width: `${before}px` }, { width: `${mail.offsetWidth}px` }], timing);
    mailText.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], timing);
  };

  const choose = (name, entry) => {
    need = name;
    links.forEach(link => {
      if (link.hash.slice(1) === need) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    const fits = part => part.dataset.need.split(' ').includes(need);
    // Keep the entry in focus where it is on screen while the others close in around it
    const kept = active[index];
    active = entries.filter(item => item.parts.some(fits) || $$('p', item.slide).some(part => part.dataset.need && fits(part)));
    let before = 0;
    entries.forEach(item => {
      const inside = active.includes(item);
      item.placeTo = inside ? before++ : before - .5;
      item.seenTo = inside ? 1 : 0;
      item.bar.classList.toggle('out', !inside);
      item.bar.disabled = !inside;
      if (inside) {
        $$('.line', item.cap).forEach(line => line.classList.toggle('shown', fits(line)));
        $$('p', item.slide).forEach(plate => plate.classList.toggle('on', fits(plate)));
      }
    });
    const to = active.indexOf(entry || kept);
    goTo(to < 0 ? active.length - 1 : to);
    fitLines();
    placeMark();
    nameMail();
  };

  const toWork = behavior => scrollTo({ top: show.offsetTop + work.offsetTop, behavior });

  /* Drag, swipe, trackpad and arrow keys */
  const ready = () => travelled() > .9;
  show.addEventListener('pointerdown', event => {
    if (event.button || !event.target.closest('.slide, .stage')) return;
    drag = { x: event.clientX, from: target, at: performance.now(), moved: false, speed: 0, lastX: event.clientX,
      entry: entries.find(entry => entry.slide === event.target.closest('.slide')) };
  });
  addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !calm) {
      mouse = { x: event.clientX / innerWidth - .5, y: event.clientY / innerHeight - .5 };
      if (scrollY < box.H) wake();
    }
    if (!drag || !ready()) return;
    const by = event.clientX - drag.x, now = performance.now();
    if (!drag.moved && Math.abs(by) < 6) return;
    drag.moved = true; show.classList.add('dragging');
    drag.speed = mix(drag.speed, (event.clientX - drag.lastX) / Math.max(1, now - drag.at), .5);
    drag.lastX = event.clientX; drag.at = now;
    target = clamp(drag.from - by / box.step, -.35, active.length - .65);
    if (Math.round(target) !== index) focus(Math.round(target));
    wake();
  });
  const drop = event => {
    if (!drag) return;
    const { moved, entry, speed } = drag;
    drag = null; show.classList.remove('dragging');
    if (moved) return goTo(Math.round(target - clamp(speed * 160 / box.step, -1.4, 1.4)));
    if (event.type === 'pointercancel' || !entry) return;
    if (ready()) return goTo(active.indexOf(entry));
    choose('all', entry);
    toWork();
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);

  let settle = 0;
  show.addEventListener('wheel', event => {
    if (!ready() || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    target = clamp(target + event.deltaX / box.step, -.2, active.length - .8);
    if (Math.round(target) !== index) focus(Math.round(target));
    clearTimeout(settle); settle = setTimeout(() => goTo(Math.round(target)), 110);
    wake();
  }, { passive: false });

  addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || !ready() || scrollY > box.H * 1.7) return;
    if (event.key === 'ArrowLeft') goTo(index - 1);
    else if (event.key === 'ArrowRight') goTo(index + 1);
  });
  prev.addEventListener('click', () => goTo(index - 1));
  next.addEventListener('click', () => goTo(index + 1));

  /* About: the statement fills in as you read. Contact: the name rises. */
  const statement = $('.statement'), facts = $('.about dl'), portrait = $('.portrait');
  const copy = document.createElement('span'), words = [];
  copy.setAttribute('aria-hidden', 'true');
  statement.textContent.split(' ').forEach((word, i) => {
    const span = document.createElement('span');
    span.textContent = word; words.push(span);
    copy.append(i ? ' ' : '', span);
  });
  const spoken = document.createElement('span');
  spoken.className = 'sr'; spoken.textContent = statement.textContent;
  statement.replaceChildren(spoken, copy);
  const readAbout = () => {
    const rect = statement.getBoundingClientRect();
    if (rect.top < innerHeight * 1.2 && rect.bottom > -200) {
      const read = calm ? 1 : clamp((innerHeight * .88 - rect.top) / (rect.height + innerHeight * .3));
      words.forEach((word, i) => { word.style.opacity = (.14 + .86 * clamp(read * (words.length + 8) - i, 0, 8) / 8).toFixed(2); });
    }
    if (portrait.getBoundingClientRect().top < innerHeight * .82) portrait.classList.add('in');
    if (facts.getBoundingClientRect().top < innerHeight * .86) facts.classList.add('in');
    end.classList.toggle('in', page.getBoundingClientRect().bottom < innerHeight * .7);
  };

  /* Every option has its own address, for example #bizops */
  const fromAddress = event => {
    const name = location.hash.slice(1);
    if (!needs.includes(name)) return;
    choose(name);
    toWork(event ? 'auto' : 'instant'); // a shared link opens right on the timeline
  };
  addEventListener('hashchange', fromAddress);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', measure);
  document.fonts.ready.then(measure);

  measure();
  if (needs.includes(location.hash.slice(1))) fromAddress(); else choose('all');
  entries.forEach(entry => { entry.place = entry.placeTo; entry.seen = entry.seenTo; });
  position = target; // start settled, with nothing to animate from
})();
