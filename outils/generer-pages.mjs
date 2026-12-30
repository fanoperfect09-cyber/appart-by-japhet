// Fabrique les fiches des logements, la version anglaise et le plan du site
// à partir de index.html. À relancer après chaque modification de index.html :
//   node outils/generer-pages.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://appart-by-japhet.vercel.app';
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const words = JSON.parse(fs.readFileSync(path.join(root, 'outils', 'traductions-en.json'), 'utf8'));

const save = (file, text) => {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text.replace(/\n/g, '\r\n'));
};
const pick = (text, pattern) => (text.match(pattern) || [])[1] || '';
const between = (text, start, end) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`Repère introuvable dans index.html : ${start}`);
  return text.slice(from, to + end.length);
};

// ---------- Lecture des logements ----------
const homes = [...home.matchAll(/<article class="listing listing-large[^]*?<\/article>/g)].map(([card]) => {
  const attr = (name) => pick(card, new RegExp(` data-${name}="([^"]*)"`));
  return {
    title: pick(card, /<h3>(.*?)<\/h3>/),
    slug: attr('slug'),
    type: attr('type-logement'),
    place: attr('quartier'),
    landmark: attr('repere'),
    rooms: attr('chambres'),
    minNights: attr('min-nuits'),
    tag: pick(card, /<div class="listing-tag">(.*?)<\/div>/),
    facts: pick(card, /<\/h3><span>(.*?)<\/span>/),
    photos: [...card.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)].map(([, src, alt]) => ({ src, alt })),
    videos: [...card.matchAll(/data-video-src="([^"]+)"/g)].map(([, src]) => src),
  };
});

// ---------- Fiche d'un logement ----------
const toHome = (html) => html.replace(/href="#(?!contenu)/g, 'href="/#');
const header = toHome(between(home, '<header class="site-header"', '</header>')).replace('class="site-header" data-header', 'class="site-header stuck" data-header data-solid');
const footer = toHome(between(home, '<footer class="site-footer">', '</footer>'));
const chatButton = between(home, '<button class="chat-button"', '</button>');
const dialogs = home.slice(home.indexOf('<dialog class="dialog video-dialog listing-video-dialog"'), home.indexOf('<script src="/app.js">'));
const inlineStyle = between(home, '<style>', '</style>');
const row = (label, value) => (value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : '');

const page = (item) => {
  const { title, slug, place, landmark, facts, photos, videos } = item;
  const url = `${site}/logement/${slug}`;
  const where = place ? `${place}, ${place === 'Agbodrafo' ? 'Togo' : 'Lomé'}` : 'Togo';
  const others = [...homes.filter((o) => o !== item && o.type === item.type), ...homes.filter((o) => o.type !== item.type)].slice(0, 4);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Accommodation',
    name: title,
    url,
    image: photos.slice(0, 5).map((photo) => site + photo.src),
    ...(Number(item.rooms) ? { numberOfBedrooms: Number(item.rooms) } : {}),
    address: { '@type': 'PostalAddress', ...(place ? { addressLocality: where } : {}), addressCountry: 'TG' },
  };
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="${title} · ${where} · ${facts}" />
    <meta name="theme-color" content="#12312a" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title} | Appart by Japhet" />
    <meta property="og:description" content="${where} · ${facts}" />
    <meta property="og:locale" content="fr_FR" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${site}${photos[0].src}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="fr" href="${url}" />
    <link rel="alternate" hreflang="en" href="${site}/en/logement/${slug}" />
    <link rel="alternate" hreflang="x-default" href="${url}" />
    <link rel="icon" href="/icon-192.png" />
    <link rel="apple-touch-icon" href="/icon-192.png" />
    <title>${title} | Appart by Japhet</title>
    <link rel="stylesheet" href="/styles.css" />
    <script type="application/ld+json">${JSON.stringify(data)}</script>
    ${inlineStyle}
  </head>
  <body>
    <a class="skip-link" href="#contenu">Aller au contenu</a>
    ${header.replace('href="/en/"', `href="/en/logement/${slug}"`)}

    <main id="contenu" class="container fiche">
      <a class="fiche-back" href="/#collection">← Toutes les offres</a>
      <p class="eyebrow"><span></span> ${item.tag}</p>
      <h1>${title}</h1>
      <p class="fiche-facts">${facts}</p>

      <div class="fiche-layout">
        <div class="listing listing-large" data-gallery>
          <div class="gallery-track" data-gallery-track>
${photos.map((photo, i) => `            <img src="${photo.src}" alt="${photo.alt}" loading="${i ? 'lazy' : 'eager'}" />`).join('\n')}
          </div>
          <div class="listing-shade"></div>
          <span class="gallery-count" data-gallery-count>1 / ${photos.length}</span>
          <button class="gallery-nav gallery-prev" type="button" data-gallery-prev aria-label="Photo précédente">‹</button>
          <button class="gallery-nav gallery-next" type="button" data-gallery-next aria-label="Photo suivante">›</button>
        </div>
        <aside class="fiche-side" data-price-for="${title}"${item.minNights ? ` data-min-nuits="${item.minNights}"` : ''}>
          <p class="fiche-price" data-price>Prix sur demande</p>
          <strong class="fiche-state" data-state></strong>
          <dl>
            ${row('Quartier', place || 'Sur demande')}
            ${row('Repère', landmark)}
            ${row('Chambres', item.rooms === '0' ? 'Studio' : item.rooms)}
            ${row('Séjour minimum', item.minNights ? `${item.minNights} nuits` : '24 heures')}
          </dl>
          <label class="search-currency">Voir les prix en<select data-currency><option value="">FCFA</option><option value="EUR">FCFA + euros</option><option value="USD">FCFA + dollars</option></select></label>
          <button class="button button-dark" type="button" data-open-booking data-type="${title}">Demander une disponibilité <span aria-hidden="true">↗</span></button>
          <button class="fiche-share" type="button" data-share>Partager ce logement</button>
        </aside>
      </div>
${videos.length ? `
      <section class="fiche-block">
        <h2>La visite en vidéo</h2>
        <div class="fiche-videos">
${videos.map((src) => `          <video src="${src}#t=0.5" controls playsinline preload="metadata" aria-label="Vidéo du logement"></video>`).join('\n')}
        </div>
      </section>
` : ''}${photos.length > 2 ? `
      <section class="fiche-block">
        <h2>Toutes les photos</h2>
        <div class="photo-grid" data-photo-grid>
${photos.map((photo) => `          <figure class="photo"><img src="${photo.src}" alt="${photo.alt}" loading="lazy" /></figure>`).join('\n')}
        </div>
      </section>
` : ''}${place ? `
      <section class="fiche-block">
        <h2>Le quartier</h2>
        <div class="map-frame"><iframe data-map data-place="${place}" title="Carte du quartier" loading="lazy" referrerpolicy="no-referrer"></iframe></div>
        <p class="form-privacy">La carte montre le quartier. L’adresse exacte vous est donnée par notre équipe.</p>
      </section>
` : ''}
      <section class="fiche-block">
        <h2>À voir aussi</h2>
        <div class="photo-grid">
${others.map((o) => `          <figure class="photo"><a href="/logement/${o.slug}"><img src="${o.photos[0].src}" alt="${o.photos[0].alt}" loading="lazy" /></a><figcaption>${o.title}<small>${o.facts}</small></figcaption></figure>`).join('\n')}
        </div>
      </section>
    </main>

    ${footer}

    ${chatButton}

    ${dialogs}<script src="/app.js"></script>
  </body>
</html>
`;
};

// ---------- Version anglaise ----------
const missing = new Set();
const names = new Set([...homes.map((item) => item.place.toUpperCase()), 'ADIDOGOMÉ', 'AWATAMÉ', 'LOMÉ', ...homes.flatMap((item) => [item.title, item.place, `${item.place}, Lomé`, `${item.place}, Togo`]), 'Appart', 'by Japhet', 'Appart by Japhet', 'Appart by Japhet.', 'Lomé', 'Togo', 'Studio', 'FCFA', 'WHATSAPP', 'Français', 'English']);
const rules = [
  [/^(\d+) chambres?$/, (n) => `${n} bedroom${n > 1 ? 's' : ''}`],
  [/^(\d+) chambres et plus$/, (n) => `${n} bedrooms or more`],
  [/^(\d+) photos$/, (n) => `${n} photos`],
  [/^(\d+) vidéos?$/, (n) => `${n} video${n > 1 ? 's' : ''}`],
  [/^(\d+) logements?$/, (n) => `${n} home${n > 1 ? 's' : ''}`],
  [/^(\d+) nuits$/, (n) => `${n} nights`],
  [/^(\d+) nuits minimum$/, (n) => `${n}-night minimum`],
  [/^(\d+) jours minimum$/, (n) => `${n}-day minimum`],
  [/^Jusqu’à ([\d.]+) FCFA$/, (n) => `Up to ${n} FCFA`],
  [/^▶ Vidéo ?(\d*)$/, (n) => `▶ Video${n ? ` ${n}` : ''}`],
];
const translate = (raw) => {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(text) || names.has(text) || /^[\w.]+@/.test(text)) return raw;
  const wrap = (value) => raw.match(/^\s*/)[0] + value + raw.match(/\s*$/)[0];
  if (words[text] !== undefined) return wrap(words[text]);
  for (const [pattern, build] of rules) {
    const found = text.match(pattern);
    if (found) return wrap(build(found[1]));
  }
  for (const separator of [' · ', ' | ']) {
    if (text.includes(separator)) return wrap(text.split(separator).map(translate).join(separator));
  }
  missing.add(text);
  return raw;
};
const english = (html) => html
  .split(/(<script[^]*?<\/script>|<style>[^]*?<\/style>|<!--[^]*?-->|<[^>]+>)/)
  .map((part) => {
    if (/^<script type="application\/ld/.test(part)) {
      return part.replace(/"description": "([^"]*)"/, (all, text) => `"description": "${translate(text)}"`)
        .replace(/("url":\s?"https:\/\/[^/"]+)\//, '$1/en/');
    }
    if (/^<(script|style|!)/.test(part)) return part;
    if (part.startsWith('<')) {
      let tag = part.replace(/ (alt|aria-label|placeholder|title)="([^"]*)"/g, (all, name, text) => ` ${name}="${translate(text)}"`);
      if (/^<meta (name="description"|property="og:(title|description)")/.test(tag)) tag = tag.replace(/content="([^"]*)"/, (all, text) => `content="${translate(text)}"`);
      return tag;
    }
    return translate(part);
  })
  .join('')
  .replace('<html lang="fr">', '<html lang="en">')
  .replace('content="fr_FR"', 'content="en_GB"')
  .replace(/(<link rel="canonical" href="https:\/\/[^/"]+)\//, '$1/en/')
  .replace(/(property="og:url" content="https:\/\/[^/"]+)\//, '$1/en/')
  .replace(/<a href="\/en\/([^"]*)" hreflang="en" lang="en" data-lang-link>English</, '<a href="/$1" hreflang="fr" lang="fr" data-lang-link>Français<')
  .replace(/href="\/logement\//g, 'href="/en/logement/')
  .replace(/href="\/#/g, 'href="/en/#')
  .replace(/text=Bonjour[^"]*/g, 'text=Hello%20Appart%20by%20Japhet%2C%20I%20would%20like%20some%20information.')
  .replace(/(<a href="\/en\/)(logement\/[^"]*" hreflang="fr")/, '<a href="/$2');
// Titres traduits : le titre français reste la clé qui relie la carte à son prix.
const keepKey = (html) => html.replace(/(<article class="listing(?! listing-large)[^>]*)>([^]*?<h3>)(.*?)<\/h3>/g, (all, start, middle, title) => `${start} data-title="${title}">${middle}${title}</h3>`);

save('en/index.html', english(keepKey(home)));
homes.forEach((item) => {
  const html = page(item);
  save(`logement/${item.slug}.html`, html);
  save(`en/logement/${item.slug}.html`, english(html));
});

// ---------- Référencement ----------
const urls = ['/', '/en/', '/formation', ...homes.flatMap((item) => [`/logement/${item.slug}`, `/en/logement/${item.slug}`])];
save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${site}${url}</loc></url>`).join('\n')}\n</urlset>\n`);
save('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${site}/sitemap.xml\n`);

console.log(`${homes.length} fiches en français et en anglais, ${urls.length} adresses dans le plan du site.`);
if (missing.size) console.log(`${missing.size} textes sans traduction :\n${[...missing].join('\n')}`);
