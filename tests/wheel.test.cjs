// Optional developer check: node tests/wheel.test.cjs (no dependencies).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');

// Check exact filename case and relative paths, including project subdirectory hosting.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g), ...css.matchAll(/url\("([^"]+)"\)/g)];
const tracker = 'https://umami-proxy.klukov.workers.dev/script.js';
assert.equal(refs.filter(([, ref]) => ref === tracker).length, 1);
assert.ok(html.includes('data-website-id="71deff4b-cbb9-4314-b16f-b1f514550ec6"'));
for (const [, ref] of refs) {
  if (ref === tracker) continue;
  const url = new URL(ref, 'https://example.org/wheel-of-fortune/');
  assert.ok(url.href.startsWith('https://example.org/wheel-of-fortune/'), ref);
  let dir = root;
  for (const part of url.pathname.slice('/wheel-of-fortune/'.length).split('/')) {
    assert.ok(fs.readdirSync(dir).includes(part), 'Missing or misnamed file: ' + ref);
    dir = path.join(dir, part);
  }
  assert.ok(fs.statSync(dir).isFile(), ref);
}

const { ParticipantText, WheelMath, Tank } = vm.runInNewContext(
  source.split('// App')[0] + ';({ ParticipantText, WheelMath, Tank });'
);

const defaults = 'Piotr\nPaweł\nKrzyś\nSebastian\nAdrian\nJacek\nKrzysztof\nArtur\nMonika\nMateusz';
const oldSample = 'Alex\nSam\nJordan\nTaylor\nMorgan\nCharlie';
assert.equal(ParticipantText.initial({}), defaults);
assert.equal(ParticipantText.initial({ draft: oldSample }), defaults);
assert.equal(ParticipantText.initial({ draft: oldSample, listVersion: 2 }), oldSample);
assert.equal(ParticipantText.initial({ names: ['Ania', 'Jan'] }), 'Ania\nJan');
assert.equal(ParticipantText.initial({ draft: 'Piotr\n\nPaweł\n' }), 'Piotr\n\nPaweł\n');
assert.equal(ParticipantText.initial({ draft: '' }), '');

const pasted = 'Participants (3)\r\n• Anna Kowalska (Organizer)\r\n09:41\r\n• Jan Nowak (Guest)\r\n• Alex Smith\r\n';
assert.equal(ParticipantText.clean(pasted), 'Anna Kowalska\nJan Nowak\nAlex Smith');
assert.equal(ParticipantText.clean('Uczestnicy (2)\n1. Łukasz Żółć (Organizator)\n2. René O’Connor (Gość)'), 'Łukasz Żółć\nRené O’Connor');
assert.equal(ParticipantText.clean('09:41 Alex Smith\n2026-12-09\n[09:42] Jan Nowak'), 'Alex Smith\nJan Nowak');
assert.equal(ParticipantText.clean('Alex\nAlex\nACME department\nJean-Luc Picard\nMary (Engineering)'), 'Alex\nAlex\nACME department\nJean-Luc Picard\nMary (Engineering)');
assert.equal(ParticipantText.clean('\u200bAlex\u00a0Smith\n\n Sam\tJones '), 'Alex Smith\nSam Jones');
assert.equal(ParticipantText.parse(' \nAlex\nAlex\n ').names.join('|'), 'Alex|Alex');
assert.equal(ParticipantText.parse('').names.length, 0);
assert.equal(ParticipantText.parse(Array(100).fill('Alex').join('\n')).error, '');
assert.ok(ParticipantText.parse(Array(101).fill('Alex').join('\n')).error);
assert.ok(ParticipantText.parse('a'.repeat(81)).error);
assert.equal(ParticipantText.parse('a'.repeat(81)).names[0].length, 81, 'Never truncate an invalid draft');
assert.equal(ParticipantText.move('Alex\nSam\nJordan', 5, 5, -1).text, 'Sam\nAlex\nJordan');
assert.equal(ParticipantText.move('Alex\nSam\nJordan', 0, 9, 1).text, 'Jordan\nAlex\nSam');
assert.equal(ParticipantText.move('Alex\nSam', 0, 0, -1), null);
assert.equal(ParticipantText.move('Alex\nSam', 8, 8, 1), null);
assert.equal(ParticipantText.move('Alex\n\nSam', 6, 9, -1).text, 'Alex\nSam\n');

// A pump must have 201 equally likely outcomes, without 32-bit modulo bias.
const amounts = new Set();
for (let raw = 0; raw <= 200; raw++) {
  const { level, amount } = Tank.pump(0, buffer => { buffer[0] = raw; });
  assert.equal(level, amount);
  assert.match(Tank.format(amount), /^(?:[45]\.\d{2}|6\.00)$/);
  amounts.add(Tank.format(amount));
}
assert.equal(amounts.size, 201);
assert.equal(Tank.pump(99, buffer => { buffer[0] = 200; }).level, 100);
assert.equal(Tank.format(0), '0.00');
assert.equal(Tank.format(52.076), '52.08');
assert.equal(Tank.format(100), '100.00');

// The last litre drains at the threshold rate until the tank is empty.
assert.equal(Tank.drainRate(0), 0);
for (const level of [0.01, 0.5, 0.99, 1]) assert.equal(Tank.drainRate(level), 10 / 19);
assert.equal(Tank.format(Tank.level(1, 0.95)), '0.50');
assert.equal(Tank.level(1, 1.9), 0);
assert.equal(Tank.format(Tank.level(0.5, 0.93)), '0.01');
assert.equal(Tank.level(0.5, 0.95), 0);

// The leak stays proportional above the threshold, even if a frame crosses it.
assert.equal(Tank.drainRate(2), 20 / 19);
assert.equal(Tank.drainRate(4), 40 / 19);
assert.equal(Tank.drainRate(9.5), 5);
assert.equal(Tank.drainRate(47.5), 25);
assert.equal(Tank.drainRate(95), 50);
const timeFromTwoToOne = 1.9 * Math.LN2;
assert.ok(Math.abs(Tank.level(2, timeFromTwoToOne) - 1) < 1e-10);
assert.ok(Math.abs(Tank.level(2, timeFromTwoToOne + 0.95) - 0.5) < 1e-10);
assert.equal(Tank.level(2, timeFromTwoToOne + 1.9), 0);
assert.equal(Tank.format(Tank.level(100, 1)), '59.08');
assert.ok(Tank.level(100, 10.63) > 0);
assert.equal(Tank.level(100, 10.65), 0);
for (const initial of [0, 0.5, 0.99, 1, 1.01, 3, 4, 5, 5.67, 10, 25, 50, 80, 99, 100]) {
  assert.equal(Tank.level(initial, 0), initial);
  assert.equal(Tank.level(initial, -1), initial);
  assert.equal(Tank.level(initial, 3600), 0);
  // Splitting elapsed time into frames must not change the result.
  for (const seconds of [0.07, 1, 10]) {
    const split = Tank.level(Tank.level(initial, 0.037), seconds - 0.037);
    assert.ok(Math.abs(split - Tank.level(initial, seconds)) < 1e-6);
  }
}
function heldPace(hz, seconds) {
  let level = 0;
  for (let i = 0; i < hz * seconds; i++) {
    level = Tank.pump(Tank.level(level, 1 / hz), buffer => { buffer[0] = 100; }).level;
  }
  return level;
}
// Sample the whole interval between steady 5 L strokes, including the dip before the next one.
for (const [hz, expectedMean] of [[2, 19], [5, 47.5], [7, 66.5], [8, 76], [9, 85.5], [10, 95]]) {
  const peak = heldPace(hz, 40);
  assert.ok(Math.abs(peak - Tank.level(peak, 1 / hz) - 5) < 1e-6);
  let total = 0;
  for (let i = 0; i < 100; i++) total += Tank.level(peak, (i + 0.5) / (100 * hz));
  assert.ok(Math.abs(total / 100 - expectedMean) < 0.001, 'Unexpected mean at ' + hz + ' strokes/s');
}
assert.equal(Tank.format(heldPace(10, 40)), '97.52');
assert.equal(heldPace(11, 10), 100);

// The random draw is shifted by the same hundredths the player sees.
assert.equal(WheelMath.winner(3, 52.076, 7), (3 + 5208) % 7);
for (let count = 1; count <= 100; count++) {
  const outcomes = new Set();
  for (let base = 0; base < count; base++) outcomes.add(WheelMath.winner(base, 4.37, count));
  assert.equal(outcomes.size, count);
}
assert.equal(WheelMath.motion(100, 2, 6, 0).duration, 10000);
assert.equal(WheelMath.motion(0, 0, 6, 330).travel, 359);

// Every winner must be reachable, including from just beside a sector's midpoint.
const starts = Array.from({ length: 50 }, (_, i) => 7.2 * i);
let checks = 0;
for (let count = 1; count <= 100; count++) {
  for (let winner = 0; winner < count; winner++) {
    const centered = 360 - (winner + 0.5) * 360 / count;
    for (const angle of [centered, centered - 0.24, centered + 0.75, ...starts]) {
      for (const level of [0, 25, 50, 75, 100]) {
        const motion = WheelMath.motion(level, winner, count, angle);
        const end = ((angle + motion.travel) % 360 + 360) % 360;
        assert.equal(Math.floor(((360 - end) % 360) / (360 / count)), winner);
        assert.ok(motion.duration <= 10000);
        if (level === 0) assert.ok(motion.travel <= 359);
        checks++;
      }
    }
  }
}
let draws = 0;
assert.equal(WheelMath.uniformInt(3, buffer => { buffer[0] = draws++ === 0 ? 4294967295 : 5; }), 2);
assert.equal(draws, 2);
console.log(`PASS: site paths, editor, stochastic pump, two-stage drain, steady levels, pressure offset; ${checks} wheel landing/time cases.`);
