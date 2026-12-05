import fs from 'node:fs';
import { newBlock, SITE_SETTINGS, compile } from '/Users/igonzalez/Projects/FF-Tank/src/lib/newsletter.js';
const A = 'https://frjzevqeyhesymilpjqo.supabase.co/storage/v1/object/public/email-assets/newsletters/naaco-2027/';
const LP = 'https://www.fatfishmedia.com/landing-pages/university-commencement-production?utm_source=newsletter&utm_medium=email&utm_campaign=naaco-2027';
const N = { band: 'night' };
const blocks = [
  newBlock('image', { bleed: true, src: A + 'hero-site-v3-light.jpg', darkSrc: A + 'hero-site-v3-dark.jpg', alt: 'Fat Fish. NAACO 2027 Annual Conference, Fat Fish is a Corporate Partner. See you in Atlanta. February 21 to 24, 2027 at the Renaissance Atlanta Waverly. Come find the Fat Fish team.', href: 'https://naaco.org/annual-conference-2027/', padTop: 0, padBottom: 0 }),
  newBlock('text', { size: 18, html: '<p>NAACO 2027 is almost here, and we would love to see you in Atlanta.</p>', padTop: 8, padBottom: 24 }),
  newBlock('image', { src: A + 'fatfish-wgu-nola-arena.jpg', alt: 'Arena commencement with LED walls produced by Fat Fish for Western Governors University in New Orleans', href: LP, padTop: 0, padBottom: 0 }),
  newBlock('eyebrow', { text: 'WGU commencement · New Orleans 2026', padTop: 12, padBottom: 4 }),
  newBlock('text', { html: '<p>Hi {{first_name|there}},</p><p>Fat Fish is heading to Atlanta as a NAACO Corporate Partner, and we are looking forward to a week with the people who make graduation day happen.</p><p>If we met in 2026, come say hello again. If we have not met yet, we would love to hear what you have in mind for your next ceremony.</p>', padTop: 20, padBottom: 4 }),
  newBlock('facts', { items: [
    { k: 'When', v: 'February 21 to 24, 2027' },
    { k: 'Where', v: 'Renaissance Atlanta Waverly, Atlanta, Georgia' },
  ], padTop: 8, padBottom: 4 }),
  newBlock('text', { size: 14, html: '<p>Not registered yet? <a href="https://naaco.org/annual-conference-2027/">Conference details at naaco.org</a></p>', padTop: 4, padBottom: 20 }),
  newBlock('eyebrow', { band: 'soft', text: 'What we bring', padTop: 32 }),
  newBlock('heading', { band: 'soft', level: 2, text: 'Graduation day, start to finish', padTop: 10, padBottom: 8 }),
  newBlock('cues', { band: 'soft', items: [
    { h: 'Stage and scenic', p: 'Stages, ramps and branding designed for your venue.' },
    { h: 'Audio, video and LED', p: 'Every name heard and every graduate on the big screen.' },
    { h: 'Crew and show calling', p: 'A producer and crew from load-in to the last name read.' },
    { h: 'Live stream', p: 'Lit for the camera, so families at home see it all.' },
  ], padTop: 8, padBottom: 8 }),
  newBlock('button', { band: 'soft', text: 'See the full scope  →', href: LP, align: 'left', radius: 999, size: 15, padTop: 8, padBottom: 36 }),
  newBlock('quote', { text: 'FATFISH has an incredible group of talented professionals who elevate any meeting or event. Everyone is honest, kind, and goes above and beyond to execute each and every detail to perfection. Highly recommend!', name: 'Sallie Poston', role: 'Client review', padTop: 32, padBottom: 32 }),
  newBlock('eyebrow', { ...N, text: 'February 21 to 24 · Renaissance Atlanta Waverly', padTop: 40 }),
  newBlock('heading', { ...N, level: 1, text: 'Let\'s meet in Atlanta', padTop: 12, padBottom: 12 }),
  newBlock('text', { ...N, html: '<p>Reply to this email and we will find a time that works for you.</p>', padTop: 0, padBottom: 12 }),
  newBlock('button', { ...N, text: 'Set a time to meet  →', href: 'mailto:hello@fatfishmedia.com?subject=Meet%20at%20NAACO%202027', align: 'left', radius: 999, size: 15, padTop: 8, padBottom: 20 }),
  newBlock('text', { ...N, size: 14, html: '<p><a href="mailto:hello@fatfishmedia.com">hello@fatfishmedia.com</a> · <a href="tel:+13854191336">(385) 419-1336</a></p>', padTop: 4, padBottom: 8 }),
  newBlock('divider', { ...N, padTop: 8, padBottom: 8 }),
  newBlock('social', { ...N, align: 'left', links: [{ kind: 'facebook', url: 'https://www.facebook.com/FatFishMedia' }, { kind: 'instagram', url: 'https://www.instagram.com/fatfishmedia' }, { kind: 'linkedin', url: 'https://www.linkedin.com/company/fat-fish-media' }], padTop: 4, padBottom: 4 }),
  newBlock('footer', { ...N, align: 'left', company: 'Fat Fish Media', address: '781 N 6715 W Suite 804, Salt Lake City, UT 84116', note: 'You are receiving this because we connected through NAACO.', padTop: 4, padBottom: 36 }),
];
// social links in the theme sit at padding 0 8px; nudge first one flush left is fine.
const design = { v: 1, settings: { ...SITE_SETTINGS }, blocks };
fs.writeFileSync(process.argv[2] + '/naaco-design.json', JSON.stringify(design));
const html = compile(design, { preheader: 'We would love to see you in Atlanta, February 21 to 24.', title: 'See you in Atlanta for NAACO 2027' });
fs.writeFileSync(process.argv[2] + '/naaco-new.html', html);
const prev = html.replace(/\{\{first_name\|there\}\}/g, 'Jordan').replace(/\{\{unsubscribe_url\}\}/g, '#');
fs.writeFileSync(process.argv[2] + '/naaco-preview.html', prev);
console.log(html.length);
