// main.js — renders the launcher grid from the vendored fleet catalog, then
// layers live status (latest version + ship time) from each app's changelog.
// The static render never waits on the network: offline, every card still
// works as a plain link.

import { publicFleet } from '../vendor/polecat-shell/catalog.js';
import { icon } from '../vendor/polecat-shell/icons.js';
import { relTime } from '../vendor/polecat-shell/ui.js';
import { siteFooter } from '../vendor/polecat-shell/site-chrome.js';
import { applyTheme, toggleMode, effectiveMode } from '../vendor/polecat-shell/theme.js';
import { appStatus } from './ingest.js';
import { initAuthUi } from './auth-ui.js';
import { initConnect } from './connect.js';

const grid = document.getElementById('appsGrid');

// Launcher display order (a polecat.live presentation choice — the shared
// catalog stays in its own order for every app's waffle). Anything not listed
// falls to the end in catalog order.
const ORDER = ['chat', 'analytics', 'modelserver', 'relay', 'jobtracker', 'manager', 'storyloom', 'fm1', 'autoselector', 'games'];
// The two we build mostly for the joy of it — tagged "for fun" on the grid.
const FUN = new Set(['autoselector', 'games']);

function card(app){
  const a = document.createElement('a');
  a.className = 'app-card reveal';
  a.id = app.id;
  a.href = app.url;
  a.target = '_blank';          // open apps in a new tab, leaving the launcher put
  a.rel = 'noopener';
  a.style.setProperty('--c', app.accent);
  a.style.setProperty('--c2', app.accent2 || app.accent);
  a.innerHTML = `
    <div class="app-top">
      <div class="app-glyph">${app.id === 'fm1' ? waveform : icon(app.icon, 24)}</div>
      <div>
        <div class="app-name">${app.name}${FUN.has(app.id) ? '<span class="app-fun">for fun</span>' : ''}</div>
        <div class="app-host">${app.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</div>
      </div>
    </div>
    <div class="app-tagline">${app.tagline}</div>
    <div class="app-status" data-status>
      <span class="app-dot${app.status === 'live' ? '' : ' soon'}"></span>
      <span>${app.status === 'live' ? 'Live' : 'Coming soon'}</span>
    </div>
    <span class="app-open" aria-hidden="true">${icon('arrowRight', 18)}</span>`;
  return a;
}

async function hydrate(app, el){
  const s = await appStatus(app);
  if(!s || !s.v) return 0; // offline / unreachable → static card stands
  const row = el.querySelector('[data-status]');
  row.innerHTML = `
    <span class="app-dot"></span>
    <span>v${s.v}${s.ts ? ` · shipped ${relTime(s.ts)}` : ''}</span>`;
  return s.v;
}

// Custom hosts Storyloom and FM1 at distinct paths. List it on the homepage without
// registering the entire Custom domain as a shared shell application.
const apps = publicFleet();
const waveform = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4M6 6v12M9 3v18M12 8v8M15 5v14M18 7v10M21 10v4"/></svg>';
if(!apps.some(a => a.id === 'fm1')) apps.push({
  id: 'fm1', name: 'FM1 Ambient Studio', url: 'https://custom.polecat.live/fm1/',
  accent: '#f48759', accent2: '#e0584b', status: 'live',
  tagline: 'Turn your camera into music. Arrange eight tracks with samples or a live FM-1.',
});
if(!apps.some(a => a.id === 'storyloom')) apps.push({
  id: 'storyloom', name: 'Storyloom', url: 'https://custom.polecat.live/storyloom/',
  icon: 'book', accent: '#9568ed', accent2: '#4e46c5', status: 'live',
  tagline: 'Map your plot, write scenes and play out alternate endings.',
});
apps.sort((a, b) => {
  const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
});
const els = apps.map(card);
grid.replaceChildren(...els);
grid.setAttribute('aria-busy', 'false');

// Keep filtering local and independent of release status. Ignore spaces and
// punctuation so FM1, FM-1 and FM 1 all find the same studio.
const filter = document.getElementById('appFilter');
const result = document.getElementById('appCount');
filter.insertAdjacentHTML('beforebegin', icon('search', 18));
const aliases = {
  fm1: 'MIDI M-VAVE synth synthesizer ambient audio composition hooks Chicago 4D score composer',
  chat: 'AI chatbot', analytics: 'analytics dashboards', modelserver: 'AI hosting',
  jobtracker: 'jobs project management', relay: 'p2p', games: 'arcade', autoselector: 'automobiles',
};
const normalize = str => str.toLowerCase().replace(/[^a-z0-9]/g, '');
const keywords = apps.map(app => normalize([app.id, app.name, app.url, app.tagline, aliases[app.id]].join(' ')));
function filterApps(){
  const terms = filter.value.trim().split(/\s+/).map(normalize).filter(Boolean);
  let count = 0;
  els.forEach((el, i) => {
    el.hidden = !terms.every(term => keywords[i].includes(term));
    if(!el.hidden) count++;
  });
  result.textContent = !terms.length ? '' : count ? count + (count === 1 ? ' app' : ' apps') : 'No matches';
}
filter.addEventListener('input', filterApps);
filter.addEventListener('keydown', e => {
  if(e.key === 'Escape'){ filter.value = ''; filterApps(); }
  if(e.key === 'Enter' && !e.isComposing){
    const visible = els.filter(el => !el.hidden);
    if(visible.length === 1) visible[0].click();
  }
});
filter.parentElement.hidden = false;
filterApps();

// The cards appear after the HTML has loaded. A link like /#fm1 should
// arrive at the app even if the browser already tried to find the fragment.
function locateApp(){
  const card = els.find(el => el.id === location.hash.slice(1));
  if(!card) return;
  if(card.hidden){ filter.value = ''; filterApps(); }
  card.scrollIntoView({ block: 'center', behavior: 'instant' });
}
addEventListener('hashchange', locateApp);
if(location.hash) requestAnimationFrame(locateApp);

// A little bonus: a barely-there mark tucked in the corner that opens Kevin's
// workshop of made things. Hidden in plain sight — faint until you find it.
const mystery = document.createElement('a');
mystery.className = 'mystery';
mystery.href = 'https://custom.polecat.live/';
mystery.target = '_blank';
mystery.rel = 'noopener';
mystery.setAttribute('aria-label', 'a workshop of made things');
mystery.title = '?';
mystery.textContent = '◆';
document.body.appendChild(mystery);

// Live stats band: app count is static truth; the releases figure sums each
// app's LATEST_VERSION (version numbers ≈ shipped releases). Falls back to
// the hardcoded copy when offline — never show a lower live number than the
// static one.
const appStat = document.querySelector('[data-stat="apps"]');
if(appStat) appStat.textContent = apps.filter(a => a.status === 'live').length;
let releaseSum = 0, hydrated = 0;
const relStat = document.querySelector('[data-stat="releases"]');
apps.forEach((app, i) => {
  if(app.status !== 'live') return;
  hydrate(app, els[i]).then(v => {
    if(v){ releaseSum += v; hydrated++; }
    if(relStat && hydrated >= 3 && releaseSum > 900) relStat.textContent = releaseSum.toLocaleString() + '+';
  });
});

// scroll reveal (matches the original polecat site behavior)
const io = new IntersectionObserver((entries) => {
  for(const e of entries) if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); }
}, { threshold: .08 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// stats count up from zero when the band scrolls into view (skipped for
// reduced-motion users — they get the final numbers immediately)
const band = document.getElementById('statsBand');
if(band && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  const so = new IntersectionObserver((entries) => {
    if(!entries.some(e => e.isIntersecting)) return;
    so.disconnect();
    band.querySelectorAll('.stat b').forEach(el => {
      const raw = el.textContent;
      if(/%/.test(raw)) return;                        // percentages stay put (not a countable total)
      const target = parseInt(raw.replace(/[^0-9]/g, ''), 10);
      if(!target || target < 2) return;                // "1" stays put
      const suffix = /\+/.test(raw) ? '+' : '';
      const t0 = performance.now(), dur = 1100;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur), eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString() + suffix;
        if(p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: .4 });
  so.observe(band);
}

initAuthUi(document.getElementById('signInBtn'));
initConnect(document.getElementById('connectForm'));

// theme toggle: the inline pre-paint <script> in <head> already stamped
// data-theme before first render (no flash) — this just syncs the
// theme-color meta tag and wires the button. Icon shown is the theme a
// click switches TO, not the current one.
applyTheme();
const themeToggle = document.getElementById('themeToggle');
if(themeToggle){
  const paintThemeToggle = () => {
    const dark = effectiveMode() === 'dark';
    themeToggle.innerHTML = icon(dark ? 'sun' : 'moon', 18);
    themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  };
  paintThemeToggle();
  themeToggle.addEventListener('click', () => { toggleMode(); paintThemeToggle(); });
}

// mobile nav drawer: the top nav's wayfinding links are hidden below 640px
// with nowhere to go (UX sweep #62 finding #4) — this hamburger reveals them.
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
if(navToggle && navLinks){
  navToggle.innerHTML = icon('menu', 20);
  const setOpen = (open) => {
    navLinks.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    navToggle.innerHTML = icon(open ? 'close' : 'menu', 20);
  };
  navToggle.addEventListener('click', () => setOpen(!navLinks.classList.contains('open')));
  navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', e => { if(e.key === 'Escape') setOpen(false); });
  document.addEventListener('click', e => {
    if(!navLinks.classList.contains('open')) return;
    // composedPath, not e.target: setOpen() swaps navToggle's icon markup
    // mid-bubble, detaching the original target before the event reaches
    // here — a plain .contains(e.target) check would misfire on that.
    const path = e.composedPath();
    if(!path.includes(navLinks) && !path.includes(navToggle)) setOpen(false);
  });
}

// ── glamour v2: scroll progress + card tilt (the drifting aurora backdrop is
// pure CSS — see .aurora in site.css). The old pointer-following spotlight was
// removed; the aurora carries the ambient glow now.
// All motion-gated: nothing runs for reduced-motion users, and the pointer
// effects only bind on fine pointers (no jitter on touch).
const noMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;

if (!noMotion) {
  // scroll progress thread (rAF-throttled; CSS reads --scroll)
  const bar = document.querySelector('.scroll-progress');
  if (bar) {
    let ticking = false;
    const paint = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.setProperty('--scroll', max > 0 ? Math.min(1, scrollY / max) : 0);
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }, { passive: true });
    paint();
  }
}

if (!noMotion && finePointer) {
  // app cards: gentle 3D tilt toward the pointer
  grid.addEventListener('pointermove', (e) => {
    const card = e.target.closest('.app-card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - .5;   // -0.5 … 0.5
    const py = (e.clientY - r.top) / r.height - .5;
    card.style.setProperty('--ry', (px * 7).toFixed(2) + 'deg');
    card.style.setProperty('--rx', (py * -7).toFixed(2) + 'deg');
  });
  grid.addEventListener('pointerout', (e) => {
    const card = e.target.closest('.app-card');
    if (card && !card.contains(e.relatedTarget)) {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    }
  });
}

// The shared fleet footer (root variant) — same look/feel as every app's
// footer, keeps the sharp Pole·cat wordmark, drops the old "What's new" link.
siteFooter('#siteFooter', {
  links: [
    { href: '#apps', label: 'Apps' },
    { href: '#work', label: 'Consulting' },
    { href: '#connect', label: 'Connect' },
    { href: 'https://www.linkedin.com/in/kevinrhaas/', label: 'LinkedIn', ext: true },
    { href: 'privacy/', label: 'Privacy' },
  ],
  root: true,
  theme: 'auto',
  meta: '© 2026 Polecat.live · GPL-3.0 · a collective of one, made with joy',
});
