const Tank = Object.freeze({
  capacity: 100,
  minStroke: 4, // litres
  maxStroke: 6,
  targetPace: 10, // strokes per second
  targetLevel: 95, // time-averaged litres at targetPace
  constantDrainBelow: 1, // litre

  drainRate(level) {
    if (level <= 0) return 0;
    // At the target level, outflow balances the average inflow in litres per second.
    const meanStroke = (this.minStroke + this.maxStroke) / 2;
    return this.targetPace * meanStroke * Math.max(level, this.constantDrainBelow) / this.targetLevel;
  },

  level(initial, seconds) {
    const elapsed = Math.max(0, seconds);
    const threshold = this.constantDrainBelow;
    const constantRate = this.drainRate(threshold);
    const k = constantRate / threshold;
    // Split at the exact crossing, even if a single frame spans both phases.
    const timeToThreshold = initial > threshold ? Math.log(initial / threshold) / k : 0;
    const remaining = elapsed < timeToThreshold
      ? initial * Math.exp(-k * elapsed)
      : Math.min(initial, threshold) - constantRate * (elapsed - timeToThreshold);
    // At display precision an empty tank must also act empty in the draw.
    return remaining < 0.005 ? 0 : remaining;
  },

  pump(level, source) {
    const min = this.hundredths(this.minStroke);
    const count = this.hundredths(this.maxStroke) - min + 1;
    const amount = (min + WheelMath.uniformInt(count, source)) / 100;
    return { amount, level: Math.min(this.capacity, level + amount) };
  },

  hundredths(level) {
    return Math.round(level * 100);
  },

  format(level) {
    return (this.hundredths(level) / 100).toFixed(2);
  }
});

const WheelMath = Object.freeze({
  uniformInt(count, source = buffer => crypto.getRandomValues(buffer)) {
    const range = 2 ** 32;
    if (!Number.isInteger(count) || count < 1 || count > range) throw new RangeError('Invalid random range');
    const limit = Math.floor(range / count) * count;
    const buffer = new Uint32Array(1);
    do { source(buffer); } while (buffer[0] >= limit);
    return buffer[0] % count;
  },
  winner(baseIndex, level, count) {
    return (baseIndex + Tank.hundredths(level)) % count;
  },
  motion(level, index, count, angle) {
    const p = Math.max(0, Math.min(Tank.capacity, level)) / Tank.capacity;
    // Sectors start at twelve o'clock. Rotation and SVG angles are clockwise.
    let delta = ((360 - (index + 0.5) * 360 / count - angle) % 360 + 360) % 360;
    // If the previous winner wins again, turn almost a full round instead
    // of stopping dead. Even for 100 names the half-sector is 1.8 degrees.
    if (delta < 0.25 || delta > 359) delta = 359;
    const turns = Math.floor(2 * p + 10 * p * p);
    return { duration: 1000 + 9000 * p, travel: turns * 360 + delta };
  }
});

const ParticipantText = Object.freeze({
  initial(settings) {
    const draft = typeof settings.draft === 'string' ? settings.draft
      : Array.isArray(settings.names) ? settings.names.join('\n') : null;
    // Older versions automatically saved the sample list even if it was never edited.
    const oldSample = 'Alex\nSam\nJordan\nTaylor\nMorgan\nCharlie';
    if (draft !== null && (settings.listVersion === 2 || draft !== oldSample)) return draft;
    return 'Piotr\nPaweł\nKrzyś\nSebastian\nAdrian\nJacek\nKrzysztof\nArtur\nMonika\nMateusz';
  },
  parse(text) {
    const names = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const error = names.length > 100 ? 'Maximum 100 people. Remove extra lines before spinning.'
      : names.some(name => name.length > 80) ? 'A line is longer than 80 characters. Edit the pasted text before spinning.' : '';
    return { names, error };
  },
  clean(text) {
    // Conservative, explicit cleanup: unknown lines and duplicate names survive.
    const metadata = /^(?:(?:participants|people|in this meeting|attendees|uczestnicy|osoby|w tym spotkaniu)(?:\s*[:(]?\s*\d+\s*\)?)?|organizer|co-organizer|presenter|attendee|guest|external|unverified|organizator|współorganizator|prezenter|gość|zewnętrzny|niezweryfikowany|muted|wyciszony)$/iu;
    const clock = '(?:[01]?\\d|2[0-3]):[0-5]\\d(?:\\s*[AP]M)?';
    const date = '(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})';
    const timeLine = new RegExp(`^(?:${date}[, ]+)?${clock}$|^${date}$`, 'iu');
    const timestamp = new RegExp(`^\\[?(?:${date}[, ]+)?${clock}\\]?\\s*[-–—,]?\\s+`, 'iu');
    return text.split(/\r?\n/).map(line => {
      let value = line.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\u00a0/g, ' ').trim();
      value = value.replace(/^(?:[•●▪◦*\-]\s+|\d+[.)]\s+)/u, '');
      if (metadata.test(value) || timeLine.test(value)) return '';
      value = value.replace(timestamp, '');
      value = value.replace(/\s*\((?:organizer|co-organizer|presenter|attendee|guest|external|unverified|you|organizator|współorganizator|prezenter|gość|zewnętrzny|niezweryfikowany|ty)\)\s*$/iu, '');
      return value.replace(/[\t ]+/g, ' ').trim();
    }).filter(Boolean).join('\n');
  },
  move(text, start, end, direction) {
    const lines = text.split('\n');
    const first = text.slice(0, start).split('\n').length - 1;
    const last = text.slice(0, end > start && text[end - 1] === '\n' ? end - 1 : end).split('\n').length - 1;
    if ((direction < 0 && first === 0) || (direction > 0 && last === lines.length - 1)) return null;
    const block = lines.splice(first, last - first + 1);
    const destination = first + direction;
    lines.splice(destination, 0, ...block);
    const selectionStart = lines.slice(0, destination).reduce((sum, line) => sum + line.length + 1, 0);
    return { text: lines.join('\n'), start: selectionStart, end: selectionStart + block.join('\n').length };
  }
});

// App
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const editor = $('people-input');
  const stage = document.querySelector('.stage');
  const designButtons = $('design-picker').querySelectorAll('button[data-design]');
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'wheel-of-fortune-v2';

  // Both scripts use defer. Only analytics waits for the tracker to finish loading.
  const trackerReady = new Promise(resolve => {
    document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });

  async function track(eventName) {
    await trackerReady;
    try {
      if (typeof umami !== 'undefined') await umami.track(eventName);
    } catch { /* Analytics failures must not interrupt the game. */ }
  }

  function loadSettings() {
    try {
      // Keep lists saved in both previous editor versions.
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? localStorage.getItem('royal-flush-v1'));
      if (saved && typeof saved === 'object') return saved;
    } catch { /* Storage is optional. */ }
    return {};
  }

  const settings = loadSettings();
  editor.value = ParticipantText.initial(settings);
  let theme = settings.theme === 'light' ? 'light' : 'dark';
  let people = [];
  let editorError = '';
  let undoText = null;
  let angle = 0;
  let spin = null;

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ draft: editor.value, theme, listVersion: 2 }));
    } catch { /* Keep the editor usable when storage is disabled or full. */ }
  }

  function applyTheme() {
    const root = document.documentElement;
    root.dataset.theme = theme;
    const label = theme === 'dark' ? 'Light mode' : 'Dark mode';
    $('theme-toggle').title = label;
    $('theme-toggle').setAttribute('aria-label', label);
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--room').trim();
  }

  function selectDesign(selected) {
    document.documentElement.dataset.design = selected.dataset.design;
    for (const button of designButtons) button.setAttribute('aria-pressed', String(button === selected));
    applyTheme();
  }

  function message(text) {
    $('list-message').textContent = text;
  }

  function clearWinner() {
    $('winner-ticket').hidden = true;
    $('result-announcement').textContent = '';
    $('spin-label').textContent = 'Spin';
  }

  function svgElement(tag, attributes) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  function point(degrees, radius) {
    const radians = (degrees - 90) * Math.PI / 180;
    return [200 + radius * Math.cos(radians), 200 + radius * Math.sin(radians)];
  }

  function sector(start, end) {
    const large = end - start > 180 ? 1 : 0;
    return 'M' + point(start, 194) + ' A194 194 0 ' + large + ' 1 ' + point(end, 194)
      + ' L' + point(end, 56) + ' A56 56 0 ' + large + ' 0 ' + point(start, 56) + ' Z';
  }

  const inks = ['#ffcc42', '#67dfd4', '#ff9666', '#c4a0ff', '#caec52', '#ff8b95', '#83bcff'];
  const measure = document.createElement('canvas').getContext('2d');

  // Keep the text inside its sector even for wide glyphs and long pasted names.
  function wheelLabel(name, middle, count) {
    const horizontal = count <= 10;
    // On the narrowest horizontal sectors the outer arc gives long names more room.
    const nearRim = horizontal && count >= 9;
    const [x, y] = point(middle, nearRim ? 140 : 124);
    const group = svgElement('g', { transform: 'translate(' + x + ' ' + y + ')' });
    const text = svgElement('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    if (horizontal) text.classList.add('upright');
    else text.setAttribute('transform', 'rotate(' + (middle < 180 ? middle - 90 : middle + 90) + ')');

    const width = horizontal ? Math.min(115, (nearRim ? 800 : 680) / count) : 121;
    const size = horizontal ? Math.min(27, 175 / count) : Math.min(21, 390 / count);
    const minSize = Math.min(size, 15);
    measure.font = '900 100px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    const letters = Array.from(name);
    let shown = name;
    while (letters.length > 1 && measure.measureText(shown).width * minSize / 100 > width) {
      letters.pop();
      shown = letters.join('') + '…';
    }
    text.setAttribute('font-size', Math.min(size, width * 100 / measure.measureText(shown).width));
    text.textContent = shown;
    group.append(text);
    return group;
  }

  function renderWheel() {
    const wheel = $('wheel');
    const count = editorError ? 0 : people.length;
    wheel.replaceChildren();
    $('roll-title').textContent = count ? 'Toilet roll with ' + count + ' equal sections' : 'Empty toilet roll';
    if (!count) return;
    const step = 360 / count;
    const labels = svgElement('g', {});
    people.forEach((name, i) => {
      const start = step * i;
      const end = step * (i + 1);
      const ink = i && i === count - 1 && i % inks.length === 0 ? inks[2] : inks[i % inks.length];
      // A single SVG arc cannot describe a whole circle.
      const shape = svgElement('path', {
        d: count === 1 ? sector(0, 180) + sector(180, 360) : sector(start, end),
        fill: ink, 'fill-opacity': .79, stroke: '#4b2816',
        'stroke-width': count === 1 ? 0 : count > 32 ? .65 : 1.65,
        'stroke-linejoin': 'round'
      });
      const title = svgElement('title', {});
      title.textContent = name;
      shape.append(title);
      wheel.append(shape);
      labels.append(wheelLabel(name, start + step / 2, count));
    });
    wheel.append(labels);
  }

  function updateControls() {
    const busy = Boolean(spin);
    editor.readOnly = busy;
    for (const id of ['clean-text', 'move-up', 'move-down', 'pump']) $(id).disabled = busy;
    $('undo-edit').disabled = busy || undoText === null;
    $('shuffle').disabled = busy || Boolean(editorError) || people.length < 2;
    $('spin').disabled = busy || Boolean(editorError) || !people.length;
    $('spin-hint').textContent = editorError ? 'Check the list.' : !people.length ? 'Add a name first.'
      : busy ? '' : 'Space to pump · Enter to spin';
  }

  function syncEditor() {
    const parsed = ParticipantText.parse(editor.value);
    people = parsed.names;
    editorError = parsed.error;
    editor.setAttribute('aria-invalid', String(Boolean(editorError)));
    $('count').textContent = people.length;
    clearWinner();
    updateControls();
    renderWheel();
    message(editorError);
    save();
  }

  function replaceEditor(text) {
    if (text === editor.value) return false;
    undoText = editor.value;
    editor.value = text;
    syncEditor();
    return true;
  }

  function moveLines(direction) {
    if (spin) return;
    const moved = ParticipantText.move(editor.value, editor.selectionStart, editor.selectionEnd, direction);
    if (!moved) return;
    replaceEditor(moved.text);
    editor.focus();
    editor.setSelectionRange(moved.start, moved.end);
  }

  // Each stroke creates a new anchor. Never feed rounded frames back into the model.
  let filled = 0;
  let filledAt = 0;
  let waterFrame = 0;
  let pumpTimeout;
  let gainTimeout;

  function levelAt(now) {
    return Tank.level(filled, (now - filledAt) / 1000);
  }

  function showWater(level) {
    const text = Tank.format(level);
    if ($('pressure-value').value === text && level !== 0) return;
    $('pressure-value').value = text;
    $('water').setAttribute('visibility', level ? 'visible' : 'hidden');
    const y = 723 - 430 * level / Tank.capacity;
    $('water').setAttribute('transform', 'translate(0 ' + y + ')');
  }

  function drain() {
    const level = levelAt(performance.now());
    showWater(level);
    waterFrame = level ? requestAnimationFrame(drain) : 0;
  }

  function pump() {
    if (spin) return;
    const now = performance.now();
    let stroke;
    try {
      stroke = Tank.pump(levelAt(now));
    } catch {
      message('Randomness unavailable. Try another browser.');
      return;
    }
    filledAt = now;
    filled = stroke.level;
    showWater(filled);
    if (!waterFrame) waterFrame = requestAnimationFrame(drain);

    $('pump').classList.add('pumping');
    clearTimeout(pumpTimeout);
    pumpTimeout = setTimeout(() => $('pump').classList.remove('pumping'), 100);
    const gain = $('gain');
    gain.textContent = '+' + Tank.format(stroke.amount);
    gain.classList.remove('pop');
    // Restart the short readout animation, including on fast consecutive strokes.
    void gain.offsetWidth;
    gain.classList.add('pop');
    clearTimeout(gainTimeout);
    gainTimeout = setTimeout(() => gain.classList.remove('pop'), 560);
  }

  function finishSpin() {
    const { endAngle, name } = spin;
    spin = null;
    angle = endAngle % 360;
    stage.classList.remove('rolling', 'flushing');
    stage.style.setProperty('--to', angle + 'deg');
    $('winner-name').textContent = name;
    $('winner-name').classList.toggle('long', name.length > 14);
    $('winner-name').classList.toggle('very-long', name.length > 34);
    $('winner-ticket').hidden = false;
    $('result-announcement').textContent = 'Winner: ' + name;
    $('spin-label').textContent = 'Spin again';
    updateControls();
  }

  function checkSpin() {
    const left = spin.deadline - performance.now();
    if (left <= 0 || prefersStill.matches) {
      finishSpin();
      return;
    }
    if (!spin.flushed && left <= 520) {
      spin.flushed = true;
      stage.classList.add('flushing');
    }
    requestAnimationFrame(checkSpin);
  }

  function startSpin() {
    if (spin || editorError || !people.length) return;
    const now = performance.now();
    const level = levelAt(now);
    let index;
    try {
      index = WheelMath.winner(WheelMath.uniformInt(people.length), level, people.length);
    } catch {
      message('Secure randomness unavailable. Try another browser.');
      return;
    }
    const { duration, travel } = WheelMath.motion(level, index, people.length, angle);
    spin = { name: people[index], endAngle: angle + travel, deadline: now + duration, flushed: false };
    cancelAnimationFrame(waterFrame);
    waterFrame = 0;
    filled = 0;
    showWater(0);
    $('gain').classList.remove('pop');
    clearWinner();
    message('');
    updateControls();
    $('spin-label').textContent = 'Spinning…';
    stage.style.setProperty('--time', duration + 'ms');
    stage.style.setProperty('--from', angle + 'deg');
    stage.style.setProperty('--to', spin.endAngle + 'deg');
    stage.classList.add('rolling');
    checkSpin();
  }

  editor.addEventListener('input', () => { undoText = null; syncEditor(); });
  editor.addEventListener('keydown', event => {
    if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      moveLines(event.key === 'ArrowUp' ? -1 : 1);
    }
  });
  $('clean-text').addEventListener('click', () => {
    if (spin) return;
    const changed = replaceEditor(ParticipantText.clean(editor.value));
    if (!editorError) message(changed ? 'Cleaned. Check the names.' : 'No Teams labels found.');
  });
  $('undo-edit').addEventListener('click', () => {
    if (spin || undoText === null) return;
    editor.value = undoText;
    undoText = null;
    syncEditor();
    editor.focus();
  });
  $('move-up').addEventListener('click', () => moveLines(-1));
  $('move-down').addEventListener('click', () => moveLines(1));
  $('shuffle').addEventListener('click', () => {
    if (spin || editorError) return;
    const shuffled = people.slice();
    try {
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = WheelMath.uniformInt(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
    } catch (_) { message('Secure randomness is unavailable. Unable to shuffle.'); return; }
    replaceEditor(shuffled.join('\n'));
  });
  $('pump').addEventListener('click', pump);
  $('spin').addEventListener('click', () => {
    startSpin();
    track('wheelOfShit-button-spin');
  });
  for (const button of designButtons) button.addEventListener('click', () => selectDesign(button));
  $('theme-toggle').addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(); save(); });

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== ' ' && event.key !== 'Enter') return;
    // Preserve text editing and native keyboard activation of the other controls.
    const target = event.target;
    if (target.isContentEditable || target.matches('textarea, input, select, a, button:not(#pump, #spin)')) return;
    event.preventDefault();
    if (event.repeat || spin) return;
    if (event.key === ' ') pump();
    else startSpin();
  });

  selectDesign(designButtons[Math.floor(Math.random() * designButtons.length)]);
  syncEditor();
  track('wheelOfShit-page-open');
})();
