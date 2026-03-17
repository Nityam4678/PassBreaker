/**
 * =============================================================
 * PASSWORD CRACKING SIMULATOR — script.js (v2)
 * Fixed: async brute force, dynamic charset, proper dictionary
 * =============================================================
 */

'use strict';

// ─────────────────────────────────────────────────────────────
//  CHARACTER SET DEFINITIONS
// ─────────────────────────────────────────────────────────────

const CHARSETS = {
  lower:   'abcdefghijklmnopqrstuvwxyz',
  upper:   'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*',
};

// ─────────────────────────────────────────────────────────────
//  DICTIONARY (50 most common passwords)
// ─────────────────────────────────────────────────────────────

const DICTIONARY = [
  'password', '123456', '12345678', 'qwerty', 'abc123',
  '111111', '123123', 'admin', 'letmein', 'welcome',
  'monkey', 'dragon', 'master', 'shadow', 'superman',
  'iloveyou', 'sunshine', 'princess', 'football', 'baseball',
  'login', 'pass', 'test', 'guest', 'hello',
  'root', 'toor', 'pass123', 'trustno1', 'solo',
  'batman', 'ninja', 'hunter', 'ranger', 'secret',
  'cheese', 'liberty', 'mustang', 'michael', 'jessica',
  'password1', 'starwars', 'access', 'love', 'magic',
  'zaq1zaq1', 'password123', '123qwe', '1q2w3e', 'qwerty123',
];

// ─────────────────────────────────────────────────────────────
//  SPEED SETTINGS  →  delay in milliseconds per UI update tick
// ─────────────────────────────────────────────────────────────

const SPEED_MAP = {
  1: { label: 'Very Slow', delayMs: 300,  batchSize: 1    },
  2: { label: 'Slow',      delayMs: 120,  batchSize: 5    },
  3: { label: 'Medium',    delayMs: 30,   batchSize: 50   },
  4: { label: 'Fast',      delayMs: 8,    batchSize: 500  },
  5: { label: 'Turbo',     delayMs: 0,    batchSize: 5000 },
};

/** Max console lines rendered before pruning old entries */
const MAX_CONSOLE_LINES = 300;

// ─────────────────────────────────────────────────────────────
//  DOM ELEMENT REFERENCES
// ─────────────────────────────────────────────────────────────

const DOM = {
  // Controls
  passwordInput:    document.getElementById('password-input'),
  toggleVisibility: document.getElementById('toggle-visibility'),
  attackType:       document.getElementById('attack-type'),
  attackDesc:       document.getElementById('attack-description'),
  speedRange:       document.getElementById('speed-range'),
  speedValue:       document.getElementById('speed-value'),
  startBtn:         document.getElementById('start-btn'),
  stopBtn:          document.getElementById('stop-btn'),
  resetBtn:         document.getElementById('reset-btn'),

  // Charset
  charsetGroup:     document.getElementById('charset-group'),
  charsetPreview:   document.getElementById('charset-preview'),
  charsetBtns:      document.querySelectorAll('.charset-btn'),

  // Strength meter
  strengthBar:      document.getElementById('strength-bar'),
  strengthLabel:    document.getElementById('strength-label'),
  strengthScore:    document.getElementById('strength-score'),
  critLength:       document.getElementById('crit-length'),
  critUpper:        document.getElementById('crit-upper'),
  critLower:        document.getElementById('crit-lower'),
  critNumber:       document.getElementById('crit-number'),
  critSpecial:      document.getElementById('crit-special'),

  // Stats
  statAttempts:     document.getElementById('stat-attempts'),
  statTime:         document.getElementById('stat-time'),
  statCurrent:      document.getElementById('stat-current'),
  statStatus:       document.getElementById('stat-status'),
  statusBadge:      document.getElementById('status-badge'),

  // Progress
  progressFill:     document.getElementById('progress-fill'),
  progressPct:      document.getElementById('progress-pct'),

  // Console
  consoleOutput:    document.getElementById('console-output'),
  clearConsoleBtn:  document.getElementById('clear-console'),

  // Result
  resultBanner:     document.getElementById('result-banner'),
  resultIcon:       document.getElementById('result-icon'),
  resultTitle:      document.getElementById('result-title'),
  resultMessage:    document.getElementById('result-message'),
};

// ─────────────────────────────────────────────────────────────
//  SIMULATION STATE
// ─────────────────────────────────────────────────────────────

const sim = {
  running:      false,   // True while an attack is in progress
  abortFlag:    false,   // Set to true to signal async loop to stop
  timerHandle:  null,    // setInterval handle for elapsed-time display
  startTime:    0,       // Date.now() at attack start
  elapsedMs:    0,       // Milliseconds elapsed (updated by timer)
  attempts:     0,       // Total guesses made
  target:       '',      // The password we're trying to crack
};

// ─────────────────────────────────────────────────────────────
//  CHARSET HELPERS
// ─────────────────────────────────────────────────────────────

/**
 * Reads the active charset toggle buttons and builds the combined charset string.
 * Always returns at least lowercase letters (fallback).
 * @returns {string} Combined character set
 */
function buildCharset() {
  let charset = '';
  DOM.charsetBtns.forEach(btn => {
    if (btn.classList.contains('active')) {
      charset += CHARSETS[btn.dataset.charset] || '';
    }
  });
  // Ensure at least one charset is active (fallback to lowercase)
  return charset || CHARSETS.lower;
}

/** Updates the charset preview label below the toggles */
function updateCharsetPreview() {
  const cs = buildCharset();
  DOM.charsetPreview.textContent = `charset (${cs.length} chars): ${cs}`;
}

// ─────────────────────────────────────────────────────────────
//  MATRIX CANVAS BACKGROUND
// ─────────────────────────────────────────────────────────────

(function initMatrix() {
  const canvas = document.getElementById('matrix-canvas');
  const ctx    = canvas.getContext('2d');
  const FONT   = 14;
  const CHARS  = '01アイウエオカキクケコサシスセソタチツテトナニヌネノ';
  let W, H, cols, drops;

  function setup() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    cols  = Math.floor(W / FONT);
    drops = new Array(cols).fill(1);
  }

  function draw() {
    ctx.fillStyle = 'rgba(5,10,14,0.05)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#00ff88';
    ctx.font = FONT + 'px monospace';
    for (let i = 0; i < cols; i++) {
      const char = CHARS[Math.floor(Math.random() * CHARS.length)];
      ctx.fillText(char, i * FONT, drops[i] * FONT);
      if (drops[i] * FONT > H && Math.random() > 0.975) drops[i] = 0;
      drops[i]++;
    }
  }

  setup();
  setInterval(draw, 60);
  window.addEventListener('resize', setup);
})();

// ─────────────────────────────────────────────────────────────
//  CONSOLE HELPERS
// ─────────────────────────────────────────────────────────────

/**
 * Appends a styled line to the attack console.
 * @param {string} text  - Message to display
 * @param {string} type  - CSS class: 'trying'|'crack'|'error'|'info'|'warn'
 */
function logLine(text, type = '') {
  // Prune oldest entries to keep DOM lean
  const existing = DOM.consoleOutput.querySelectorAll('.console-line:not(.welcome)');
  if (existing.length >= MAX_CONSOLE_LINES) existing[0].remove();

  const p      = document.createElement('p');
  p.className  = 'console-line';

  const prompt  = document.createElement('span');
  prompt.className = 'prompt';
  prompt.textContent = '$';

  const span   = document.createElement('span');
  span.className   = `text ${type}`;
  span.textContent = ' ' + text;

  p.appendChild(prompt);
  p.appendChild(span);
  DOM.consoleOutput.appendChild(p);
  DOM.consoleOutput.scrollTop = DOM.consoleOutput.scrollHeight;
}

/** Clears the console and shows the idle welcome message */
function clearConsole() {
  DOM.consoleOutput.innerHTML =
    '<p class="console-line welcome"><span class="prompt">$</span> Console cleared. Ready for next attack.</p>';
}

// ─────────────────────────────────────────────────────────────
//  STATUS & PROGRESS UI HELPERS
// ─────────────────────────────────────────────────────────────

function setStatusBadge(text, cls = '') {
  DOM.statusBadge.textContent = text;
  DOM.statusBadge.className   = 'status-badge ' + cls;
}

function setProgress(pct) {
  const v = Math.min(100, Math.max(0, pct));
  DOM.progressFill.style.width = v + '%';
  DOM.progressPct.textContent  = Math.floor(v) + '%';
}

/** Show/disable controls based on running state */
function setControlsLocked(locked) {
  DOM.startBtn.disabled        = locked;
  DOM.stopBtn.disabled         = !locked;
  DOM.passwordInput.disabled   = locked;
  DOM.attackType.disabled      = locked;
  DOM.speedRange.disabled      = locked;
  DOM.resetBtn.disabled        = locked;
  DOM.charsetBtns.forEach(b => b.disabled = locked);
}

/** Display the result banner after an attack ends */
function showResultBanner(cracked) {
  const elapsed = (sim.elapsedMs / 1000).toFixed(2);
  DOM.resultBanner.hidden = false;

  if (cracked) {
    DOM.resultBanner.classList.remove('failed-banner');
    DOM.resultIcon.textContent  = '✅';
    DOM.resultTitle.textContent = '🔓 Password Cracked!';
    DOM.resultMessage.innerHTML =
      `Password <code style="color:var(--neon-green)">"${escHtml(sim.target)}"</code> ` +
      `cracked in <strong>${sim.attempts.toLocaleString()} attempts</strong> and ` +
      `<strong>${elapsed}s</strong>.<br>` +
      `⚠️ Weak passwords fall quickly. Use <strong>long, mixed passwords</strong>.`;
  } else {
    DOM.resultBanner.classList.add('failed-banner');
    DOM.resultIcon.textContent  = '🛡️';
    DOM.resultTitle.textContent = 'Not Found / Stopped';
    DOM.resultMessage.innerHTML =
      `Attack ended after <strong>${sim.attempts.toLocaleString()} attempts</strong> ` +
      `and <strong>${elapsed}s</strong>.<br>` +
      `<span style="color:var(--neon-green)">Stronger passwords resist automated attacks.</span>`;
  }
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ─────────────────────────────────────────────────────────────
//  ELAPSED TIMER
// ─────────────────────────────────────────────────────────────

function startTimer() {
  sim.startTime  = Date.now();
  sim.elapsedMs  = 0;
  sim.timerHandle = setInterval(() => {
    sim.elapsedMs = Date.now() - sim.startTime;
    DOM.statTime.textContent = (sim.elapsedMs / 1000).toFixed(2) + 's';
  }, 100);
}

function stopTimer() {
  clearInterval(sim.timerHandle);
  sim.timerHandle = null;
  sim.elapsedMs   = Date.now() - sim.startTime;
  DOM.statTime.textContent = (sim.elapsedMs / 1000).toFixed(2) + 's';
}

// ─────────────────────────────────────────────────────────────
//  SMALL ASYNC DELAY  (allows UI to paint between batches)
// ─────────────────────────────────────────────────────────────

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ─────────────────────────────────────────────────────────────
//  BRUTE FORCE GENERATOR (infinite sequence using a charset)
// ─────────────────────────────────────────────────────────────

/**
 * A generator that yields every combination of `charset` characters
 * starting from length 1 and increasing indefinitely:
 *   a, b, …, z, aa, ab, …, zz, aaa, …
 *
 * This is equivalent to counting in base-N where N = charset.length,
 * but without a fixed upper length — it runs forever until the caller stops.
 *
 * @param {string} charset - Characters to use for generation
 */
function* bruteForceGenerator(charset) {
  const base = charset.length;
  let len = 1;

  while (true) {
    // Iterate all combinations of the current length
    const total = Math.pow(base, len);
    for (let i = 0; i < total; i++) {
      let num   = i;
      let guess = '';
      for (let j = 0; j < len; j++) {
        guess = charset[num % base] + guess;
        num   = Math.floor(num / base);
      }
      yield guess;
    }
    len++; // Move to next length
  }
}

// ─────────────────────────────────────────────────────────────
//  BRUTE FORCE ATTACK  (async, yields to UI between batches)
// ─────────────────────────────────────────────────────────────

/**
 * Runs the brute-force attack asynchronously.
 * Processes `batchSize` guesses per tick, then awaits a small delay
 * so the browser can repaint and stay responsive.
 */
async function runBruteForce() {
  const target    = sim.target;
  const charset   = buildCharset();
  const speed     = SPEED_MAP[DOM.speedRange.value];
  const gen       = bruteForceGenerator(charset);

  logLine(`--- BRUTE FORCE started ---`, 'info');
  logLine(`Target: "${escHtml(target)}" | Charset: ${charset.length} chars | Speed: ${speed.label}`, 'info');

  let found = false;

  while (!sim.abortFlag) {
    // Process a batch of guesses without awaiting
    for (let b = 0; b < speed.batchSize; b++) {
      if (sim.abortFlag) break;

      const { value: guess } = gen.next();
      sim.attempts++;

      // Log every Kth attempt to keep the console readable without flooding
      const logEvery = Math.max(1, Math.floor(speed.batchSize / 5));
      if (sim.attempts % logEvery === 0 || guess === target) {
        logLine(`Trying: ${guess}`, 'trying');
        DOM.statCurrent.textContent  = guess;
        DOM.statAttempts.textContent = sim.attempts.toLocaleString();
      }

      // ── Match check ──
      if (guess === target) {
        found = true;
        // Make sure last guess is always shown
        logLine(`Trying: ${guess}`, 'trying');
        DOM.statCurrent.textContent  = guess;
        DOM.statAttempts.textContent = sim.attempts.toLocaleString();
        DOM.statCurrent.classList.add('cracked-val');
        break;
      }
    }

    if (found || sim.abortFlag) break;

    // Yield to browser paint thread
    if (speed.delayMs > 0) {
      await sleep(speed.delayMs);
    } else {
      // Even at Turbo, yield once per batch via a zero-delay promise
      await sleep(0);
    }
  }

  finishAttack(found);
}

// ─────────────────────────────────────────────────────────────
//  DICTIONARY ATTACK  (async, one word per tick at lower speeds)
// ─────────────────────────────────────────────────────────────

/**
 * Iterates through the predefined DICTIONARY list.
 * If the password is not in the list, reports "Not in dictionary".
 */
async function runDictionaryAttack() {
  const target = sim.target;
  const speed  = SPEED_MAP[DOM.speedRange.value];

  logLine(`--- DICTIONARY ATTACK started ---`, 'info');
  logLine(`Dictionary size: ${DICTIONARY.length} passwords | Speed: ${speed.label}`, 'info');

  // Warn immediately if it's clearly not in the list
  if (!DICTIONARY.includes(target)) {
    logLine(`NOTE: "${escHtml(target)}" is not in the dictionary. Attack will fail.`, 'warn');
  }

  let found = false;

  for (let i = 0; i < DICTIONARY.length; i++) {
    if (sim.abortFlag) break;

    const guess = DICTIONARY[i];
    sim.attempts++;

    DOM.statAttempts.textContent = sim.attempts.toLocaleString();
    DOM.statCurrent.textContent  = guess;
    logLine(`Trying: ${guess}`, 'trying');

    // Dictionary progress is deterministic
    setProgress((i + 1) / DICTIONARY.length * 100);

    if (guess === target) {
      found = true;
      DOM.statCurrent.classList.add('cracked-val');
      break;
    }

    // Delay between attempts (based on speed)
    if (speed.delayMs > 0) {
      await sleep(speed.delayMs);
    } else {
      await sleep(0);
    }
  }

  if (!found && !sim.abortFlag) {
    // Dictionary exhausted with no match
    logLine(`DICTIONARY EXHAUSTED — password not in list.`, 'warn');
    logLine(`Try Brute Force Attack to crack unknown passwords.`, 'info');
  }

  finishAttack(found);
}

// ─────────────────────────────────────────────────────────────
//  ATTACK COMPLETION
// ─────────────────────────────────────────────────────────────

/**
 * Called when an attack finishes (cracked, exhausted, or aborted).
 * @param {boolean} cracked - Whether the password was found
 */
function finishAttack(cracked) {
  stopTimer();
  sim.running  = false;
  setControlsLocked(false);

  const elapsed = (sim.elapsedMs / 1000).toFixed(2);

  if (cracked) {
    setProgress(100);
    setStatusBadge('CRACKED', 'cracked');
    DOM.statStatus.textContent = 'Cracked ✅';
    logLine(``, '');
    logLine(`██████████████████████████████████████`, 'crack');
    logLine(`  PASSWORD CRACKED: "${sim.target}"`, 'crack');
    logLine(`  Attempts : ${sim.attempts.toLocaleString()}`, 'crack');
    logLine(`  Time     : ${elapsed} seconds`, 'crack');
    logLine(`██████████████████████████████████████`, 'crack');

  } else if (sim.abortFlag) {
    setStatusBadge('STOPPED', 'failed');
    DOM.statStatus.textContent = 'Stopped';
    logLine(`Attack stopped by user after ${sim.attempts.toLocaleString()} attempts.`, 'warn');

  } else {
    setStatusBadge('FAILED', 'failed');
    DOM.statStatus.textContent = 'Not Found ❌';
    logLine(`Attempts: ${sim.attempts.toLocaleString()} | Time: ${elapsed}s`, 'info');
  }

  showResultBanner(cracked);
}

// ─────────────────────────────────────────────────────────────
//  START SIMULATION
// ─────────────────────────────────────────────────────────────

/**
 * Validates input, resets state, and launches the selected attack.
 */
async function startSimulation() {
  const password = DOM.passwordInput.value;

  // ── Validation ──
  if (!password) {
    logLine('ERROR: Please enter a target password first.', 'error');
    DOM.passwordInput.focus();
    return;
  }

  if (sim.running) return; // Guard against double-click

  // ── Charset validation for brute force ──
  const attackType = DOM.attackType.value;
  if (attackType === 'brute') {
    const charset = buildCharset();
    // Check all characters in the target are covered by the active charset
    for (const ch of password) {
      if (!charset.includes(ch)) {
        logLine(
          `ERROR: Character "${ch}" in your password is not in the selected charset.`,
          'error'
        );
        logLine(`Enable the correct charset options and try again.`, 'warn');
        return;
      }
    }
  }

  // ── Reset state ──
  sim.running   = true;
  sim.abortFlag = false;
  sim.attempts  = 0;
  sim.target    = password;

  // ── Reset UI ──
  clearConsole();
  setProgress(0);
  setStatusBadge('RUNNING', 'running');
  setControlsLocked(true);
  DOM.resultBanner.hidden = true;
  DOM.resultBanner.classList.remove('failed-banner');
  DOM.statCurrent.classList.remove('cracked-val');
  DOM.statAttempts.textContent = '0';
  DOM.statCurrent.textContent  = '—';
  DOM.statStatus.textContent   = 'Running…';

  startTimer();

  // ── Launch attack ──
  if (attackType === 'brute') {
    await runBruteForce();
  } else {
    await runDictionaryAttack();
  }
}

// ─────────────────────────────────────────────────────────────
//  STOP SIMULATION
// ─────────────────────────────────────────────────────────────

/**
 * Signals the async attack loop to stop on its next iteration.
 * The actual cleanup happens inside finishAttack().
 */
function stopSimulation() {
  if (!sim.running) return;
  sim.abortFlag = true;
  // The async loop will call finishAttack() after noticing abortFlag
}

// ─────────────────────────────────────────────────────────────
//  RESET SIMULATION
// ─────────────────────────────────────────────────────────────

/**
 * Stops any running attack and resets all state and UI to defaults.
 */
function resetSimulation() {
  // Signal stop
  sim.abortFlag = true;
  sim.running   = false;
  stopTimer();

  // Reset tracked state
  sim.attempts  = 0;
  sim.target    = '';
  sim.elapsedMs = 0;

  // Reset UI
  clearConsole();
  setProgress(0);
  setStatusBadge('IDLE', '');
  setControlsLocked(false);
  DOM.stopBtn.disabled        = true;
  DOM.resultBanner.hidden     = true;
  DOM.resultBanner.classList.remove('failed-banner');
  DOM.statAttempts.textContent = '0';
  DOM.statTime.textContent     = '0.00s';
  DOM.statCurrent.textContent  = '—';
  DOM.statCurrent.classList.remove('cracked-val');
  DOM.statStatus.textContent   = 'Idle';

  logLine('Simulation reset. Ready for a new attack.', 'info');
}

// ─────────────────────────────────────────────────────────────
//  ATTACK TYPE SWITCH — update description & show/hide charset
// ─────────────────────────────────────────────────────────────

const ATTACK_DESCS = {
  brute:
    'Generates EVERY combination of selected characters, starting from length 1. ' +
    'Will always crack the password if the correct charset is enabled.',
  dictionary:
    `Tries ${DICTIONARY.length} common real-world passwords. Fast, but only works ` +
    `if the password is in the list.`,
};

function onAttackTypeChange() {
  const type = DOM.attackType.value;
  DOM.attackDesc.textContent = ATTACK_DESCS[type];

  // Show charset group only for brute force
  if (type === 'brute') {
    DOM.charsetGroup.classList.remove('hidden');
  } else {
    DOM.charsetGroup.classList.add('hidden');
  }
}

// ─────────────────────────────────────────────────────────────
//  SPEED LABEL
// ─────────────────────────────────────────────────────────────

function onSpeedChange() {
  DOM.speedValue.textContent = SPEED_MAP[DOM.speedRange.value].label;
}

// ─────────────────────────────────────────────────────────────
//  PASSWORD STRENGTH METER
// ─────────────────────────────────────────────────────────────

/**
 * Evaluates password strength based on 5 criteria and updates the UI.
 * Score: 1 pt each for length≥8, uppercase, lowercase, digit, special char.
 * 0–1 = Weak, 2–3 = Medium, 4–5 = Strong.
 */
function evaluateStrength(pw) {
  const crits = {
    length:  pw.length >= 8,
    upper:   /[A-Z]/.test(pw),
    lower:   /[a-z]/.test(pw),
    number:  /[0-9]/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };

  let score = Object.values(crits).filter(Boolean).length;
  if (pw.length < 4 && score > 1) score = 1;

  toggleCrit(DOM.critLength,  crits.length);
  toggleCrit(DOM.critUpper,   crits.upper);
  toggleCrit(DOM.critLower,   crits.lower);
  toggleCrit(DOM.critNumber,  crits.number);
  toggleCrit(DOM.critSpecial, crits.special);

  let label = '—', cls = '', w = '0%', scoreText = '';

  if (pw.length === 0) {
    /* defaults */ } else if (score <= 1) {
    label = '🔴 Weak';   cls = 'weak';   w = '25%'; scoreText = score + '/5';
  } else if (score <= 3) {
    label = '🟡 Medium'; cls = 'medium'; w = '55%'; scoreText = score + '/5';
  } else {
    label = '🟢 Strong'; cls = 'strong'; w = '100%'; scoreText = score + '/5';
  }

  DOM.strengthBar.style.width  = w;
  DOM.strengthBar.className    = 'strength-bar-fill ' + cls;
  DOM.strengthLabel.textContent = label;
  DOM.strengthLabel.className   = 'strength-text ' + cls;
  DOM.strengthScore.textContent = scoreText;
}

function toggleCrit(el, passed) {
  el.classList.toggle('passed', passed);
}

// ─────────────────────────────────────────────────────────────
//  TOGGLE PASSWORD VISIBILITY
// ─────────────────────────────────────────────────────────────

function toggleVisibility() {
  const inp = DOM.passwordInput;
  inp.type = inp.type === 'text' ? 'password' : 'text';
  DOM.toggleVisibility.textContent = inp.type === 'text' ? '🙈' : '👁';
}

// ─────────────────────────────────────────────────────────────
//  EVENT LISTENERS
// ─────────────────────────────────────────────────────────────

// Main controls
DOM.startBtn.addEventListener('click', startSimulation);
DOM.stopBtn.addEventListener('click',  stopSimulation);
DOM.resetBtn.addEventListener('click', resetSimulation);

// Enter key shortcut
DOM.passwordInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !sim.running) startSimulation();
});

// Password field → live strength update
DOM.passwordInput.addEventListener('input', () => {
  evaluateStrength(DOM.passwordInput.value);
});

// Attack type dropdown
DOM.attackType.addEventListener('change', onAttackTypeChange);

// Speed slider
DOM.speedRange.addEventListener('input', onSpeedChange);

// Charset toggle buttons
DOM.charsetBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    // Require at least one active charset
    const activeCount = document.querySelectorAll('.charset-btn.active').length;
    if (btn.classList.contains('active') && activeCount === 1) return; // Can't deactivate last

    btn.classList.toggle('active');
    updateCharsetPreview();
  });
});

// Clear console button
DOM.clearConsoleBtn.addEventListener('click', clearConsole);

// Toggle password visibility button
DOM.toggleVisibility.addEventListener('click', toggleVisibility);

// ─────────────────────────────────────────────────────────────
//  INITIALISATION
// ─────────────────────────────────────────────────────────────

function init() {
  onSpeedChange();
  onAttackTypeChange();
  evaluateStrength('');
  updateCharsetPreview();
  DOM.stopBtn.disabled = true;
  console.log('[PasswordCrackSim v2] Initialized.');
}

init();
