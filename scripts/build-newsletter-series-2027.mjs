// Fat Fish newsletter, every other week, Dec 2026 to Mar 2027 (issue 1 is the existing "Recent work" draft, built by build-newsletter-dec-2026.mjs).
// Run: node scripts/build-newsletter-series-2027.mjs <output folder>
import fs from 'node:fs';
import { newBlock, SITE_SETTINGS, compile } from '../src/lib/newsletter.js';

const A = 'https://frjzevqeyhesymilpjqo.supabase.co/storage/v1/object/public/email-assets/newsletters/series-2027/';
const U = (path, n) => `https://www.fatfishmedia.com${path}?utm_source=newsletter&utm_medium=email&utm_campaign=newsletter-2027&utm_content=${n}`;
const S = { band: 'soft' };
const N = { band: 'night' };

const hero = (n, alt) => newBlock('image', { bleed: true, src: A + n + '-light.jpg', darkSrc: A + n + '-dark.jpg', alt, href: U('/', n), padTop: 0, padBottom: 0 });
const hi = (html) => newBlock('text', { size: 18, html: `<p>Hi {{first_name|there}},</p>${html}`, padTop: 14, padBottom: 8 });
const p = (html, o = {}) => newBlock('text', { html, padTop: 0, padBottom: 12, ...o });
const eb = (text, o = {}) => newBlock('eyebrow', { text, padTop: 32, padBottom: 0, ...o });
const h2 = (text, o = {}) => newBlock('heading', { level: 2, text, padTop: 10, padBottom: 6, ...o });
const cues = (items, o = {}) => newBlock('cues', { items: items.map(([h, p]) => ({ h, p })), padTop: 4, padBottom: 12, ...o });
const facts = (items, o = {}) => newBlock('facts', { items: items.map(([k, v]) => ({ k, v })), padTop: 6, padBottom: 12, ...o });
// A recent show inside the soft band: photo, kind, name, one line, link.
const show = (img, alt, eyebrow, title, text, href, last = false) => [
  newBlock('image', { ...S, src: A + img, alt, href, padTop: 20, padBottom: 0 }),
  newBlock('eyebrow', { ...S, text: eyebrow, padTop: 12, padBottom: 0 }),
  newBlock('heading', { ...S, level: 3, text: title, padTop: 10, padBottom: 4 }),
  newBlock('text', { ...S, html: `<p>${text}${href ? ` <a href="${href}">See the project →</a>` : ''}</p>`, padTop: 0, padBottom: last ? 36 : 12 }),
];
const recent = (n, shows) => [newBlock('eyebrow', { ...S, text: 'Recent work', padTop: 32 }), ...shows.flatMap((s, i) => show(...s, i === shows.length - 1))];
const close = (n, { title = 'What are you building next?', text = 'Tell us about your next conference, gala, kickoff or booth. Just reply to this email, or reach a producer below.' } = {}) => [
  newBlock('eyebrow', { ...N, text: "Let's talk", padTop: 40 }),
  newBlock('heading', { ...N, level: 1, text: title, padTop: 12, padBottom: 12 }),
  newBlock('text', { ...N, html: `<p>${text}</p>`, padTop: 0, padBottom: 12 }),
  newBlock('button', { ...N, text: 'Talk to a producer  →', href: U('/contact', n), align: 'left', radius: 999, size: 15, padTop: 8, padBottom: 20 }),
  newBlock('text', { ...N, size: 14, html: '<p><a href="mailto:hello@fatfishmedia.com">hello@fatfishmedia.com</a> · <a href="tel:+13854191336">(385) 419-1336</a></p>', padTop: 4, padBottom: 8 }),
  newBlock('divider', { ...N, padTop: 8, padBottom: 8 }),
  newBlock('social', { ...N, align: 'left', links: [{ kind: 'facebook', url: 'https://www.facebook.com/FatFishMedia' }, { kind: 'instagram', url: 'https://www.instagram.com/fatfishmedia' }, { kind: 'linkedin', url: 'https://www.linkedin.com/company/fat-fish-media' }], padTop: 4, padBottom: 4 }),
  newBlock('footer', { ...N, align: 'left', company: 'Fat Fish Media', address: '781 N 6715 W Suite 804, Salt Lake City, UT 84116', note: 'You are receiving this because you are on the Fat Fish newsletter list.', padTop: 4, padBottom: 36 }),
];

export const ISSUES = [
  { id: 'nl02', send: '2026-12-17 10:00 MT', name: 'Merry Christmas', audience: 'client Christmas 2026 list (Isaac to confirm)', subject: 'Merry Christmas from Fat Fish',
    preheader: 'Thank you for every stage, screen and late load out this year.', title: 'Merry<br>Christmas.', tag: 'FROM ALL OF US AT FAT FISH', photo: 'xmas', dark: true,
    blocks: n => [
      hi('<p>From all of us at Fat Fish: thank you. Every show this year started with someone trusting us with their big moment, and we do not take that lightly.</p><p>Salt flats, arenas, ballrooms, a backyard carnival and a city tree lighting. We loved building every one of them with you.</p>'),
      newBlock('image', { src: A + 'xmas-strip.jpg', alt: 'Four Fat Fish shows from this year', href: U('/our-projects', n), padTop: 12, padBottom: 8 }),
      p('<p>We hope you get a real break this season, with your phone on silent and nothing to load in. We will be here in the new year, ready for whatever you are dreaming up next.</p>', { padTop: 8 }),
      p('<p>Merry Christmas and happy holidays,<br><b>The Fat Fish team</b></p>', { padBottom: 30 }),
      ...close(n, { title: 'Already thinking about 2027?', text: 'So are we. Reply any time and a producer will get back to you.' })] },

  { id: 'nl03', send: '2027-01-05 09:00 MT', name: 'Happy New Year: 2027 in 90 seconds', subject: '2027 for events, in 90 seconds',
    preheader: 'Budgets are inching up, costs are climbing faster. What the new forecasts say, and what to do about it.', title: '2027,<br>in 90 seconds.', tag: 'HAPPY NEW YEAR', photo: 'newyear',
    blocks: n => [
      hi('<p>Happy New Year. The big forecasts for 2027 are out, so we read them for you. Here is the short version.</p>'),
      eb('The numbers'), h2('What planners expect'),
      cues([['93% are optimistic', 'But "very optimistic" fell from 62% to 45%. Confidence, with caution. (Amex GBT 2027 forecast)'],
        ['Costs rise faster than budgets', '91% expect bigger budgets, and cost per attendee is expected to rise for every kind of event. (Amex GBT)'],
        ['Smaller, sharper events', 'Most B2B teams plan more events under 200 people; only 18% plan more large ones. (Forrester)'],
        ['The moment is the point', 'Only 40% of attendees say they had a peak moment. 85% of those who did plan to come back. (Freeman)']]),
      eb('What it means'), h2('Three moves for 2027'),
      cues([['Book earlier', 'For big screens, custom scenic and popular Utah venues, three to six months out is normal now.'],
        ['Spend on the moment', 'Put the money where people will remember it: the open, the reveal, the room.'],
        ['Capture everything', 'Every event should leave with photos and short video you can use all year.']]),
      ...close(n)] },

  { id: 'nl04', send: '2027-01-19 09:00 MT', name: 'Your kickoff is a TV show', subject: 'Your kickoff is a TV show',
    preheader: 'Five ways to make a sales kickoff or all hands feel like a broadcast, not a meeting.', title: 'Your kickoff<br>is a TV show.', tag: 'KICKOFF SEASON', photo: 'allhands-hero',
    blocks: n => [
      hi('<p>It is kickoff season. The best sales kickoffs and all hands we produce feel less like a meeting and more like a broadcast. Here is how.</p>'),
      eb('Five moves'), h2('Make it feel like television'),
      cues([['Open cold', 'Skip the welcome slide. Start with music, light and a video that sets the year.'],
        ['Put a camera on the stage', 'Big screens with a live shot make the back row feel like the front row.'],
        ['Name everyone on screen', 'Lower thirds for every speaker, like the evening news.'],
        ['Keep segments short', 'Shorter blocks, more voices, more energy. Reps want to take part, not sit through a lecture.'],
        ['Record it like you mean it', 'Multi camera capture turns one day into a year of content.']]),
      ...recent(n, [
        ['allhands.jpg', 'WGU All Hands 2026 stage with LED walls and blue light', 'All hands · WGU', 'WGU All Hands 2026', 'A company meeting built like a broadcast: a stage wrapped in LED, cameras on every speaker and a room that looked like the brand.', ''],
        ['angel.jpg', 'WGU commencement stage on the field at Angel Stadium at night', 'Commencement · Angel Stadium', 'WGU on the field', 'A stage on the outfield at Angel Stadium for Western Governors University graduates and their families.', U('/wgu-commencement-weekends', n)]]),
      eb('Also this month'), h2('Park City without Sundance'),
      p('<p>Sundance moves to Boulder this year (January 21 to 31). Late January in Park City is still busy with world class skiing and snowboarding, which leaves room for client hospitality and brand moments without festival pricing.</p>'),
      ...close(n)] },

  { id: 'nl05', send: '2027-02-02 09:00 MT', name: 'The Salt Palace goes dark', subject: 'The Salt Palace closes this fall. Now what?',
    preheader: 'Three years without Utah\'s biggest convention center. Where your events can go instead.', title: 'The Salt Palace<br>goes dark.', tag: 'UTAH VENUES', photo: 'venue',
    blocks: n => [
      hi('<p>The Salt Palace Convention Center closes in fall 2027 for about three years while the downtown district is rebuilt. Some shows are moving to Sandy, some are leaving Utah. If your event lives there, now is the time to decide where it goes.</p>'),
      eb('Options'), h2('Where Utah events can go'),
      cues([['Mountain America Expo Center', 'Big halls in Sandy, already the new home for some of the shows that are moving.'],
        ['Hotel ballrooms downtown', 'Good for general sessions and galas under a thousand people.'],
        ['Arenas and theaters', 'The Delta Center, the Eccles and the Capitol Theatre all make strong keynote rooms.'],
        ['Somewhere unexpected', 'Hangars, museums, warehouses, even the salt flats. With the right production, almost anywhere works.']]),
      p(`<p>We wrote free guides to the Utah venues we work in most. <a href="${U('/blogs', n)}">Read the Utah venue guides →</a></p>`),
      ...recent(n, [
        ['loanpro.jpg', 'Tents on the Bonneville Salt Flats at the LoanPro Salt Flats Summit', 'Corporate event · Bonneville Salt Flats', 'LoanPro Salt Flats Summit', 'Proof that a venue can be anywhere: a full show on generator power, half a mile past the end of the road.', U('/projects/loanpro-salt-flats-summit-2026', n)]]),
      ...close(n, { title: 'Moving out of the Salt Palace?', text: 'Tell us your dates and size and we will help you weigh the options. Just reply to this email.' })] },

  { id: 'nl06', send: '2027-02-16 09:00 MT', name: 'The booth that pays rent', subject: 'Rent, build or both? The 2027 trade show booth',
    preheader: 'How to choose between a rental booth, a custom build or a mix, and a 12 week timeline that works.', title: 'Rent, build<br>or both?', tag: 'TRADE SHOW SEASON', photo: 'booth',
    blocks: n => [
      hi('<p>Spring trade show season is close. The question we hear most: should we rent a booth, build our own or mix the two? Here is how we think about it.</p>'),
      eb('The choice'), h2('Rent, build or both'),
      cues([['Rent', 'Best for one or two shows a year. No storage, no shipping crates, a fresh look each time.'],
        ['Build', 'Best when you exhibit often and the booth is part of your brand.'],
        ['Both', 'Own the pieces that carry your brand, like the LED wall and the counter, and rent the structure around them.']]),
      eb('Working back from show day'), h2('A 12 week timeline'),
      facts([['12 weeks', 'Brief and budget, floor plan, first design'], ['8 weeks', 'Design approved, graphics and content started'], ['6 weeks', 'Show service orders in before the early rate ends'], ['3 weeks', 'Final content to the LED and screens'], ['Show week', 'Install, test, and a booth that is ready before doors open']]),
      ...recent(n, [
        ['exo.jpg', 'Exolaunch trade show booth with an LED wall and lit counter', 'Trade show booth · Salt Palace', 'Exolaunch at Small Satellite Conference', 'A 20 by 20 booth wrapped in LED, designed, built and on the show floor seven weeks after their first call.', U('/projects/exolaunch-small-satellite-conference-2026', n)]]),
      ...close(n, { title: 'Have a show coming up?', text: 'Send us the show, the booth size and the date. We will tell you what is possible in the time you have.' })] },

  { id: 'nl07', send: '2027-03-02 09:00 MT', name: 'Smaller rooms, bigger moments', subject: 'Smaller rooms, bigger moments',
    preheader: 'More teams are running events under 200 people. Small does not have to mean plain.', title: 'Smaller rooms,<br>bigger moments.', tag: 'INSIGHT', photo: 'small',
    blocks: n => [
      hi('<p>Most B2B teams told Forrester they plan more events under 200 people this year. Smaller rooms are easier to fill and easier to measure. But small does not have to mean plain.</p>'),
      eb('Small, done well'), h2('Four ways to make it feel big'),
      cues([['Light the room, not just the stage', 'Warm color on the walls changes how a room feels the moment people walk in.'],
        ['Sound you do not notice', 'Every word heard at every table, without anyone thinking about speakers.'],
        ['One great camera', 'Feeds the screen, the recording and the social clips.'],
        ['One surprise', 'A reveal, a performer, a moment people talk about on the way out.']]),
      ...recent(n, [
        ['gala.jpg', 'The Huntsman Mental Health Foundation gala tent, lit for dinner', 'Gala · Holladay', 'A backyard carnival', 'A garden party gala for the Huntsman Mental Health Foundation, with a big top, a midway and a stage.', U('/projects/huntsman-mental-health-foundation-gala-2026', n)]]),
      ...close(n)] },

  { id: 'nl08', send: '2027-03-16 09:00 MT', name: 'Why people skip your event', subject: 'Why people skip your event',
    preheader: 'The top reason is not awareness. What nearly 20,000 attendees told Freeman, and how to answer it.', title: 'Why people<br>skip your event.', tag: 'INSIGHT', photo: 'crowd',
    blocks: n => [
      hi('<p>Freeman asked nearly 20,000 people why they skip events. The top answer was not that they never heard about it. It was value: they did not believe it was worth the time and the trip.</p>'),
      eb('Give them a reason'), h2('Build the moment on purpose'),
      cues([['Promise one moment', 'Tell people what they will see that they cannot get on a webinar.'],
        ['Make the room the message', 'Scenic, light and screens that look like your brand, not a hotel ballroom.'],
        ['Let people take part', 'Workshops, demos and networking that is planned, not left to the coffee break.'],
        ['Send them home with something', 'Photos and short video they can share are the best invitation to next year.']]),
      ...recent(n, [
        ['alumni.jpg', 'Families dancing on a lit dance floor at a WGU alumni celebration', 'Alumni celebration · Minneapolis', 'WGU alumni celebration', 'After commencement, graduates and families took over a lit dance floor. The moment people remember is the one they get to be part of.', U('/wgu-commencement-weekends', n)]]),
      ...close(n)] },
];

const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  for (const e of ISSUES) {
    const design = { v: 1, settings: { ...SITE_SETTINGS }, blocks: [hero(e.id, `Fat Fish newsletter. ${e.title.replace(/<br>/g, ' ')}`), ...e.blocks(e.id)] };
    const html = compile(design, { preheader: e.preheader, title: e.subject });
    if (/—/.test(html)) throw new Error('em dash in ' + e.id);
    fs.writeFileSync(`${out}/${e.id}.html`, html);
    fs.writeFileSync(`${out}/${e.id}.preview.html`, html.replace(/\{\{first_name\|there\}\}/g, 'Jordan').replace(/\{\{unsubscribe_url\}\}/g, '#'));
  }
  fs.writeFileSync(`${out}/issues.json`, JSON.stringify(ISSUES.map(({ blocks, ...e }) => e), null, 1));
  console.log(ISSUES.length, 'issues');
}
