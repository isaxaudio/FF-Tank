// NAACO 2027 series: eleven emails from announcement (Dec 8 2026) to thank-you (Feb 25 2027), "Spotlight" look.
// Run: node scripts/build-naaco-2027-series.mjs <output folder>   -> <id>.html, <id>.preview.html, series.json
import fs from 'node:fs';
import { newBlock, SITE_SETTINGS, compile } from '../src/lib/newsletter.js';

const A = 'https://frjzevqeyhesymilpjqo.supabase.co/storage/v1/object/public/email-assets/newsletters/naaco-2027/series/';
const U = (path, n) => `https://www.fatfishmedia.com${path}?utm_source=naaco&utm_medium=email&utm_campaign=naaco-2027&utm_content=${n}`;
const MAIL = (subject) => `mailto:hello@fatfishmedia.com?subject=${encodeURIComponent(subject)}`;

// Dark stage look. The "night" band is used inverted here: a paper card for the ask.
export const SPOT = { ...SITE_SETTINGS, bg: '#05090D', contentBg: '#0E151C', color: '#F4F2EC', muted: '#A3ABB4', line: '#26313B', accent: '#05C3DE', linkColor: '#05C3DE',
  buttonBg: '#05C3DE', buttonColor: '#0A1016', softBg: '#151F28', chipBg: '#1F2A35', nightBg: '#F4F2EC', nightColor: '#101820', nightMuted: '#59606A', nightLine: '#D3CFC3',
  nightAccent: '#DA291C', nightChipBg: '#E4E1D8', darkMode: false, h1Size: 36, padding: 36 };
const P = { band: 'night' }; // paper card
const S = { band: 'soft' };

const hero = (id, alt, n) => newBlock('image', { bleed: true, src: A + id + '.jpg', alt, href: U('/commencements', n), padTop: 0, padBottom: 0 });
const hi = (html, n, pb = 8) => newBlock('text', { size: 17, html: `<p>Hi {{first_name|there}},</p>${html}`, padTop: 30, padBottom: pb });
const p = (html, o = {}) => newBlock('text', { html, padTop: 0, padBottom: 12, ...o });
const eb = (text, o = {}) => newBlock('eyebrow', { text, padTop: 28, padBottom: 0, ...o });
const h2 = (text, o = {}) => newBlock('heading', { level: 2, text, padTop: 12, padBottom: 6, ...o });
const cues = (items, o = {}) => newBlock('cues', { items: items.map(([h, p]) => ({ h, p })), padTop: 6, padBottom: 12, ...o });
const facts = (items, o = {}) => newBlock('facts', { items: items.map(([k, v]) => ({ k, v })), padTop: 8, padBottom: 12, ...o });
const photo = (file, alt, n, o = {}) => newBlock('image', { src: A + file, alt, href: U('/commencements', n), padTop: 16, padBottom: 4, ...o });
const stats = (pairs, o = {}) => newBlock('html', { ...o, html: `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:8px 0 14px"><tr>${pairs.map(([k, v]) =>
  `<td valign="top" width="${Math.floor(100 / pairs.length)}%" style="padding:14px 0 12px;border-top:1px solid #26313B;"><p style="margin:0;font-family:Geist,Helvetica,Arial,sans-serif;font-size:34px;line-height:1;letter-spacing:-1px;color:#F4F2EC;">${k}</p><p style="margin:6px 0 0;font-family:'Geist Mono',Menlo,monospace;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#A3ABB4;">${v}</p></td>`).join('')}</tr></table>` });
const ask = (eyebrow, title, text, btn, href, n) => [
  newBlock('eyebrow', { ...P, text: eyebrow, padTop: 34, padBottom: 0 }),
  newBlock('heading', { ...P, level: 2, text: title, padTop: 12, padBottom: 6 }),
  newBlock('text', { ...P, html: `<p>${text}</p>`, padTop: 0, padBottom: 10 }),
  newBlock('button', { ...P, text: btn, href, align: 'left', radius: 999, size: 15, padTop: 6, padBottom: 34 }),
];
const close = (n, note = 'You are receiving this because you attended a NAACO conference.') => [
  newBlock('text', { size: 15, html: '<p>Isaac Gonzalez and the Fat Fish team<br><a href="mailto:hello@fatfishmedia.com">hello@fatfishmedia.com</a> · <a href="tel:+13854191336">(385) 419-1336</a></p>', padTop: 28, padBottom: 8 }),
  newBlock('divider', { color: '#26313B', padTop: 12, padBottom: 8 }),
  newBlock('social', { align: 'left', links: [{ kind: 'website', url: U('/academic-events', n) }, { kind: 'instagram', url: 'https://www.instagram.com/fatfishmedia' }, { kind: 'linkedin', url: 'https://www.linkedin.com/company/fat-fish-media' }], padTop: 4, padBottom: 4 }),
  newBlock('footer', { align: 'left', company: 'Fat Fish Media', address: '781 N 6715 W Suite 804, Salt Lake City, UT 84116', note, padTop: 4, padBottom: 34 }),
];
const BOOTH = (subj) => MAIL(subj || 'Meet at NAACO 2027, Booth 18');

export const EMAILS = [
  { id: 'n01', send: '2026-12-08 09:00 ET', name: '01 Announcement: Booth 18', subject: "We'll be at Booth 18 in Atlanta",
    preheader: 'NAACO 2027, February 21 to 24. Come see how every graduate gets their moment.',
    hero: { photo: 'arena', head: 'See you<br>in Atlanta.', n: '11', u: 'WEEKS|OUT', kick: 'Fat Fish at NAACO 2027' },
    blocks: n => [
      hi('<p>NAACO 2027 is coming to Atlanta, February 21 to 24, and Fat Fish will be at <b>Booth 18</b> in the Corporate Showcase. We produce commencements in arenas, stadiums and convention centers across the country, for Western Governors University, University of Phoenix, Juan Diego Catholic High School and more, and we would love to meet you there.</p>', n),
      p('<p>Between now and February we will send a short note every week or so with ideas you can use this season, whether or not you stop by.</p>'),
      stats([['35+', 'Commencements'], ['65+', 'Venues'], ['2', 'Broadcast trucks']]),
      eb('At Booth 18'), h2('Three reasons to stop by'),
      cues([['See the graduate moment, live', 'Name, face and camera in sync on the big screen, the way your families see it.'],
        ['Bring your hardest venue question', 'Rain plans, arena moves, three ceremonies in one day. We have produced them all.'],
        ['Talk through your next RFP', 'If a bid is coming in 2027, we can help you scope the AV and livestream so every vendor quotes the same thing.']]),
      facts([['When', 'February 21 to 24, 2027'], ['Where', 'Renaissance Atlanta Waverly Hotel & Convention Center'], ['Booth', '18, Corporate Showcase'], ['Hotel', 'The NAACO room block closes January 29']]),
      ...ask('Want a set time?', 'Save 15 minutes at Booth 18', 'Reply to this email with a day that works and we will hold a time for you.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n02', send: '2026-12-15 09:00 ET', name: '02 Every name, in lights', subject: 'Every name, in lights',
    preheader: 'How we put each graduate on the big screen, from the first name to the last.',
    hero: { photo: 'nameOnScreen', head: 'Every name,<br>in lights.', n: '10', u: 'WEEKS|OUT', kick: 'How the graduate moment works' },
    blocks: n => [
      hi('<p>The moment families wait years for lasts a few seconds on stage. Here is how we make sure it lands for every graduate, from the first name to the last.</p>', n),
      eb('The graduate moment'), h2('Four steps, every name'),
      cues([['Scan at check in', 'Each graduate scans a QR code in line, in the graduation software your school already uses.'],
        ['One stage order', 'Several lanes merge into a single order. Late arrivals and swaps are handled without breaking it.'],
        ['The reader sees the name coming', 'Phonetic spellings come up for the graduate on deck, so every name is said the way the family says it.'],
        ['Name and face on the big screen', 'A camera follows each crossing while the screens show the name over the live shot. The livestream gets the same picture.']]),
      photo('stage-crossing.jpg', 'A Juan Diego Catholic High School graduate crosses the stage with a diploma', n),
      p('<p>Behind all of it, a show caller on headset cues the screens, the band and the stage from the processional to the recessional. <a href="' + U('/commencements', n) + '">See our commencement work →</a></p>', { padTop: 14 }),
      ...ask('At Booth 18', 'Watch it run', 'We will have the graduate moment running at the booth in Atlanta. Bring a colleague who has to see it to believe it.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n03', send: '2027-01-05 09:00 ET', name: '03 Twelve questions before the RFP', subject: '12 questions to ask your AV vendor',
    preheader: 'Before your commencement RFP goes out: a short list that makes every bid comparable.',
    hero: { photo: 'control', head: 'Before you<br>write the RFP.', n: '7', u: 'WEEKS|OUT', kick: '12 questions for your AV vendor' },
    blocks: n => [
      hi('<p>Winter is RFP season for a lot of commencement offices. These are the questions we would want answered if we were in your seat. Use them for your next bid, with us or with anyone else.</p>', n),
      eb('Ask every vendor'), h2('Twelve questions'),
      cues([['Who calls the show?', 'Name the person on headset during the ceremony, and whether they walk the venue first.'],
        ['What if the internet drops?', 'How is the livestream delivered, and what is the backup path?'],
        ['How does name display connect to our software?', 'And who tests it with our data before the day?'],
        ['How are names checked?', 'Spellings, pronunciations, late changes: who owns each step?'],
        ['What is on the screens all day?', 'Processional, speakers, crossing, recessional, wayfinding before doors.'],
        ['How do captions reach the screens and the stream?', 'Live captioning, languages, and who provides it.'],
        ['What is the rain plan, in AV terms?', 'What moves, who decides, and how much notice the crew needs.'],
        ['How many ceremonies a day?', 'Turnaround time between ceremonies with the same crew and gear.'],
        ['What does the venue provide?', 'House screens, power, rigging and labor, written down before the quote.'],
        ['When are load in and rehearsal?', 'And does rehearsal include the name display running live?'],
        ['When do we get the recording?', 'Format, length, and how families find it.'],
        ['Who is our one point of contact?', 'One person who answers for screens, sound, stage and stream.']]),
      ...ask('Free to use', 'Want it as a document?', 'Reply with the word "questions" and we will send this list as scope language you can paste into your RFP.', 'Send me the list  →', MAIL('Send me the 12 questions'), n),
      ...close(n)] },

  { id: 'n04', send: '2027-01-12 09:00 ET', name: '04 The AV side of your rain plan', subject: 'The AV side of your rain plan',
    preheader: 'Seven decisions to make now, so a forecast is not a scramble.',
    hero: { photo: 'outdoor', head: 'When the<br>forecast turns.', n: '6', u: 'WEEKS|OUT', kick: 'The AV side of your rain plan' },
    blocks: n => [
      hi('<p>Last spring several schools moved ceremonies indoors with days or hours of notice. The venue gets the attention. The screens, sound and stream are what decide whether it still feels like commencement.</p>', n),
      eb('Decide now'), h2('Seven calls to make before spring'),
      cues([['Set the call time', 'Decide who makes the move call, and by when. Crews need hours, not minutes.'],
        ['Walk both venues', 'Walk the backup space with your production team now: power, rigging, sight lines, camera spots.'],
        ['One show file for both rooms', 'Graphics, name display and run of show should work in either space without a rebuild.'],
        ['Move the livestream with you', 'The link families already have should not change when the venue does.'],
        ['Plan for overflow', 'If the backup room seats fewer guests, put a screen and sound in an overflow space.'],
        ['Tell families on screen', 'Use the screens and the stream page to direct people, not only email.'],
        ['Know your wind limit', 'Know what stays covered, what comes down, and at what wind speed.']]),
      photo('weather.jpg', 'Graduates walk an outdoor aisle of rose petals', n),
      ...ask('At Booth 18', 'Bring your backup venue', 'Tell us where you would move if it rains and we will walk through the AV side with you in Atlanta.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n05', send: '2027-01-19 09:00 ET', name: '05 Same ceremony, every city', subject: 'Same ceremony, every city',
    preheader: 'What producing commencement across the country for WGU taught us about consistency.',
    hero: { photo: 'wgu', head: 'Same ceremony.<br>Every city.', n: '5', u: 'WEEKS|OUT', kick: 'Western Governors University' },
    blocks: n => [
      hi('<p>For Western Governors University we produce commencement in arenas and stadiums across the country, including Climate Pledge Arena in Seattle, the field at Angel Stadium and Gas South Arena right here in metro Atlanta.</p><p>The goal in every city is the same: the same ceremony, the same picture on the screens and the same moment on stage for every graduate.</p>', n),
      eb('What makes it work'), h2('How a ceremony travels'),
      cues([['One show, packed to travel', 'The same screen layouts, graphics and name display at every stop.'],
        ['Our own network', 'We run our own fiber for the stream instead of relying on arena Wi-Fi.'],
        ['A broadcast truck on site', 'Cameras, replay and the stream run from one place, the way TV does it.'],
        ['A run of show that keeps time', 'Tight cues keep each ceremony on schedule, even with hundreds of names.']]),
      photo('wgu-2.jpg', 'WGU graduates and guests in an arena under concert lighting', n),
      facts([['2025', 'Dallas, Las Vegas, Louisville, Seattle, Boston, Chicago, Atlanta'], ['2026', 'New Orleans, New York, Louisville, Seattle, Minneapolis, Atlanta, Anaheim']]),
      p('<p><a href="' + U('/wgu-commencement-weekends', n) + '">See the WGU commencement weekends →</a></p>', { padTop: 8 }),
      ...ask('At Booth 18', 'Two ceremonies or twenty', 'Whether you hold one ceremony or a weekend of them, we would love to hear how yours runs.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n06', send: '2027-01-26 09:00 ET', name: '06 For the family watching far away', subject: 'For the family watching from far away',
    preheader: 'Livestream and captions that hold up on commencement day. Plus: the NAACO hotel block closes Friday.',
    hero: { photo: 'camera', head: 'For the family<br>far away.', n: '4', u: 'WEEKS|OUT', kick: 'Livestream and captions' },
    blocks: n => [
      hi('<p>For a lot of families the livestream is the ceremony: grandparents, parents who are deployed, friends in other countries. Here is what we build in so the stream is as good as a seat.</p>', n),
      eb('Built in'), h2('A stream that holds up'),
      cues([['Several cameras, directed live', 'Wide shots, the stage, the crossing and the crowd, cut like television.'],
        ['Two encoders', 'If one fails, the other is already streaming.'],
        ['A wired line out', 'Our own connection, not the arena Wi-Fi everyone in the building shares.'],
        ['Captions on the stream and the screens', 'English and Spanish when you need them.'],
        ['The name moment, on the stream too', 'Families at home see the same name on screen as families in the seats.']]),
      p('<p>Accessibility rules for public institutions get stricter in 2027. Your ADA office can tell you what applies to your ceremony; we can help with the AV side.</p>', { padTop: 6 }),
      facts([['Reminder', 'The NAACO room block at the Renaissance Atlanta Waverly closes Friday, January 29.']]),
      ...ask('At Booth 18', 'Bring last year\'s stream', 'Send us a link to last year\'s livestream and we will share three things we would change, free.', 'Send our stream link  →', MAIL('Our commencement livestream'), n),
      ...close(n)] },

  { id: 'n07', send: '2027-02-02 09:00 ET', name: '07 Give your team their weekend back', subject: 'Give your team their weekend back',
    preheader: 'What a producer can take off your plate on commencement weekend.',
    hero: { photo: 'crew', head: 'Give your team<br>their weekend back.', n: '3', u: 'WEEKS|OUT', kick: 'What a producer carries', fs: '44px' },
    blocks: n => [
      hi('<p>This year\'s NAACO keynote is about burnout, and commencement teams know the feeling: months of detail, then one weekend with no room for error. Some of it only your office can do. A lot of it, a producer can carry.</p>', n),
      eb('What we take on'), h2('Off your plate'),
      cues([['One point of contact', 'Screens, sound, stage, stream and name display, all answered by one producer.'],
        ['Show calling', 'A producer on headset cues every element, from processional to recessional.'],
        ['A floor director', 'Cues the band, the bagpipes and the color guard so you do not have to.'],
        ['Venue walkthroughs', 'We advance the venue with their team and bring you the answers.'],
        ['The recording, after', 'Delivered ready to share, so the week after is quieter too.']]),
      p('<p>What stays yours: the graduates, the speakers and the story. That is the part that should get your energy.</p>', { padTop: 6 }),
      ...ask('At Booth 18', 'Tell us what keeps you up', 'Bring the one part of commencement weekend you would hand off if you could.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n08', send: '2027-02-09 09:00 ET', name: '08 Set a time in Atlanta', subject: "Let's set a time in Atlanta",
    preheader: 'Fifteen minutes at Booth 18, or come find us at the Opening Night Reception.',
    hero: { photo: 'cheer', head: "Let's meet<br>at Booth 18.", n: '2', u: 'WEEKS|OUT', kick: 'NAACO 2027 · Corporate Showcase' },
    blocks: n => [
      hi('<p>NAACO is two weeks away. If you would like a set time with our team in Atlanta, reply with a day and we will hold it for you.</p>', n),
      eb('Corporate Showcase'), h2('When to find us'),
      facts([['Monday', '7:30 am to 7:00 pm, Opening Night Reception 6:00 to 8:00 pm'], ['Tuesday', '7:30 am to 5:00 pm'], ['Wednesday', '7:30 to 10:30 am'], ['Booth', '18, next to The Grad Team']]),
      eb('Bring your questions'), h2('Good things to ask us'),
      cues([['Can you run our name display?', 'We work from the graduation software you already use.'],
        ['What would you change about our ceremony?', 'Bring a photo or a stream link and we will tell you honestly.'],
        ['How early should we book?', 'For spring arenas, earlier than most people think.']]),
      ...ask('15 minutes', 'Pick a time', 'Reply with Monday, Tuesday or Wednesday and a rough time.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n09', send: '2027-02-16 09:00 ET', name: '09 This week: Atlanta', subject: 'See you in Atlanta this week',
    preheader: 'Booth 18, Corporate Showcase. Here is where to find us.',
    hero: { photo: 'booth', head: 'This week:<br>Atlanta.', n: '5', u: 'DAYS|OUT', kick: 'Booth 18 · Corporate Showcase' },
    blocks: n => [
      hi('<p>We are packing for Atlanta. Here is everything you need to find us at NAACO 2027.</p>', n),
      facts([['Booth', '18, Corporate Showcase, next to The Grad Team'], ['Showcase', 'Mon 7:30 am to 7:00 pm, Tue 7:30 am to 5:00 pm, Wed 7:30 to 10:30 am'], ['Reception', 'Opening Night Reception, Monday 6:00 to 8:00 pm in the Showcase'], ['Ask for', 'The graduate moment demo, and yes, the hot sauce']]),
      photo('booth-2.jpg', 'A University of Phoenix commencement speaker at the podium with a live camera', n),
      ...ask('See you there', 'Still want a set time?', 'There is still room on Monday and Tuesday. Reply and we will hold one for you.', 'Save a time at Booth 18  →', BOOTH(), n),
      ...close(n)] },

  { id: 'n10', send: '2027-02-22 07:00 ET', name: '10 Today at Booth 18', subject: 'Today at Booth 18',
    preheader: 'The Corporate Showcase opens at 7:30. Come say hello.',
    hero: { photo: 'nameOnScreen2', head: 'Today at<br>Booth 18.', n: 'LIVE', u: 'NOW|', kick: 'NAACO 2027 · Monday' },
    blocks: n => [
      hi('<p>The Corporate Showcase opens at 7:30 this morning and we are set up at <b>Booth 18</b>, next to The Grad Team. Stop by to see the graduate moment running live, and grab a bottle of hot sauce while it lasts.</p>', n),
      p('<p>Can\'t make it today? We are there Tuesday 7:30 am to 5:00 pm and Wednesday morning.</p>'),
      ...close(n)] },

  { id: 'n11', send: '2027-02-25 10:00 ET', name: '11 Thank you, Atlanta', subject: 'Thank you, Atlanta',
    preheader: 'Everything we talked about at the booth, in one place.',
    hero: { photo: 'grads', head: 'Thank you,<br>Atlanta.', n: 'NAACO', u: '2027|', kick: 'After the show' },
    blocks: n => [
      hi('<p>Thank you for a great NAACO. Whether you stopped by Booth 18 or we just waved across the Showcase, here is everything we talked about in one place.</p>', n),
      eb('Keep these'), h2('From the booth'),
      cues([['12 questions for your AV vendor', 'Reply with "questions" for the version you can paste into an RFP.'],
        ['The AV side of your rain plan', 'Seven calls to make before spring.'],
        ['A free look at your livestream', 'Send last year\'s link and we will share three things we would change.']]),
      photo('grads-2.jpg', 'Juan Diego Catholic High School graduates on stage between two screens', n),
      ...ask('Next step', 'Talk about your ceremony', 'If commencement is on your mind this spring or next, reply and we will set up a 20 minute call.', 'Set up a call  →', MAIL('Commencement call after NAACO'), n),
      ...close(n)] },
];

const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  for (const e of EMAILS) {
    const design = { v: 1, settings: { ...SPOT }, blocks: [hero(e.id, `${e.hero.head.replace(/<br>/g, ' ')} Fat Fish at NAACO 2027, Booth 18.`, e.id), ...e.blocks(e.id)] };
    const html = compile(design, { preheader: e.preheader, title: e.subject });
    if (/—/.test(html)) throw new Error('em dash in ' + e.id);
    fs.writeFileSync(`${out}/${e.id}.html`, html);
    fs.writeFileSync(`${out}/${e.id}.preview.html`, html.replace(/\{\{first_name\|there\}\}/g, 'Jordan').replace(/\{\{unsubscribe_url\}\}/g, '#'));
  }
  fs.writeFileSync(`${out}/series.json`, JSON.stringify(EMAILS.map(({ blocks, ...e }) => e), null, 1));
  console.log(EMAILS.length, 'emails');
}
