const whatsappNumber = '22872184139';

const openWhatsapp = (message) => {
  const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener');
};

const openDialog = (dialog) => {
  if (dialog?.showModal) dialog.showModal();
};

document.querySelector('[data-year]').textContent = new Date().getFullYear();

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
  openDialog(bookingDialog);
}));

document.querySelector('[data-chat-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  openWhatsapp(`Bonjour Appart by Japhet, je m'appelle ${data.get('name')}.\n\n${data.get('message')}`);
});

document.querySelector('[data-booking-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  openWhatsapp(`Bonjour Appart by Japhet, je souhaite demander une disponibilité.\n\nService : ${data.get('type')}\nDurée : ${data.get('duration')}\nNom : ${data.get('name')}\nTéléphone : ${data.get('phone')}`);
});

document.querySelector('[data-contact-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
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
