(() => {
  const needLinks = [...document.querySelectorAll('.needs a')];
  const needs = needLinks.map(link => link.hash.slice(1));
  const entries = [...document.querySelectorAll('.entry')];
  const timeline = document.querySelector('.timeline');
  const tip = document.querySelector('.tip');
  const mail = document.querySelector('.mail');
  const mailTo = mail.getAttribute('href');

  const lineFor = (entry, need) => entry.querySelector(`.line[data-need~="${need}"]`);

  const setOpen = (entry, open) => {
    entry.classList.toggle('open', open);
    entry.querySelector('button').setAttribute('aria-expanded', open);
  };

  // Show the entries that answer one need, or the full timeline.
  const show = need => {
    const all = need === 'all';
    needLinks.forEach(link => {
      if (link.hash.slice(1) === need) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    entries.forEach(entry => {
      const line = lineFor(entry, need);
      setOpen(entry, false);
      entry.classList.toggle('match', !all && Boolean(line));
      entry.classList.toggle('rest', !line);
      entry.querySelector('button').disabled = !all;
      if (!all && line) entry.querySelector('button').setAttribute('aria-expanded', true);
      entry.querySelectorAll('.line').forEach(item => item.classList.toggle('on', item === line));
    });
    tip.hidden = !all;

    // The button names the need, and so does the subject of the email.
    const link = needLinks[needs.indexOf(need)];
    const name = link.textContent;
    const topic = link.dataset.topic || (name.startsWith('AI') ? name : name.toLowerCase());
    mail.textContent = all ? 'Email me' : `Email me about ${topic}`;
    mail.href = all ? mailTo : `${mailTo}?subject=${encodeURIComponent(name)}`;
  };

  entries.forEach(entry => {
    entry.querySelector('button').addEventListener('click', () => {
      setOpen(entry, !entry.classList.contains('open'));
    });
  });

  // Hovering an option previews the matching lines on the full timeline.
  needLinks.forEach(link => {
    const need = link.hash.slice(1);
    const preview = on => {
      const active = on && need !== 'all' && !document.querySelector('.entry.match');
      timeline.classList.toggle('previewing', active);
      entries.forEach(entry => entry.classList.toggle('hint', active && Boolean(lineFor(entry, need))));
    };
    link.addEventListener('pointerenter', event => preview(event.pointerType === 'mouse'));
    link.addEventListener('pointerleave', () => preview(false));
    link.addEventListener('click', () => preview(false));
  });

  // Each need has its own address (for example index.html#growth), so it can be shared.
  const fromAddress = scroll => {
    const need = location.hash.slice(1) || 'all';
    if (!needs.includes(need)) return false;
    show(need);
    const stacked = window.matchMedia('(max-width: 1239px)').matches;
    const answer = document.getElementById('answer');
    if (scroll && (stacked || answer.getBoundingClientRect().top < 0)) answer.scrollIntoView();
    return true;
  };

  if (!fromAddress(false)) show('all');
  window.addEventListener('hashchange', () => fromAddress(true));
})();
