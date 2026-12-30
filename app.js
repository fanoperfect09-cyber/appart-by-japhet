const whatsappNumber = '22872184139';

// Le même script sert aux pages françaises et anglaises (/en/).
const isEnglish = document.documentElement.lang === 'en';
const tr = (fr, en) => (isEnglish ? en : fr);

// ---------- Espace admin : enregistrement des demandes et statistiques ----------
// La configuration vient de supabase-config.js. Si elle n'est pas renseignée,
// le site fonctionne comme avant (WhatsApp seulement).
const supabaseConfig = import('./supabase-config.js')
  .then((module) => module.default)
  .then((config) => (config?.url && !config.url.includes('VOTRE') && config.anonKey && !config.anonKey.includes('VOTRE') ? config : null))
  .catch(() => null);

const supabaseSend = (path, options = {}) => supabaseConfig.then((config) => {
  if (!config) return null;
  return fetch(`${config.url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
}).catch(() => null);

const saveLead = (lead) => supabaseSend('leads', {
  method: 'POST',
  keepalive: true,
  headers: { Prefer: 'return=minimal' },
  body: JSON.stringify(lead),
});

const getSessionId = () => {
  try {
    let id = localStorage.getItem('abj-visitor');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
      localStorage.setItem('abj-visitor', id);
    }
    return id;
  } catch {
    return 'anonyme';
  }
};

const externalReferrer = () => {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    return host && host !== location.hostname ? host.slice(0, 200) : '';
  } catch {
    return '';
  }
};

const track = (type, label = null) => supabaseSend('events', {
  method: 'POST',
  keepalive: true,
  headers: { Prefer: 'return=minimal' },
  body: JSON.stringify({
    session_id: getSessionId(),
    type,
    label: label ? String(label).slice(0, 150) : null,
    referrer: type === 'page_view' ? externalReferrer() : null,
    device: matchMedia('(max-width: 768px)').matches ? 'mobile' : 'desktop',
  }),
});

track('page_view', location.pathname);

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href*="wa.me"]');
  if (link) track('whatsapp_click', link.textContent.replace(/\s+/g, ' ').trim());
});

// ---------- Prix, disponibilité et devises ----------
// Les prix sont saisis dans l'espace admin et affichés sur les cartes et les fiches.
const listingRows = new Map();
const keyOf = (title) => String(title || '').trim().toLowerCase();

// Lit « 95.000 FCFA/Nuitée ». Un texte avec plusieurs montants n'est pas calculé.
const readPrice = (text) => {
  const amounts = (String(text || '').match(/\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d{4,}/g) || []).map((part) => Number(part.replace(/\D/g, '')));
  if (amounts.length !== 1) return null;
  const other = /mois|semaine|month|week|m²|lot/i.test(text);
  return { amount: amounts[0], perNight: !other && !/vente|vendre/i.test(text) };
};
const formatNumber = (value) => Math.round(value).toLocaleString('de-DE');

const EUR_IN_FCFA = 655.957; // parité fixe
let currency = '';
try { currency = localStorage.getItem('abj-devise') || ''; } catch { /* stockage indisponible */ }
let usdPerEuro = null;
const loadDollarRate = async () => {
  if (usdPerEuro) return;
  try {
    const response = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD');
    usdPerEuro = (await response.json()).rates.USD;
  } catch {
    usdPerEuro = null; // sans taux du jour, seul le prix en FCFA est affiché
  }
};
const converted = (fcfa) => {
  if (currency === 'EUR') return `≈ ${formatNumber(fcfa / EUR_IN_FCFA)} €`;
  if (currency === 'USD' && usdPerEuro) return `≈ ${formatNumber((fcfa / EUR_IN_FCFA) * usdPerEuro)} $`;
  return '';
};
const translatePrice = (text) => (isEnglish
  ? text.replace(/\s*\/\s*/g, ' / ').replace(/nuit(?:ée|ee)?s?/gi, 'night').replace(/jours?/gi, 'day').replace(/semaines?/gi, 'week').replace(/mois/gi, 'month')
  : text);
const priceLabel = (row) => {
  if (!row?.price_text) return tr('Prix sur demande', 'Price on request');
  const price = readPrice(row.price_text);
  const other = price ? converted(price.amount) : '';
  return translatePrice(row.price_text) + (other ? ` (${other})` : '');
};

const renderPrices = () => {
  document.querySelectorAll('.listing').forEach((card) => {
    const row = listingRows.get(keyOf(card.dataset.title || card.querySelector('h3')?.textContent));
    const info = card.querySelector('.listing-info, .listing-info-dark');
    if (!row || !info) return;
    let line = info.querySelector('.listing-price');
    if (!line) {
      line = document.createElement('strong');
      line.className = 'listing-price';
      info.appendChild(line);
    }
    line.style.cssText = `display:block;margin-top:6px;font-size:.9rem;color:${row.available ? '#9be7b0' : '#ffb4a8'}`;
    line.textContent = `${priceLabel(row)} · ${row.available ? tr('Disponible', 'Available') : tr('Occupé', 'Occupied')}`;
  });
  document.querySelectorAll('[data-price-for]').forEach((box) => {
    const row = listingRows.get(keyOf(box.dataset.priceFor));
    if (!row) return;
    box.querySelector('[data-price]').textContent = priceLabel(row);
    const state = box.querySelector('[data-state]');
    state.textContent = row.available ? tr('Disponible', 'Available') : tr('Occupé en ce moment', 'Currently occupied');
    state.classList.toggle('busy', !row.available);
  });
};

const loadListings = async () => {
  try {
    const response = await supabaseSend('listings?select=title,price_text,available');
    if (!response?.ok) return;
    (await response.json()).forEach((row) => listingRows.set(keyOf(row.title), row));
    renderPrices();
    document.dispatchEvent(new Event('prices-ready'));
  } catch {
    // Le site reste utilisable sans ces informations.
  }
};
loadListings();

const currencySelects = document.querySelectorAll('[data-currency]');
const setCurrency = async (value) => {
  currency = value;
  try { localStorage.setItem('abj-devise', value); } catch { /* stockage indisponible */ }
  currencySelects.forEach((select) => { select.value = value; });
  if (value === 'USD') await loadDollarRate();
  renderPrices();
  document.dispatchEvent(new Event('prices-ready'));
};
currencySelects.forEach((select) => select.addEventListener('change', () => setCurrency(select.value)));
if (currency) setCurrency(currency);

// ---------- Site ----------

const openWhatsapp = (message) => {
  const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener');
};

const openDialog = (dialog) => {
  if (dialog?.showModal) dialog.showModal();
};

document.querySelector('[data-year]').textContent = new Date().getFullYear();

// Accès discret à l'espace admin : aucun lien visible sur le site.
// L'administrateur touche 5 fois le logo (en haut ou en bas) en moins de 3 secondes.
// Les visiteurs ne voient rien de spécial ; sans identifiants, la page admin reste fermée.
// Le logo reste totalement « inerte » pour les visiteurs : pas de clignotement au toucher,
// pas de changement au survol, pas de défilement vers le haut, pas de menu d'image.
const quietLogoStyle = document.createElement('style');
quietLogoStyle.textContent = `
  .brand, .brand-logo { -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
  .brand-logo { cursor: default; user-select: none; -webkit-user-drag: none; outline: none;
    transition: none !important; transform: none !important; filter: none !important; opacity: 1 !important; }
`;
document.head.appendChild(quietLogoStyle);

let adminTaps = [];
document.querySelectorAll('.brand-logo').forEach((logo) => {
  logo.setAttribute('draggable', 'false');
  logo.addEventListener('contextmenu', (event) => event.preventDefault());
  logo.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const now = Date.now();
    adminTaps = [...adminTaps.filter((time) => now - time < 3000), now];
    if (adminTaps.length >= 5) {
      adminTaps = [];
      location.href = '/admin.html';
    }
  });
});

const header = document.querySelector('[data-header]');
const solidHeader = header.hasAttribute('data-solid'); // pages sans grande photo d'accueil
window.addEventListener('scroll', () => header.classList.toggle('stuck', solidHeader || window.scrollY > 42), { passive: true });

const menuToggle = document.querySelector('[data-menu-toggle]');
const nav = document.querySelector('[data-nav]');
menuToggle.addEventListener('click', () => {
  const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!expanded));
  menuToggle.classList.toggle('open', !expanded);
  nav.classList.toggle('open', !expanded);
});
nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.classList.remove('open');
  nav.classList.remove('open');
}));

const chatDialog = document.querySelector('[data-chat-dialog]');
const bookingDialog = document.querySelector('[data-booking-dialog]');
document.querySelector('[data-open-chat]').addEventListener('click', () => openDialog(chatDialog));

document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
}));

// ---------- Demande de disponibilité : dates et estimation ----------
const bookingForm = document.querySelector('[data-booking-form]');
const arrival = bookingForm.elements.arrivee;
const departure = bookingForm.elements.depart;
const estimate = bookingForm.querySelector('[data-booking-estimate]');
const DAY = 86400000;
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const addDays = (iso, days) => { const [y, m, d] = iso.split('-').map(Number); return isoDate(new Date(y, m - 1, d + days)); };
const showDate = (iso) => iso.split('-').reverse().join('/');
let minNights = 1;
let byDay = false; // les voitures se louent en jours, les logements en nuits
const countUnits = (n) => (byDay
  ? tr(`${n} jour${n > 1 ? 's' : ''}`, `${n} day${n > 1 ? 's' : ''}`)
  : tr(`${n} nuit${n > 1 ? 's' : ''}`, `${n} night${n > 1 ? 's' : ''}`));

const nightsChosen = () => (arrival.value && departure.value ? Math.round((Date.parse(departure.value) - Date.parse(arrival.value)) / DAY) : 0);
const refreshBooking = () => {
  departure.min = addDays(arrival.value || isoDate(new Date()), minNights);
  const nights = nightsChosen();
  departure.setCustomValidity(arrival.value && departure.value && nights < minNights
    ? tr(`Choisissez un départ au moins ${countUnits(minNights)} après l’arrivée.`, `Please choose a departure at least ${countUnits(minNights)} after arrival.`)
    : '');
  arrival.required = Boolean(departure.value);
  departure.required = Boolean(arrival.value);
  bookingForm.querySelector('[data-booking-duration]').hidden = nights >= minNights;
  const row = listingRows.get(keyOf(bookingForm.elements.type.value));
  const price = readPrice(row?.price_text);
  const lines = [];
  if (minNights > 1) lines.push(byDay
    ? tr(`Location de ${countUnits(minNights)} minimum.`, `Minimum rental: ${countUnits(minNights)}.`)
    : tr(`Séjour de ${countUnits(minNights)} minimum.`, `Minimum stay: ${countUnits(minNights)}.`));
  if (nights >= minNights && nights > 0) {
    const count = countUnits(nights);
    if (price?.perNight) {
      const other = converted(price.amount * nights);
      lines.push(`${count} × ${formatNumber(price.amount)} FCFA = ${formatNumber(price.amount * nights)} FCFA${other ? ` (${other})` : ''}. ${tr('Estimation à confirmer par notre équipe.', 'Estimate, to be confirmed by our team.')}`);
    } else lines.push(`${count}. ${tr('Nous vous envoyons le prix.', 'We will send you the price.')}`);
  }
  estimate.textContent = lines.join(' ');
  estimate.hidden = !lines.length;
};
[arrival, departure].forEach((input) => input.addEventListener('change', refreshBooking));
document.addEventListener('prices-ready', refreshBooking);

document.querySelectorAll('[data-open-booking]').forEach((button) => button.addEventListener('click', () => {
  const type = button.dataset.type || 'Demande d’information';
  bookingForm.elements.type.value = type;
  const land = /terrain/i.test(type);
  const minDays = Number(button.closest('[data-min-jours]')?.dataset.minJours) || 0;
  byDay = minDays > 0;
  minNights = minDays || Number(button.closest('[data-min-nuits]')?.dataset.minNuits) || 1;
  const [stayShort, carShort] = ['stay', 'car'].map((kind) => bookingForm.querySelector(`[data-${kind}-short]`));
  stayShort.hidden = stayShort.disabled = byDay;
  carShort.hidden = carShort.disabled = !byDay;
  if (bookingForm.elements.duration.selectedOptions[0]?.disabled !== false) (byDay ? carShort : stayShort).selected = true;
  bookingForm.querySelector('[data-booking-dates]').hidden = land;
  if (land) { arrival.value = ''; departure.value = ''; }
  arrival.min = isoDate(new Date());
  refreshBooking();
  track('booking_open', type);
  openDialog(bookingDialog);
}));

document.querySelector('[data-chat-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  saveLead({ source: 'chat', name: data.get('name'), message: data.get('message') });
  openWhatsapp(tr(`Bonjour Appart by Japhet, je m'appelle ${data.get('name')}.\n\n${data.get('message')}`, `Hello Appart by Japhet, my name is ${data.get('name')}.\n\n${data.get('message')}`));
});

bookingForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  const nights = nightsChosen();
  const duration = nights > 0 ? `${showDate(arrival.value)} → ${showDate(departure.value)} (${countUnits(nights)})` : data.get('duration');
  saveLead({ source: 'reservation', name: data.get('name'), phone: data.get('phone'), service: data.get('type'), duration });
  openWhatsapp(tr(`Bonjour Appart by Japhet, je souhaite demander une disponibilité.\n\nService : ${data.get('type')}\nDurée : ${duration}\nNom : ${data.get('name')}\nTéléphone : ${data.get('phone')}`, `Hello Appart by Japhet, I would like to check availability.\n\nService: ${data.get('type')}\nStay: ${duration}\nName: ${data.get('name')}\nPhone: ${data.get('phone')}`));
});

document.querySelector('[data-contact-form]')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  saveLead({ source: 'contact', name: data.get('name'), phone: data.get('phone'), service: data.get('need'), message: data.get('message') });
  openWhatsapp(tr(`Bonjour Appart by Japhet, je souhaite obtenir des informations.\n\nNom : ${data.get('name')}\nTéléphone : ${data.get('phone')}\nBesoin : ${data.get('need')}\nMessage : ${data.get('message')}`, `Hello Appart by Japhet, I would like some information.\n\nName: ${data.get('name')}\nPhone: ${data.get('phone')}\nRequest: ${data.get('need')}\nMessage: ${data.get('message')}`));
});

// ---------- Offres : catégories et recherche ----------
const filters = document.querySelectorAll('[data-filter]');
const listings = document.querySelectorAll('[data-category]');
const searchForm = document.querySelector('[data-search]');
const searchResult = document.querySelector('[data-search-result]');
let category = 'all';

const applyFilters = () => {
  const { quartier, chambres, budget, piscine } = searchForm.elements;
  const searching = Boolean(quartier.value || chambres.value || budget.value || piscine.checked);
  let shown = 0;
  let withoutPrice = 0;
  listings.forEach((listing) => {
    const data = listing.dataset;
    let visible = category === 'all' || data.category === category;
    if (visible && searching) {
      visible = data.category === 'appartement'
        && (!quartier.value || data.quartier === quartier.value)
        && (!chambres.value || (data.chambres !== '' && (chambres.value === '4' ? Number(data.chambres) >= 4 : data.chambres === chambres.value)))
        && (!piscine.checked || 'piscine' in data);
      if (visible && budget.value) {
        const price = readPrice(listingRows.get(keyOf(data.title || listing.querySelector('h3').textContent))?.price_text);
        if (!price?.perNight) withoutPrice += 1;
        visible = Boolean(price?.perNight) && price.amount <= Number(budget.value);
      }
    }
    listing.classList.toggle('hidden-listing', !visible);
    if (visible) shown += 1;
  });
  filters.forEach((item) => item.classList.toggle('active', item.dataset.filter === category));
  if (!searching) { searchResult.textContent = ''; return; }
  const found = shown
    ? tr(`${shown} logement${shown > 1 ? 's' : ''} trouvé${shown > 1 ? 's' : ''}.`, `${shown} home${shown > 1 ? 's' : ''} found.`)
    : tr('Aucun logement ne correspond. Essayez un autre choix ou écrivez-nous.', 'No home matches. Try another choice or write to us.');
  const more = withoutPrice
    ? tr(` ${withoutPrice} autre${withoutPrice > 1 ? 's' : ''} sur demande de prix.`, ` ${withoutPrice} more with price on request.`)
    : '';
  searchResult.textContent = found + more;
};
if (searchForm) {
  filters.forEach((filter) => filter.addEventListener('click', () => {
    category = filter.dataset.filter;
    if (category === 'voiture' || category === 'terrain') {
      ['quartier', 'chambres', 'budget'].forEach((name) => { searchForm.elements[name].value = ''; });
      searchForm.elements.piscine.checked = false;
    }
    applyFilters();
  }));
  searchForm.addEventListener('submit', (event) => event.preventDefault());
  searchForm.addEventListener('change', () => {
    if (category !== 'all' && category !== 'appartement') category = 'appartement';
    applyFilters();
  });
  searchForm.addEventListener('reset', () => setTimeout(() => { setCurrency(''); applyFilters(); }));
  document.addEventListener('prices-ready', applyFilters);
}

// ---------- Carte des quartiers ----------
// Positions relevées sur OpenStreetMap (centre du quartier ou repère du même nom).
const PLACES = {
  Adidoadin: '6.2038,1.1872',
  Adidogomé: '6.1890,1.1590',
  Agbémadon: '6.1808,1.1637',
  Agbodrafo: '6.2084,1.4774',
  Agoè: '6.2243,1.2102',
  Apédokoè: '6.2041,1.1442',
  Atikoumé: '6.1693,1.2032',
  Avédji: '6.2043,1.1751',
  Djidjolé: '6.1806,1.1953',
  'Entreprise de l’Union': '6.2186,1.1691',
  Klikamé: '6.1700,1.2045',
  'Togo 2000': '6.1876,1.2568',
  'Tokoin Wuiti': '6.1666,1.2344',
  Totsi: '6.1945,1.1880',
  Zanguéra: '6.2300,1.1130',
};
const map = document.querySelector('[data-map]');
if (map) {
  const places = document.querySelectorAll('[data-place]');
  const showPlace = (place) => {
    map.src = `https://maps.google.com/maps?ll=${PLACES[place]}&z=15&hl=${tr('fr', 'en')}&output=embed`;
    map.dataset.current = place;
    places.forEach((item) => item.classList.toggle('active', item.dataset.place === place));
  };
  places.forEach((button) => button.addEventListener('click', () => showPlace(button.dataset.place)));
  showPlace(map.dataset.place || places[0].dataset.place);
  document.querySelector('[data-map-search]')?.addEventListener('click', () => {
    category = 'appartement';
    ['chambres', 'budget'].forEach((name) => { searchForm.elements[name].value = ''; });
    searchForm.elements.piscine.checked = false;
    searchForm.elements.quartier.value = map.dataset.current;
    applyFilters();
    document.querySelector('#collection').scrollIntoView();
  });
}

const videoDialog = document.querySelector('[data-video-dialog]');
const videoFrame = videoDialog?.querySelector('iframe');
document.querySelector('[data-open-video]')?.addEventListener('click', () => {
  const hosted = videoDialog.querySelector('video');
  if (!hosted && videoFrame) videoFrame.src = videoFrame.dataset.src;
  openDialog(videoDialog);
  hosted?.play().catch(() => {});
});
videoDialog?.addEventListener('close', () => {
  videoDialog.querySelector('video')?.pause();
  if (videoFrame) videoFrame.src = '';
});

// ---------- Réglages de l'espace admin : vidéos hébergées et TikTok ----------
// Tant qu'une vidéo n'est pas envoyée dans l'admin, la version YouTube reste affichée.
const showHostedVideo = (frame, url) => {
  const video = document.createElement('video');
  video.className = 'hosted';
  video.src = `${url}#t=0.1`;
  video.playsInline = true;
  video.preload = 'metadata';
  video.title = frame.title;
  video.setAttribute('aria-label', frame.title);
  const card = frame.closest('.video-card');
  // Fichier absent ou illisible : on remet la vidéo YouTube.
  video.addEventListener('error', () => { card?.classList.remove('playing'); video.replaceWith(frame); }, { once: true });
  if (card) {
    video.tabIndex = 0;
    const start = () => { if (!video.controls) video.play().catch(() => {}); };
    video.addEventListener('click', start);
    video.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); start(); } });
    video.addEventListener('play', () => { video.controls = true; card.classList.add('playing'); });
    video.addEventListener('ended', () => { video.controls = false; card.classList.remove('playing'); });
  } else {
    video.controls = true;
    video.preload = 'none';
  }
  frame.replaceWith(video);
};

const loadSettings = async () => {
  try {
    const [config, response] = await Promise.all([supabaseConfig, supabaseSend('site_settings?select=key,value')]);
    if (!response?.ok) return;
    const settings = Object.fromEntries((await response.json()).map((row) => [row.key, row.value]));
    document.querySelectorAll('[data-hosted-video]').forEach((frame) => {
      const file = settings[frame.dataset.hostedVideo];
      if (file) showHostedVideo(frame, `${config.url}/storage/v1/object/public/site-videos/${encodeURIComponent(file)}`);
    });
    if (/^https:\/\/([a-z]+\.)?tiktok\.com\//.test(settings.tiktok || '')) {
      document.querySelectorAll('[data-tiktok]').forEach((link) => {
        link.href = settings.tiktok;
        link.hidden = false;
        const name = link.querySelector('[data-tiktok-name]');
        if (name) name.textContent = settings.tiktok.match(/@[\w.]+/)?.[0] || 'TikTok';
      });
    }
  } catch {
    // Le site garde les vidéos YouTube.
  }
};
loadSettings();

// Vidéos des logements : le fichier n'est chargé qu'au clic.
const listingVideoDialog = document.querySelector('[data-listing-video]');
const listingVideo = listingVideoDialog.querySelector('video');
document.querySelectorAll('[data-video-src]').forEach((button) => button.addEventListener('click', () => {
  listingVideoDialog.querySelector('[data-listing-video-title]').textContent = button.dataset.videoTitle;
  listingVideo.src = button.dataset.videoSrc;
  openDialog(listingVideoDialog);
  listingVideo.play().catch(() => {});
}));
listingVideoDialog.addEventListener('close', () => {
  if (listingVideoDialog.open) return; // déjà rouvert sur une autre vidéo
  listingVideo.pause();
  listingVideo.removeAttribute('src');
  listingVideo.load();
});

const lightbox = document.querySelector('[data-lightbox]');
const lightboxImg = lightbox.querySelector('[data-lightbox-img]');
const lightboxVideo = lightbox.querySelector('[data-lightbox-video]');
const lightboxLink = lightbox.querySelector('[data-lightbox-link]');
const lightboxCount = lightbox.querySelector('[data-lightbox-count]');
let lightboxImages = []; // images de la page, ou { video, alt } pour une vidéo
let lightboxIndex = 0;

const stopLightboxVideo = () => {
  if (!lightboxVideo.hasAttribute('src')) return;
  lightboxVideo.pause();
  lightboxVideo.removeAttribute('src');
  lightboxVideo.load();
};
const showLightbox = (index) => {
  lightboxIndex = (index + lightboxImages.length) % lightboxImages.length;
  const item = lightboxImages[lightboxIndex];
  stopLightboxVideo();
  lightboxImg.hidden = Boolean(item.video);
  lightboxVideo.hidden = !item.video;
  if (item.video) {
    lightboxVideo.src = item.video;
    lightboxVideo.play().catch(() => {});
  } else {
    lightboxImg.src = item.currentSrc || item.src;
    lightboxImg.alt = item.alt;
  }
  lightboxCount.textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
};
const openLightbox = (items, index, link = '') => {
  lightboxImages = items;
  lightboxLink.hidden = !link;
  if (link) lightboxLink.href = link;
  showLightbox(index);
  openDialog(lightbox);
};
lightbox.addEventListener('close', () => { if (!lightbox.open) stopLightboxVideo(); });
lightbox.querySelector('[data-lightbox-prev]').addEventListener('click', () => showLightbox(lightboxIndex - 1));
lightbox.querySelector('[data-lightbox-next]').addEventListener('click', () => showLightbox(lightboxIndex + 1));
lightbox.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') showLightbox(lightboxIndex - 1);
  if (event.key === 'ArrowRight') showLightbox(lightboxIndex + 1);
});

document.querySelectorAll('[data-gallery]').forEach((gallery) => {
  const track = gallery.querySelector('[data-gallery-track]');
  const images = [...track.querySelectorAll('img')];
  const count = gallery.querySelector('[data-gallery-count]');
  const currentIndex = () => Math.round(track.scrollLeft / track.clientWidth);
  const goTo = (index) => track.scrollTo({ left: ((index + images.length) % images.length) * track.clientWidth, behavior: 'smooth' });

  track.addEventListener('scroll', () => { count.textContent = `${currentIndex() + 1} / ${images.length}`; }, { passive: true });
  gallery.querySelector('[data-gallery-prev]').addEventListener('click', () => goTo(currentIndex() - 1));
  gallery.querySelector('[data-gallery-next]').addEventListener('click', () => goTo(currentIndex() + 1));
  images.forEach((image, index) => image.addEventListener('click', () => openLightbox(images, index)));
});

// « Nos logements » : une couverture par logement, qui ouvre toutes ses photos et vidéos.
document.querySelectorAll('[data-cover-grid]').forEach((grid) => {
  const buttons = grid.closest('section').querySelectorAll('[data-photo-filter]');
  const figures = [...grid.querySelectorAll('[data-cover]')];
  buttons.forEach((button) => button.addEventListener('click', () => {
    buttons.forEach((item) => item.classList.toggle('active', item === button));
    const type = button.dataset.photoFilter;
    figures.forEach((figure) => { figure.hidden = type !== 'all' && figure.dataset.type !== type; });
  }));
  figures.forEach((figure) => {
    const card = document.querySelector(`.listing[data-slug="${figure.dataset.cover}"]`);
    const open = () => openLightbox([
      ...card.querySelectorAll('[data-gallery-track] img'),
      ...[...card.querySelectorAll('[data-video-src]')].map((button) => ({ video: button.dataset.videoSrc })),
    ], 0, card.querySelector('.see-more').getAttribute('href'));
    const image = figure.querySelector('img');
    image.addEventListener('click', open);
    image.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
  });
});

document.querySelectorAll('[data-photo-grid]').forEach((grid) => {
  const images = [...grid.querySelectorAll('figure img')];
  images.forEach((image, index) => image.addEventListener('click', () => openLightbox(images, index)));
});

// Fiche d'un logement : partager le lien.
document.querySelector('[data-share]')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const url = location.href.split('#')[0];
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    navigator.share({ title: document.title, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = tr('Lien copié ✓', 'Link copied ✓');
  } catch {
    prompt(tr('Copiez ce lien :', 'Copy this link:'), url);
  }
});
