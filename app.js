const whatsappNumber = '22872184139';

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

// Prix et disponibilité gérés depuis l'espace admin, affichés sur les cartes d'offres.
const loadListings = async () => {
  try {
    const response = await supabaseSend('listings?select=title,price_text,available');
    if (!response?.ok) return;
    const rows = await response.json();
    const byTitle = new Map(rows.map((row) => [row.title.trim().toLowerCase(), row]));
    document.querySelectorAll('.listing').forEach((card) => {
      const title = card.querySelector('h3')?.textContent.trim().toLowerCase();
      const row = byTitle.get(title);
      const info = card.querySelector('.listing-info, .listing-info-dark');
      if (!row || !info) return;
      const line = document.createElement('strong');
      line.style.cssText = `display:block;margin-top:6px;font-size:.9rem;color:${row.available ? '#9be7b0' : '#ffb4a8'}`;
      line.textContent = [row.price_text, row.available ? 'Disponible' : 'Occupé'].filter(Boolean).join(' · ');
      info.appendChild(line);
    });
  } catch {
    // Le site reste utilisable sans ces informations.
  }
};
loadListings();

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
      location.href = 'admin.html';
    }
  });
});

const header = document.querySelector('[data-header]');
window.addEventListener('scroll', () => header.classList.toggle('stuck', window.scrollY > 42), { passive: true });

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

document.querySelectorAll('[data-open-booking]').forEach((button) => button.addEventListener('click', () => {
  bookingDialog.querySelector('[name="type"]').value = button.dataset.type || 'Demande d’information';
  track('booking_open', button.dataset.type || 'Demande d’information');
  openDialog(bookingDialog);
}));

document.querySelector('[data-chat-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  saveLead({ source: 'chat', name: data.get('name'), message: data.get('message') });
  openWhatsapp(`Bonjour Appart by Japhet, je m'appelle ${data.get('name')}.\n\n${data.get('message')}`);
});

document.querySelector('[data-booking-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  saveLead({ source: 'reservation', name: data.get('name'), phone: data.get('phone'), service: data.get('type'), duration: data.get('duration') });
  openWhatsapp(`Bonjour Appart by Japhet, je souhaite demander une disponibilité.\n\nService : ${data.get('type')}\nDurée : ${data.get('duration')}\nNom : ${data.get('name')}\nTéléphone : ${data.get('phone')}`);
});

document.querySelector('[data-contact-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  if (data.get('website')) return;
  saveLead({ source: 'contact', name: data.get('name'), phone: data.get('phone'), service: data.get('need'), message: data.get('message') });
  openWhatsapp(`Bonjour Appart by Japhet, je souhaite obtenir des informations.\n\nNom : ${data.get('name')}\nTéléphone : ${data.get('phone')}\nBesoin : ${data.get('need')}\nMessage : ${data.get('message')}`);
});

const filters = document.querySelectorAll('[data-filter]');
const listings = document.querySelectorAll('[data-category]');
filters.forEach((filter) => filter.addEventListener('click', () => {
  filters.forEach((item) => item.classList.toggle('active', item === filter));
  const category = filter.dataset.filter;
  listings.forEach((listing) => listing.classList.toggle('hidden-listing', category !== 'all' && listing.dataset.category !== category));
}));

const videoDialog = document.querySelector('[data-video-dialog]');
const videoFrame = videoDialog?.querySelector('iframe');
document.querySelector('[data-open-video]')?.addEventListener('click', () => {
  if (videoFrame) videoFrame.src = videoFrame.dataset.src;
  openDialog(videoDialog);
});
videoDialog?.addEventListener('close', () => {
  if (videoFrame) videoFrame.src = '';
});

const lightbox = document.querySelector('[data-lightbox]');
const lightboxImg = lightbox.querySelector('[data-lightbox-img]');
const lightboxCount = lightbox.querySelector('[data-lightbox-count]');
let lightboxImages = [];
let lightboxIndex = 0;

const showLightbox = (index) => {
  lightboxIndex = (index + lightboxImages.length) % lightboxImages.length;
  const image = lightboxImages[lightboxIndex];
  lightboxImg.src = image.currentSrc || image.src;
  lightboxImg.alt = image.alt;
  lightboxCount.textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
};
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
  images.forEach((image, index) => image.addEventListener('click', () => {
    lightboxImages = images;
    showLightbox(index);
    openDialog(lightbox);
  }));
});

document.querySelectorAll('[data-photo-grid]').forEach((grid) => {
  const figures = [...grid.querySelectorAll('figure')];
  const buttons = grid.closest('section').querySelectorAll('[data-photo-filter]');
  buttons.forEach((button) => button.addEventListener('click', () => {
    buttons.forEach((item) => item.classList.toggle('active', item === button));
    const type = button.dataset.photoFilter;
    figures.forEach((figure) => { figure.hidden = type !== 'all' && !figure.dataset.type.split(' ').includes(type); });
  }));
  figures.forEach((figure) => figure.querySelector('img').addEventListener('click', () => {
    const image = figure.querySelector('img');
    lightboxImages = figures.filter((item) => !item.hidden).map((item) => item.querySelector('img'));
    showLightbox(lightboxImages.indexOf(image));
    openDialog(lightbox);
  }));
});
