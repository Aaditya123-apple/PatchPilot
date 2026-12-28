// Store only playback preferences between page loads.
(() => {
  const film = $('film'), video = film.querySelector('video');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const repeat = $('repeat-film');
  let attempt = 0;
  const sound = $('sound');
  let muted = false, blocked = false;
  function setMuted(value) {
    video.muted = value;
    sound.textContent = value ? 'Unmute' : 'Mute';
  }
  function resume() {
    if (film.hidden || video.ended) return;
    blocked = false;
    setMuted(muted);
    if (video.paused) video.play().catch(() => {
      if (!film.hidden && video.paused) stop();
    });
  }
  sound.onclick = () => {
    muted = !video.muted;
    resume();
  };
  film.addEventListener('click', e => {
    if (blocked && e.isTrusted && !e.target.closest('button')) resume();
  });
  document.addEventListener('keydown', e => {
    if (blocked && e.isTrusted && !['Enter',' ','Escape'].includes(e.key)) resume();
  });
  function frame(token) {
    if (token !== attempt) return;
    const t = video.currentTime;
    if (reduce.matches) film.dataset.scene = t < 2 ? 1 : t < 5 ? 2 : t < 8 ? 3 : 4;
    film.style.setProperty('--elapsed', t/10);
    requestAnimationFrame(() => frame(token));
  }
  window.addEventListener('pagehide', stop);
  film.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      (document.activeElement === sound ? $('skip') : sound).focus();
    }
  });
  function stop() {
    attempt++;
    blocked = false;
    video.pause();
    film.hidden = true;
    if (film.contains(document.activeElement)) $('replay').focus({preventScroll:true});
  }
  async function play() {
    const token = ++attempt;
    $('film-note').textContent = '';
    film.hidden = false;
    $('skip').focus({preventScroll:true});
    frame(token);
    setMuted(muted);
    if (!video.src || video.error) video.src = 'intro-c2e7da8b.mp4';
    video.currentTime = 0;
    try {
      try {
        await video.play();
      } catch (error) {
        if (token !== attempt) return;
        if (error.name !== 'NotAllowedError' || muted) throw error;
        blocked = true;
        setMuted(true);
        await video.play();
      }
      if (token === attempt) {
        try { localStorage.setItem('pp.seen','1'); } catch {}
      }
    } catch {
      if (token === attempt) {
        stop();
        $('film-note').textContent = 'Intro unavailable. Open How it works for the example.';
      }
    }
  }
  $('skip').onclick = stop;
  $('replay').onclick = play;
  video.onended = stop;
  const escape = e => { if (!film.hidden && e.key === 'Escape') stop(); };
  document.addEventListener('keydown', escape);
  // The host may still have keyboard focus before the first click in its iframe.
  if (window.frameElement && window.parent !== window) {
    window.parent.addEventListener('keydown', escape);
    window.addEventListener('pagehide', () => window.parent.removeEventListener('keydown', escape), {once:true});
  }
  video.addEventListener('error', () => {
    if (film.hidden) return;
    stop();
    $('film-note').textContent = 'Intro unavailable. Open How it works for the example.';
  });
  $('desk').addEventListener('focusin', () => { if (!film.hidden) stop(); });
  reduce.onchange = stop;
  repeat.onchange = () => {
    try { localStorage.setItem('pp.repeat', repeat.checked ? '1' : '0'); }
    catch { $('film-note').textContent = 'Playback preferences cannot be saved.'; }
  };
  try {
    repeat.checked = localStorage.getItem('pp.repeat') === '1';
    if (!reduce.matches && !navigator.connection?.saveData && !location.hash &&
        !document.body.classList.contains('embedded') &&
        (repeat.checked || !localStorage.getItem('pp.seen'))) play();
  } catch {}
})();

function allowReplacement() {
  if (!$('code').value) return true;
  const dialog = $('replace-dialog'), current = revision;
  if (dialog.open) return false;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () =>
    resolve(dialog.returnValue === 'replace' && current === revision), {once:true}));
}

let previousScan, savedInput;
const lessons = {
  javascript: {name:'square.js', bad:'function square(n) {\n  return Math.pow(n, 2;\n}', good:'function square(n) {\n  return Math.pow(n, 2);\n}'},
  python: {name:'square.py', bad:'def square(value)\n    return value * value', good:'def square(value):\n    return value * value'}
};
function rememberInput() {
  savedInput = {code:$('code').value, language:$('language').value, name:$('name').value};
  $('revert').hidden = false;
}
function setInput({code, language, name}) {
  cancelInput();
  $('name').value = name;
  $('language').value = language;
  $('code').value = code;
  coverage();
  editorChanged();
  $('code').focus();
}
$('revert').onclick = async () => {
  if (!savedInput || (savedInput.edited && !await allowReplacement())) return;
  const old = savedInput;
  savedInput = null;
  $('revert').hidden = true;
  setInput(old);
};
for (const button of document.querySelectorAll('[data-lesson]')) {
  button.onclick = async () => {
    if (!await allowReplacement() || $('run').disabled) return;
    const language = button.dataset.lesson;
    const {name,bad} = lessons[language];
    if ($('code').value) rememberInput();
    setInput({name,language,code:bad});
    $('run').click();
  };
}
$('load-fix').onclick = () => {
  const lesson = lessons[$('language').value];
  if (!lesson || $('code').value !== lesson.bad) return;
  if (last?.diff && last.patched === lesson.good) { $('apply-proposal').click(); return; }
  rememberInput();
  setInput({name:$('name').value, language:$('language').value, code:lesson.good});
};

function scopeKey() {
  return JSON.stringify([$('language').value, $('name').value]);
}
document.addEventListener('patchpilot:inputchanged', () => {
  if (savedInput) {
    if (savedInput.applied) savedInput.edited = true;
    savedInput.applied = true;
  }
  $('guided-fix').hidden = true;
  if (!previousScan) return;
  if (previousScan.scope !== scopeKey()) {
    previousScan = null;
    $('history').hidden = true;
    return;
  }
  $('history').hidden = false;
  $('history').textContent = 'Previous scan is out of date. Run checks again.';
});
function recordScan(result) {
  const scope = scopeKey();
  const counts = new Map();
  const lines = result.input.split('\n');
  for (const f of result.findings) {
    const key = JSON.stringify([f.rule_id, f.title, lines[f.line - 1]?.trim()]);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let summary = 'First scan for this file. Edit and check again to compare.';
  if (previousScan?.scope === scope) {
    let remaining = 0;
    for (const [key,count] of counts) remaining += Math.min(count, previousScan.counts.get(key) || 0);
    summary = 'Compared with the last scan: ' + (result.findings.length - remaining) +
      ' new, ' + (previousScan.total - remaining) + ' cleared, ' + remaining +
      ' remaining. Matches use rule, title and line text.';
    if (result.syntax_valid === false || previousScan.invalid) summary += ' Syntax errors can limit coverage.';
  }
  previousScan = {scope,counts,total:result.findings.length,invalid:result.syntax_valid === false};
  $('history').hidden = false;
  $('history').textContent = summary;
  $('patch-lines').open = Boolean(result.diff);
  const lesson = lessons[result.language];
  $('guided-fix').hidden = !lesson || result.input !== lesson.bad;
  if (!$('guided-fix').hidden) {
    const index = result.language === 'python' ? 0 : 1;
    $('guided-fix').querySelector('pre').textContent = 'Line ' + (index+1) + '\n- ' +
      lesson.bad.split('\n')[index] + '\n+ ' + lesson.good.split('\n')[index];
  }
}
syncRun();


// The production iframe disallows form submissions, including dialog forms.
for (const button of document.querySelectorAll('#replace-dialog button')) {
  button.onclick = () => $('replace-dialog').close(button.value);
}
