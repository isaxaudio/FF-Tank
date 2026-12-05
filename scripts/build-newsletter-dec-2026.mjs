// December 2026 newsletter for the "Monday newsletter recipients" list, in the Fat Fish site look.
// Run: node scripts/build-newsletter-dec-2026.mjs <output folder>
import fs from 'node:fs';
import { newBlock, SITE_SETTINGS, compile } from '../src/lib/newsletter.js';

const A = 'https://frjzevqeyhesymilpjqo.supabase.co/storage/v1/object/public/email-assets/newsletters/dec-2026/';
const U = path => `https://www.fatfishmedia.com${path}?utm_source=newsletter&utm_medium=email&utm_campaign=newsletter-dec-2026`;
const S = { band: 'soft' };
const N = { band: 'night' };

const project = (img, alt, eyebrow, title, text, href, last = false) => [
  newBlock('image', { ...S, src: A + img, alt, href, padTop: 20, padBottom: 0 }),
  newBlock('eyebrow', { ...S, text: eyebrow, padTop: 12, padBottom: 0 }),
  newBlock('heading', { ...S, level: 3, text: title, padTop: 10, padBottom: 4 }),
  newBlock('text', { ...S, html: `<p>${text} <a href="${href}">Read the story →</a></p>`, padTop: 0, padBottom: last ? 36 : 12 }),
];

const blocks = [
  newBlock('image', { bleed: true, src: A + 'hero-v6-light.jpg', darkSrc: A + 'hero-v6-dark.jpg', alt: 'Fat Fish newsletter. Recent work: salt flats to show floors.', href: U('/'), padTop: 0, padBottom: 0 }),
  newBlock('text', { size: 18, html: '<p>Hi {{first_name|there}},</p><p>Here are a few shows we have produced recently, from the salt flats to the arena floor.</p>', padTop: 12, padBottom: 8 }),

  newBlock('eyebrow', { ...S, text: 'Recent projects', padTop: 32 }),
  newBlock('heading', { ...S, level: 2, text: 'Three recent shows', padTop: 10, padBottom: 0 }),
  ...project('loanpro.jpg', 'Tents and lounge seating on the Bonneville Salt Flats at the LoanPro Salt Flats Summit', 'Corporate event · Bonneville Salt Flats', 'LoanPro Salt Flats Summit',
    'A general session, an awards show and a Lifehouse concert, half a mile past the end of the road and all on generator power.', U('/projects/loanpro-salt-flats-summit-2026')),
  ...project('wgu.jpg', 'WGU commencement at Climate Pledge Arena with LED screens and concert lighting', 'Commencement · Seattle', 'WGU Seattle',
    'Three ceremonies at Climate Pledge Arena and an alumni celebration at The Museum of Flight, one stop on the WGU tour we produce year round.', U('/projects/wgu-seattle-commencement-2026')),
  ...project('exo.jpg', 'Exolaunch trade show booth with an LED wall and lit counter', 'Trade show booth · Salt Palace', 'Exolaunch at Small Satellite Conference',
    'A 20 by 20 booth wrapped in LED, designed, built and on the show floor seven weeks after their first call.', U('/projects/exolaunch-small-satellite-conference-2026'), true),

  newBlock('eyebrow', { ...N, text: "Let's talk", padTop: 40 }),
  newBlock('heading', { ...N, level: 1, text: 'What are you building next?', padTop: 12, padBottom: 12 }),
  newBlock('text', { ...N, html: '<p>Tell us about your next conference, gala, commencement or booth. Just reply to this email, or reach a producer below.</p>', padTop: 0, padBottom: 12 }),
  newBlock('button', { ...N, text: 'Talk to a producer  →', href: U('/contact'), align: 'left', radius: 999, size: 15, padTop: 8, padBottom: 20 }),
  newBlock('text', { ...N, size: 14, html: '<p><a href="mailto:hello@fatfishmedia.com">hello@fatfishmedia.com</a> · <a href="tel:+13854191336">(385) 419-1336</a></p>', padTop: 4, padBottom: 8 }),
  newBlock('divider', { ...N, padTop: 8, padBottom: 8 }),
  newBlock('social', { ...N, align: 'left', links: [{ kind: 'facebook', url: 'https://www.facebook.com/FatFishMedia' }, { kind: 'instagram', url: 'https://www.instagram.com/fatfishmedia' }, { kind: 'linkedin', url: 'https://www.linkedin.com/company/fat-fish-media' }], padTop: 4, padBottom: 4 }),
  newBlock('footer', { ...N, align: 'left', company: 'Fat Fish Media', address: '781 N 6715 W Suite 804, Salt Lake City, UT 84116', note: 'You are receiving this because you are on the Fat Fish newsletter list.', padTop: 4, padBottom: 36 }),
];

const out = process.argv[2];
const design = { v: 1, settings: { ...SITE_SETTINGS }, blocks };
const preheader = 'Salt flats, an arena and a show floor: three recent Fat Fish shows.';
const html = compile(design, { preheader, title: 'Three recent shows from Fat Fish' });
fs.writeFileSync(out + '/nl-design.json', JSON.stringify(design));
fs.writeFileSync(out + '/nl-new.html', html);
fs.writeFileSync(out + '/nl-preview.html', html.replace(/\{\{first_name\|there\}\}/g, 'Jordan').replace(/\{\{unsubscribe_url\}\}/g, '#'));
console.log(html.length);
