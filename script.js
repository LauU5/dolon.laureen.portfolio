// ── Scripts propres à chaque page (relancés après chaque changement de page) ──
function initPage() {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  document.querySelectorAll('.poster').forEach(b => b.addEventListener('click', () => {
    const img = document.getElementById('lb-img');
    img.src = b.dataset.src;
    img.alt = 'Affiche ' + b.dataset.cap;
    document.getElementById('lb-cap').textContent = b.dataset.cap;
    lb.showModal();
  }));
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
}
initPage();

// ── Les bulles du ciel réagissent légèrement au scroll ──
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduit) {
  const sky = document.querySelector('.sky');
  addEventListener('scroll', () => sky.style.setProperty('--y', scrollY), { passive: true });
}

// ── Navigation sans rechargement ──
// Le contenu (<main>) est remplacé sans recharger la page : la musique n'est donc jamais coupée.
// Si quelque chose échoue, on retombe sur une navigation normale.
const racine = document.documentElement;
if (!document.startViewTransition) racine.classList.add('no-vt');
let enCours = false;

const fichier = p => p.split('/').pop() || 'index.html';
const majNav = chemin => {
  document.querySelectorAll('.nav nav a').forEach(a => {
    const ici = fichier(new URL(a.href).pathname) === fichier(chemin);
    if (ici) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
};

async function aller(url, { push = true, x = null, y = null } = {}) {
  if (enCours) return;
  enCours = true;
  let doc;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    if (!doc.querySelector('main')) throw new Error('pas de <main>');
  } catch (_) {
    location.href = url; // repli : navigation classique
    return;
  }
  const changer = () => {
    document.title = doc.title;
    const meta = document.querySelector('meta[name="description"]');
    const nouvelle = doc.querySelector('meta[name="description"]');
    if (meta && nouvelle) meta.content = nouvelle.content;
    if (push) history.pushState({}, '', url);
    const main = document.querySelector('main');
    main.replaceWith(document.adoptNode(doc.querySelector('main')));
    majNav(new URL(url, location.href).pathname);
    scrollTo(0, 0);
    initPage();
    const m = document.querySelector('main');
    m.setAttribute('tabindex', '-1');
    m.focus({ preventScroll: true });
  };
  try {
    if (reduit) {
      changer();
    } else if (document.startViewTransition) {
      racine.style.setProperty('--vt-x', (x ?? innerWidth / 2) + 'px');
      racine.style.setProperty('--vt-y', (y ?? innerHeight * 0.65) + 'px');
      await document.startViewTransition(changer).finished;
    } else {
      racine.classList.add('quitte');
      await new Promise(r => setTimeout(r, 280));
      changer();
      racine.classList.remove('quitte');
    }
  } finally {
    enCours = false;
  }
}

document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !/(\.html|\/)$/.test(u.pathname)) return;
  if (u.hash && u.pathname === location.pathname) return; // ancre dans la même page
  e.preventDefault();
  if (u.pathname === location.pathname) { scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' }); return; }
  let x = e.clientX, y = e.clientY;
  if (e.detail === 0) { // activation au clavier : on part du centre du lien
    const r = a.getBoundingClientRect();
    x = r.left + r.width / 2; y = r.top + r.height / 2;
  }
  aller(u.href, { x, y });
});
addEventListener('popstate', () => aller(location.href, { push: false }));

// Musique de fond : désactivée par défaut, chargée seulement au clic, reprise entre les pages
(() => {
  const btn = document.querySelector('.son');
  if (!btn) return;
  // ➜ Colle ici ton lien : fichier MP3 ('audio/musique.mp3'), lien Spotify ou lien YouTube
  const SRC = 'audio/LEASE.mp3', KEY = 'son';

  // Spotify / YouTube : on affiche leur lecteur officiel dans un panneau en verre
  const embedDepuis = u => {
    let m;
    if ((m = u.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/)))
      return { src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, hauteur: '152px' };
    if ((m = u.match(/youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/)([\w-]{11})|youtu\.be\/([\w-]{11})/))) {
      const id = m[1] || m[2];
      return { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&loop=1&playlist=${id}&rel=0`, ratio: '16 / 9' };
    }
    if ((m = u.match(/youtube\.com\/playlist\?(?:[^#]*&)?list=([\w-]+)/)))
      return { src: `https://www.youtube-nocookie.com/embed/videoseries?list=${m[1]}&autoplay=1&loop=1&rel=0`, ratio: '16 / 9' };
    return null;
  };
  const embed = embedDepuis(SRC);
  if (embed) {
    let panneau = null;
    const etat = ouvert => {
      btn.setAttribute('aria-pressed', ouvert);
      btn.setAttribute('aria-label', ouvert ? 'Fermer le lecteur de musique' : 'Ouvrir le lecteur de musique');
    };
    const fermer = () => { if (panneau) { panneau.remove(); panneau = null; } etat(false); };
    btn.hidden = false;
    etat(false);
    btn.addEventListener('click', () => {
      if (panneau) return fermer();
      panneau = document.createElement('div');
      panneau.className = 'lecteur glass';
      const f = document.createElement('iframe');
      f.src = embed.src; // chargé seulement au clic
      f.title = 'Lecteur de musique';
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      if (embed.hauteur) f.style.height = embed.hauteur;
      if (embed.ratio) f.style.aspectRatio = embed.ratio;
      panneau.append(f);
      document.body.append(panneau);
      etat(true);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && panneau) { fermer(); btn.focus(); } });
    return;
  }
  let audio = null;
  const lire = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const noter = o => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...lire(), ...o })); } catch (_) {} };
  const afficher = on => {
    btn.setAttribute('aria-pressed', on);
    btn.setAttribute('aria-label', on ? 'Couper la musique de fond' : 'Activer la musique de fond');
  };
  const piste = () => {
    if (audio) return audio;
    audio = new Audio(SRC);
    audio.loop = true;
    audio.volume = 0.25;
    const t = lire().t || 0;
    audio.addEventListener('loadedmetadata', () => { if (t && t < audio.duration) audio.currentTime = t; }, { once: true });
    audio.addEventListener('error', () => { afficher(false); noter({ on: false }); console.warn('Musique : impossible de lire', SRC, '(fichier introuvable ou lien non reconnu)'); });
    return audio;
  };
  const jouer = async () => {
    try { await piste().play(); afficher(true); noter({ on: true }); }
    catch (_) { afficher(false); } // lecture refusée par le navigateur : un clic suffira
  };
  const couper = () => {
    if (audio) { audio.pause(); noter({ t: audio.currentTime }); }
    afficher(false); noter({ on: false });
  };
  const sauver = () => { if (audio && !audio.paused) noter({ t: audio.currentTime }); };

  btn.hidden = false;
  btn.addEventListener('click', () => (btn.getAttribute('aria-pressed') === 'true' ? couper() : jouer()));
  addEventListener('pagehide', sauver);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sauver(); });
  if (lire().on) jouer();
})();