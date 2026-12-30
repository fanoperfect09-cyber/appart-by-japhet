import cfg from './supabase-config.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const root = document.getElementById('app');
const $ = (selector) => document.querySelector(selector);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const STATUS = { nouveau: 'Nouveau', contacte: 'Contacté', confirme: 'Confirmé', annule: 'Annulé' };
const SOURCE = { contact: 'Formulaire contact', reservation: 'Demande de disponibilité', chat: 'Discussion' };

const waLink = (phone) => {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 8) digits = `228${digits}`;
  return digits ? `https://wa.me/${digits}` : null;
};
const telLink = (phone) => {
  const clean = String(phone || '').replace(/[^\d+]/g, '');
  return clean ? `tel:${clean}` : null;
};

let supabase;
let tab = 'stats';
let days = 30;
let leads = [];
let listings = [];
let settings = {};
const BUCKET = 'site-videos';
const MAX_MB = 50;
const VIDEOS = {
  video_accueil: 'Bouton « Voir l’appartement », en haut de l’accueil',
  video_appartement: '« L’appartement, pièce par pièce »',
  video_voiture: '« Votre liberté de mouvement » (voiture)',
};

// ---------- Démarrage et connexion ----------

async function start() {
  if (!cfg?.url || cfg.url.includes('VOTRE') || !cfg.anonKey || cfg.anonKey.includes('VOTRE')) {
    root.innerHTML = '<div class="box"><h1>Configuration manquante</h1><p class="muted">Renseignez l’adresse et la clé publique Supabase dans <code>supabase-config.js</code>.</p></div>';
    return;
  }
  supabase = createClient(cfg.url, cfg.anonKey);
  const { data } = await supabase.auth.getSession();
  if (data.session) await enter();
  else loginView();
}

function loginView(message = '') {
  root.innerHTML = `
    <form class="box" id="login">
      <h1>Espace admin</h1>
      <p class="muted">Appart by Japhet</p>
      <label>Email<input type="email" name="email" autocomplete="username" required /></label>
      <label>Mot de passe<input type="password" name="password" autocomplete="current-password" required /></label>
      <p class="err" id="login-error">${esc(message)}</p>
      <button class="btn full" type="submit">Se connecter</button>
    </form>`;
  $('#login').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
    if (error) {
      $('#login-error').textContent = 'Email ou mot de passe incorrect.';
      return;
    }
    await enter();
  });
}

async function enter() {
  const { data: isAdmin } = await supabase.rpc('is_admin');
  if (!isAdmin) {
    await supabase.auth.signOut();
    loginView('Ce compte n’a pas accès à l’espace admin.');
    return;
  }
  root.innerHTML = `
    <div class="top"><strong>Appart by Japhet · Admin</strong><button class="btn" data-action="logout" type="button">Déconnexion</button></div>
    <nav>
      <button data-tab="stats" type="button">Aperçu</button>
      <button data-tab="leads" type="button">Messages <span id="new-count"></span></button>
      <button data-tab="offers" type="button">Offres</button>
      <button data-tab="media" type="button">Vidéos et TikTok</button>
    </nav>
    <main id="view"></main>`;
  await openTab('stats');
}

async function openTab(name) {
  tab = name;
  document.querySelectorAll('nav button').forEach((button) => button.classList.toggle('on', button.dataset.tab === name));
  if (name === 'stats') await loadStats();
  if (name === 'leads') await loadLeads();
  if (name === 'offers') await loadOffers();
  if (name === 'media') await loadMedia();
}

// ---------- Aperçu : statistiques ----------

async function loadStats() {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Chargement…</p>';
  const { data, error } = await supabase.rpc('admin_stats', { days });
  if (error) {
    view.innerHTML = `<p class="err">${esc(error.message)}</p>`;
    return;
  }
  const max = Math.max(1, ...data.by_day.map((d) => d.visitors));
  const ranking = (rows) => rows.length
    ? `<div class="rank">${rows.map((r) => `<div><span>${esc(r.label)}</span><b>${r.n}</b></div>`).join('')}</div>`
    : '<p class="muted">Pas encore de données.</p>';
  view.innerHTML = `
    <div class="chips">${[7, 30, 90].map((n) => `<button class="chip ${n === days ? 'on' : ''}" data-days="${n}" type="button">${n} jours</button>`).join('')}</div>
    <div class="cards">
      <div class="card"><b>${data.visitors}</b><span>Visiteurs uniques</span></div>
      <div class="card"><b>${data.page_views}</b><span>Pages vues</span></div>
      <div class="card"><b>${data.whatsapp_clicks}</b><span>Clics WhatsApp</span></div>
      <div class="card"><b>${data.booking_opens}</b><span>Demandes de disponibilité ouvertes</span></div>
    </div>
    <h3>Visiteurs par jour</h3>
    <div class="bars">${data.by_day.length ? data.by_day.map((d) => `<div class="bar" title="${esc(d.day)} : ${d.visitors}"><i style="height:${Math.round((d.visitors / max) * 100)}%"></i><span>${esc(d.day.slice(8, 10))}/${esc(d.day.slice(5, 7))}</span></div>`).join('') : '<p class="muted">Pas encore de visites.</p>'}</div>
    <h3>Offres les plus demandées</h3>${ranking(data.top_offers)}
    <h3>D’où viennent les visiteurs</h3>${ranking(data.top_referrers)}
    <p class="note">Ces statistiques sont anonymes : elles comptent les visites, pas les noms. Les noms et numéros apparaissent seulement dans l’onglet Messages, quand la personne a rempli un formulaire.</p>`;
}

// ---------- Messages et demandes ----------

async function loadLeads() {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Chargement…</p>';
  const { data, error } = await supabase.from('leads').select('*').order('created_at', { ascending: false }).range(0, 999);
  if (error) {
    view.innerHTML = `<p class="err">${esc(error.message)}</p>`;
    return;
  }
  leads = data;
  view.innerHTML = `
    <div class="toolbar">
      <input id="q" type="search" placeholder="Rechercher un nom, un numéro…" />
      <select id="st"><option value="all">Tous les statuts</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button class="btn gold" data-action="export" type="button">Exporter (Excel)</button>
    </div>
    <div id="lead-list"></div>`;
  $('#q').addEventListener('input', renderLeads);
  $('#st').addEventListener('change', renderLeads);
  renderLeads();
}

function updateNewCount() {
  const n = leads.filter((l) => l.status === 'nouveau').length;
  const badge = $('#new-count');
  if (badge) badge.textContent = n ? `(${n})` : '';
}

function renderLeads() {
  const query = ($('#q')?.value || '').toLowerCase();
  const status = $('#st')?.value || 'all';
  const rows = leads.filter((l) => (status === 'all' || l.status === status)
    && [l.name, l.phone, l.service, l.message].join(' ').toLowerCase().includes(query));
  updateNewCount();
  $('#lead-list').innerHTML = rows.length ? rows.map((l) => {
    const wa = waLink(l.phone);
    const tel = telLink(l.phone);
    return `
    <article class="lead ${l.status === 'nouveau' ? 'new' : ''}" data-id="${esc(l.id)}">
      <header><div><h4>${esc(l.name)}</h4><small>${esc(fmtDate(l.created_at))} · ${esc(SOURCE[l.source] || l.source)}</small></div></header>
      <div class="tags">
        ${l.phone ? `<span class="tag">📞 ${esc(l.phone)}</span>` : ''}
        ${l.service ? `<span class="tag">${esc(l.service)}</span>` : ''}
        ${l.duration ? `<span class="tag">${esc(l.duration)}</span>` : ''}
      </div>
      ${l.message ? `<p>${esc(l.message)}</p>` : ''}
      <div class="actions">
        ${tel ? `<a class="call" href="${esc(tel)}">Appeler</a>` : ''}
        ${wa ? `<a class="wa" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <select data-status>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <button class="btn danger" data-action="delete-lead" type="button">Supprimer</button>
      </div>
    </article>`;
  }).join('') : '<p class="muted">Aucun message pour le moment.</p>';
}

async function exportCsv() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('leads').select('*').order('created_at', { ascending: false }).range(from, from + 999);
    if (error) { alert(error.message); return; }
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const phone = (value) => (value ? `"=""${String(value).replace(/"/g, '')}"""` : '""');
  const lines = [
    ['Date', 'Nom', 'Téléphone', 'Service', 'Durée', 'Message', 'Statut', 'Source'].map(cell).join(';'),
    ...rows.map((r) => [cell(fmtDate(r.created_at)), cell(r.name), phone(r.phone), cell(r.service), cell(r.duration), cell(r.message), cell(STATUS[r.status]), cell(SOURCE[r.source])].join(';')),
  ];
  const blob = new Blob([`\ufeff${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `contacts-appart-by-japhet-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- Offres : prix et disponibilité ----------

async function loadOffers() {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Chargement…</p>';
  const { data, error } = await supabase.from('listings').select('*').order('category').order('title');
  if (error) {
    view.innerHTML = `<p class="err">${esc(error.message)}</p>`;
    return;
  }
  listings = data;
  view.innerHTML = `
    ${listings.map((o) => `
    <div class="offer" data-id="${esc(o.id)}">
      <h4>${esc(o.title)}</h4><small class="muted">${esc(o.category)}</small>
      <div class="row">
        <label>Prix affiché sur le site<input data-price value="${esc(o.price_text)}" placeholder="Ex. 25 000 FCFA / nuit" /></label>
        <label class="check"><input type="checkbox" data-available ${o.available ? 'checked' : ''} /> Disponible</label>
      </div>
      <div class="actions"><button class="btn" data-action="save-offer" type="button">Enregistrer</button><button class="btn danger" data-action="delete-offer" type="button">Supprimer</button><span class="muted" data-saved></span></div>
    </div>`).join('')}
    <h3>Ajouter une offre</h3>
    <form class="offer" id="new-offer">
      <div class="row">
        <label>Titre exact (identique à celui du site)<input name="title" required /></label>
        <label>Catégorie<select name="category"><option value="appartement">Appartement / villa</option><option value="voiture">Voiture</option><option value="terrain">Terrain</option></select></label>
      </div>
      <div class="actions"><button class="btn gold" type="submit">Ajouter</button></div>
    </form>
    <p class="note">Le prix et « Occupé / Disponible » s’affichent sur la carte de l’offre du site, si le titre est identique à celui de la carte.</p>`;
  $('#new-offer').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { error: insertError } = await supabase.from('listings').insert({ title: String(form.get('title')).trim(), category: form.get('category') });
    if (insertError) { alert(insertError.message); return; }
    await loadOffers();
  });
}

// ---------- Vidéos de l'accueil et lien TikTok ----------

const videoUrl = (file) => supabase.storage.from(BUCKET).getPublicUrl(file).data.publicUrl;
const saveSetting = (key, value) => supabase.from('site_settings').upsert({ key, value, updated_at: new Date().toISOString() });

async function loadMedia() {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Chargement…</p>';
  const { data, error } = await supabase.from('site_settings').select('key,value');
  if (error) {
    view.innerHTML = `<p class="err">${esc(error.message)}</p>`;
    return;
  }
  settings = Object.fromEntries(data.map((row) => [row.key, row.value]));
  view.innerHTML = `
    <h3>Compte TikTok</h3>
    <form class="offer" id="tiktok-form">
      <label>Lien ou nom du compte<input name="tiktok" value="${esc(settings.tiktok)}" placeholder="Ex. @appartbyjaphet" /></label>
      <div class="actions"><button class="btn" type="submit">Enregistrer</button>${settings.tiktok ? `<a class="call" href="${esc(settings.tiktok)}" target="_blank" rel="noopener">Ouvrir TikTok</a>` : ''}<span class="muted" data-saved></span></div>
      <p class="note">Le lien apparaît dans « Contact » et en bas du site. Laissez vide pour le cacher.</p>
    </form>
    <h3>Vidéos de l’accueil</h3>
    ${Object.entries(VIDEOS).map(([key, label]) => `
    <div class="offer" data-video-key="${key}">
      <h4>${label}</h4>
      <small class="muted">${settings[key] ? 'Hébergée dans la base' : 'Encore sur YouTube'}</small>
      ${settings[key] ? `<video class="preview" src="${esc(videoUrl(settings[key]))}" controls playsinline preload="metadata"></video>` : ''}
      <label>${settings[key] ? 'Remplacer la vidéo' : 'Choisir la vidéo'}<input type="file" accept="video/mp4,video/webm" data-video-file /></label>
      <div class="actions"><button class="btn" data-action="send-video" type="button">Envoyer</button>${settings[key] ? '<button class="btn danger" data-action="remove-video" type="button">Revenir à YouTube</button>' : ''}<span class="muted" data-saved role="status"></span></div>
    </div>`).join('')}
    <p class="note">Format MP4 ou WebM, ${MAX_MB} Mo au maximum par vidéo.</p>`;
  $('#tiktok-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const note = event.currentTarget.querySelector('[data-saved]');
    const typed = String(new FormData(event.currentTarget).get('tiktok')).trim();
    const name = typed.match(/^@?([\w.]{2,24})$/);
    const link = name && !/tiktok\.com$/i.test(typed) ? `https://www.tiktok.com/@${name[1]}` : typed.replace(/^(?:https?:\/\/)?(?=([a-z]+\.)?tiktok\.com\/)/i, 'https://').replace(/\?.*$/, '');
    if (link && !/^https:\/\/([a-z]+\.)?tiktok\.com\/[^\s"<>]+$/.test(link)) { note.textContent = 'Ce lien n’est pas un compte TikTok.'; return; }
    const { error: saveError } = link ? await saveSetting('tiktok', link) : await supabase.from('site_settings').delete().eq('key', 'tiktok');
    if (saveError) { note.textContent = saveError.message; return; }
    await loadMedia();
    $('#tiktok-form [data-saved]').textContent = 'Enregistré ✓';
  });
}

// Vérifie que les navigateurs savent lire l'image de la vidéo avant l'envoi.
const canPlay = (file) => new Promise((resolve) => {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  const done = (ok) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(ok); };
  const timer = setTimeout(() => done(false), 15000);
  video.muted = true;
  video.preload = 'auto';
  video.onloadeddata = () => done(video.videoWidth > 0);
  video.onerror = () => done(false);
  video.src = url;
});

async function sendVideo(button) {
  const box = button.closest('[data-video-key]');
  const key = box.dataset.videoKey;
  const note = box.querySelector('[data-saved]');
  const file = box.querySelector('[data-video-file]').files[0];
  if (!file) { note.textContent = 'Choisissez d’abord une vidéo.'; return; }
  if (!['video/mp4', 'video/webm'].includes(file.type)) { note.textContent = 'Il faut une vidéo MP4 ou WebM.'; return; }
  if (file.size > MAX_MB * 1024 * 1024) { note.textContent = `Vidéo trop lourde (${Math.ceil(file.size / 1048576)} Mo). Maximum : ${MAX_MB} Mo.`; return; }
  button.disabled = true;
  note.textContent = 'Vérification…';
  if (!await canPlay(file)) { button.disabled = false; note.textContent = 'Cette vidéo ne se lit pas dans un navigateur. Convertissez-la en MP4 (H.264).'; return; }
  note.textContent = 'Envoi en cours, gardez cette page ouverte…';
  const old = settings[key];
  const name = `${key}-${Date.now()}.${file.type === 'video/webm' ? 'webm' : 'mp4'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(name, file, { contentType: file.type, cacheControl: '31536000' });
  const { error: saveError } = error ? { error } : await saveSetting(key, name);
  if (saveError) {
    if (!error) await supabase.storage.from(BUCKET).remove([name]);
    button.disabled = false;
    note.textContent = `Échec de l’envoi : ${saveError.message}`;
    return;
  }
  if (old) await supabase.storage.from(BUCKET).remove([old]);
  await loadMedia();
  document.querySelector(`[data-video-key="${key}"] [data-saved]`).textContent = 'En ligne ✓';
}

async function removeVideo(button) {
  if (!confirm('Supprimer cette vidéo de la base et réafficher celle de YouTube ?')) return;
  const key = button.closest('[data-video-key]').dataset.videoKey;
  const { error } = await supabase.from('site_settings').delete().eq('key', key);
  if (error) { alert(error.message); return; }
  await supabase.storage.from(BUCKET).remove([settings[key]]);
  await loadMedia();
}

// ---------- Actions (clics et changements) ----------

root.addEventListener('click', async (event) => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.dataset.tab) return openTab(target.dataset.tab);
  if (target.dataset.days) { days = Number(target.dataset.days); return loadStats(); }
  const action = target.dataset.action;
  if (action === 'logout') { await supabase.auth.signOut(); return loginView(); }
  if (action === 'export') return exportCsv();
  if (action === 'send-video') return sendVideo(target);
  if (action === 'remove-video') return removeVideo(target);
  if (action === 'delete-lead') {
    if (!confirm('Supprimer ce message définitivement ?')) return;
    const id = target.closest('[data-id]').dataset.id;
    const { error } = await supabase.from('leads').delete().eq('id', id);
    if (error) { alert(error.message); return; }
    leads = leads.filter((l) => l.id !== id);
    return renderLeads();
  }
  if (action === 'save-offer') {
    const card = target.closest('[data-id]');
    const { error } = await supabase.from('listings').update({
      price_text: card.querySelector('[data-price]').value.trim() || null,
      available: card.querySelector('[data-available]').checked,
      updated_at: new Date().toISOString(),
    }).eq('id', card.dataset.id);
    card.querySelector('[data-saved]').textContent = error ? error.message : 'Enregistré ✓';
    return;
  }
  if (action === 'delete-offer') {
    if (!confirm('Supprimer cette offre de la liste ?')) return;
    const { error } = await supabase.from('listings').delete().eq('id', target.closest('[data-id]').dataset.id);
    if (error) { alert(error.message); return; }
    return loadOffers();
  }
});

root.addEventListener('change', async (event) => {
  const select = event.target.closest('[data-status]');
  if (!select) return;
  const id = select.closest('[data-id]').dataset.id;
  const { error } = await supabase.from('leads').update({ status: select.value }).eq('id', id);
  if (error) { alert(error.message); return; }
  const lead = leads.find((l) => l.id === id);
  if (lead) lead.status = select.value;
  renderLeads();
});

start();
