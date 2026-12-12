import { drawMap, wireComparison } from './figures.js';

const app = document.querySelector('#app');
const chapters = ['intro', 'impact', 'leadership', 'practice', 'career', 'contact'];
const icons = {
  mail: '<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m3 6 9 7 9-7"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  arrow: '<path d="M5 19 19 5M6 5h13v13"/>',
  down: '<path d="M12 3v18m-7-7 7 7 7-7"/>',
  up: '<path d="M12 21V3M5 10l7-7 7 7"/>',
  social: '<path stroke="none" fill="currentColor" fill-rule="evenodd" d="M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm1.3 7.5v9.3h2.9V9.5H5.3Zm1.45-4.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Zm3.6 4.6v9.3h2.9v-4.6c0-1.25.25-2.47 1.8-2.47 1.55 0 1.58 1.45 1.58 2.55v4.52h2.9v-5.1c0-2.5-.54-4.44-3.48-4.44-1.4 0-2.34.78-2.73 1.52h-.04V9.5Z"/>',
  menu: '<path d="M2 8h20M2 16h20"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  plus: '<path d="M4 12h16m-8-8v16"/>',
  drag: '<path d="m8 8 4-4 4 4m-8 8 4 4 4-4"/>',
};

// Only the fixed icons use markup. Profile strings become text nodes.
function el(tag, attrs, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    element.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null) continue;
    if (typeof child === 'object' && !(child instanceof Node)) {
      throw new Error('Expected text in profile.yaml');
    }
    element.append(child);
  }
  return element;
}

function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon ' + key);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = icons[key];
  return svg;
}

const div = (name, ...children) => el('div', { class: name }, ...children);
const para = (name, text) => el('p', { class: name }, text);
const art = name => el('img', {
  src: 'assets/' + name + '.svg', alt: '', class: name,
});
const place = site => [site.city, site.country].filter(Boolean).join(', ');

function heading(id, title) {
  const number = String(chapters.indexOf(id) + 1).padStart(2, '0');
  return el(id === 'intro' ? 'p' : 'h2', { class: 'eyebrow', id: id + '-label' },
    el('span', { class: 'number' }, number), title);
}

function section(id, ...children) {
  return el('section', {
    id, 'aria-labelledby': id + '-label', tabindex: '-1',
  }, div('wrap', ...children));
}

function header(data) {
  return el('header', {}, div('wrap bar',
    el('a', { class: 'brand', href: '#intro' }, art('notebook'), data.basics.name),
    el('nav', { id: 'chapters', 'aria-label': 'Chapters' },
      chapters.map(id => el('a', { href: '#' + id },
        data[id].nav, id === 'contact' ? icon('arrow') : null))),
    el('button', { class: 'toggle', 'aria-expanded': 'false',
      'aria-controls': 'chapters', 'aria-label': 'Toggle navigation' },
    icon('menu'), icon('close')),
  ));
}

function external(profile, className, ...children) {
  if (new URL(profile.url).protocol !== 'https:') {
    throw new Error('Social links must use HTTPS');
  }
  return el('a', { class: className, href: profile.url,
    target: '_blank', rel: 'noopener noreferrer' }, ...children, icon('arrow'));
}

function intro({ intro, basics }) {
  const primary = basics.profiles[0];
  const photo = el('img', { class: 'portrait', src: basics.portrait,
    alt: basics.name, width: 765, height: 1020, fetchpriority: 'high' });
  const figure = el('figure', { class: 'cover' },
    art('signal'),
    div('print', photo, div('tape')),
    art('camera'),
    el('figcaption', {}, icon('pin'), place(basics.location)),
  );
  const title = el('h1', {}, intro.headline.map((line, index) =>
    el(index === intro.headline.length - 1 ? 'em' : 'span', {}, line)));
  return section('intro',
    div('opening',
      heading('intro', basics.label),
      title,
      para('summary', intro.summary),
      div('actions',
        el('a', { class: 'button primary', href: 'mailto:' + basics.email },
          icon('mail'), 'Email me'),
        primary ? external(primary, 'button secondary',
          primary.network.toLowerCase() === 'linkedin' ? icon('social') : null,
          primary.network) : null,
      ),
    ),
    figure,
  );
}

function metric(id, item) {
  const isDuration = item.count == null && item.from == null;
  const number = item.from != null
    ? [item.from, el('span', { class: 'change' },
      el('span', { class: 'sr' }, ' to ')), item.to]
    : item.count ?? [el('span', { class: 'bound', 'aria-hidden': 'true' }, '≤'),
      el('span', { class: 'sr' }, 'Within '), item.within];
  return el('li', { id: 'result-' + id, tabindex: '-1' },
    div('measurement', number),
    el('h3', {}, item.label),
    para('context', [item.employer, isDuration ? item.detail :
      'Within ' + item.within].join(' · ')),
    item.detail && !isDuration ? para('context', item.detail) : null,
  );
}

function impact({ impact, achievements }) {
  return section('impact',
    div('rule', heading('impact', impact.title),
      el('a', { class: 'text-link', href: '#practice' }, impact.link, icon('down'))),
    el('ul', { class: 'metrics' }, impact.results.map(id => metric(id, achievements[id]))),
  );
}

function story(id, item) {
  return el('article', { class: 'story', id: 'result-' + id, tabindex: '-1' },
    para('stamp', item.employer + '  /  Within ' + item.within),
    el('h3', {}, item.label),
    el('p', {}, item.story),
  );
}

function leadership({ leadership: lead, achievements }) {
  return section('leadership', heading('leadership', lead.title),
    div('columns',
      div('principle', el('h3', { class: 'display' }, lead.headline),
        para('summary', lead.summary)),
      div('stories', lead.people.map(id => story(id, achievements[id]))),
    ),
    el('details', { class: 'teams' },
      el('summary', {}, lead.collaboration, icon('plus')),
      el('dl', {}, lead.teams.map(id => {
        const item = achievements[id];
        return div('team', el('dt', {}, item.employer), el('dd', {}, item.story));
      })),
    ),
  );
}

function comparison(demo) {
  return el('figure', { class: 'comparison', 'aria-label': demo.title },
    div('modes', Object.entries(demo.modes).map(([key, mode]) =>
      el('button', { value: key }, mode.label))),
    div('frame', div('picture'), div('fault'), div('grip', icon('drag'))),
    el('label', { class: 'adjust' }, 'Position',
      el('input', { type: 'range', min: 10, max: 90, value: 52,
        'aria-label': 'Position from the top' }),
      el('output', { 'aria-hidden': 'true' })),
    el('p', { class: 'explanation', 'aria-live': 'polite' }),
    el('figcaption', {}, demo.disclaimer),
  );
}

function practice({ practice: lab, achievements }) {
  return section('practice', heading('practice', lab.title),
    div('columns',
      div('experiments',
        el('h3', { class: 'display' }, lab.headline), para('summary', lab.summary),
        lab.results.map(id => story(id, achievements[id]))),
      comparison(lab.demo),
    ),
  );
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function date(value) {
  if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(value)) throw new Error('Invalid date');
  const [year, month] = String(value).split('-');
  return month ? months[Number(month) - 1] + ' ' + year : year;
}

function dates(entry) {
  return date(entry.start) + ' – ' + (entry.current ? 'Present' : date(entry.end));
}

function geography(locations) {
  const canvas = el('canvas', { width: 1080, height: 540, 'aria-hidden': 'true' });
  return div('geography', canvas, el('dl', {},
    el('dt', { class: 'work-key' }, 'Work sites'),
    el('dd', {}, locations.work.map(site => site.name).join(' · ')),
    el('dt', { class: 'client-key' }, 'Customer locations'),
    el('dd', {}, el('ul', {}, locations.customers.map(site =>
      el('li', {}, site.name)))),
  ));
}

function role(job, achievements, index) {
  const skills = Object.entries(job.attributes || {});
  const entry = el('details', { class: 'job', id: job.id },
    el('summary', {},
      el('span', { class: 'dates' }, dates(job)),
      el('span', { class: 'employer' }, job.company,
        el('span', { class: 'position' }, job.position)),
      icon('plus')),
    div('record',
      div('notes',
        para('stamp', job.kind),
        el('p', {}, job.story),
        (job.results || []).map(id => {
          const item = achievements[id];
          return item.label ?
            el('a', { href: '#result-' + id, class: 'text-link' }, item.label, icon('up')) :
            el('p', {}, item.story);
        }),
        skills.length ? el('dl', {}, skills.map(([key, values]) =>
          div('skill', el('dt', {}, key), el('dd', {}, values.join(', '))))) : null,
      ),
      geography(job.locations),
    ),
  );
  entry.open = index === 0;
  entry.addEventListener('toggle', () => {
    if (entry.open) drawMap(entry.querySelector('canvas'), job.locations);
  });
  return entry;
}

function career({ career, work, achievements }) {
  const entries = work.map((job, i) => role(job, achievements, i));
  const expand = el('button', { class: 'text-link' }, 'Expand all');
  function sync() {
    expand.textContent = entries.every(entry => entry.open) ? 'Collapse all' : 'Expand all';
  }
  expand.addEventListener('click', () => {
    const open = !entries.every(entry => entry.open);
    entries.forEach(entry => { entry.open = open; });
  });
  entries.forEach(entry => entry.addEventListener('toggle', sync));
  sync();

  return section('career',
    div('rule', heading('career', career.title), expand),
    div('columns', el('h3', { class: 'display' }, career.headline),
      para('summary', career.summary)),
    div('timeline', entries),
  );
}

function contact({ contact, basics, education }) {
  return section('contact', heading('contact', contact.title),
    div('columns',
      div('invitation', el('h3', { class: 'display' }, contact.headline),
        para('summary', contact.invitation),
        el('a', { class: 'email', href: 'mailto:' + basics.email },
          basics.email, icon('arrow')),
        el('a', { class: 'phone', href: 'tel:' + basics.phone.replace(/[^+\d]/g, '') },
          basics.phone)),
      div('foundation',
        el('h3', { class: 'stamp' }, contact.education),
        education.map(item => div('degree',
          el('strong', {}, item.institution),
          el('p', {}, item.studyType + ' · ' + item.area),
          para('dates', dates(item)))),
        basics.profiles.map(profile => external(profile, 'social-link',
          el('strong', {}, profile.network), el('span', {}, profile.handle))),
      ),
    ),
    el('footer', {}, el('span', {}, basics.name + '  /  ' + place(basics.location)),
      el('a', { class: 'text-link', href: '#intro' }, 'Back to top', icon('up'))),
  );
}

function wireNavigation() {
  const menu = document.querySelector('.toggle');
  const links = [...document.querySelectorAll('nav a')];
  const sections = chapters.map(id => document.getElementById(id));
  const close = () => menu.setAttribute('aria-expanded', 'false');

  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
    if (menu.getAttribute('aria-expanded') === 'true') links[0].focus();
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      close();
      menu.focus();
    }
  });
  document.querySelector('header').addEventListener('focusout', event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  });

  let current;
  function markChapter() {
    const bottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 2;
    const index = bottom ? sections.length - 1 :
      sections.findLastIndex(s => s.getBoundingClientRect().top <= innerHeight * .3);
    if (index === current) return;
    current = index;
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  window.addEventListener('scroll', markChapter, { passive: true });
  window.addEventListener('resize', markChapter);
  markChapter();
  // Fragment navigation can run before the YAML request has completed.
  const target = document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView({ behavior: 'instant' });
}

function validate(data) {
  const basics = data?.basics;
  const required = [basics?.name, basics?.label, basics?.portrait, basics?.email,
    basics?.phone, basics?.location?.city, basics?.location?.country,
    data?.intro?.summary, data?.impact?.link, data?.leadership?.collaboration,
    data?.leadership?.headline, data?.leadership?.summary, data?.career?.headline,
    data?.career?.summary, data?.practice?.headline, data?.practice?.summary,
    data?.contact?.headline, data?.contact?.invitation, data?.contact?.education,
    ...chapters.map(id => data?.[id]?.nav || ''),
    ...chapters.slice(1).map(id => data?.[id]?.title || '')];
  if (!required.every(value => typeof value === 'string' && value.trim()) ||
    !Array.isArray(data.intro.headline) || !data.intro.headline.length ||
    !data.work?.length || !data.education?.length) throw new Error('Incomplete profile');
  const { impact, practice, leadership, achievements, work } = data;
  const { modes } = practice.demo;
  for (const key of ['clean', 'tear', 'colour']) {
    if (!modes[key]?.label || !modes[key]?.explanation) throw new Error('Missing comparison');
  }
  const stories = [...practice.results, ...leadership.people];
  const keys = [...impact.results, ...stories, ...leadership.teams];
  if (new Set(keys).size !== keys.length) throw new Error('Repeated achievement');
  for (const id of keys) {
    const item = achievements[id];
    if (!item?.employer || (!impact.results.includes(id) && !item.story) ||
        (!leadership.teams.includes(id) && (!item.label || !item.within)) ||
        (item.from == null) !== (item.to == null)) {
      throw new Error('Incomplete achievement');
    }
  }
  for (const job of work) {
    if (!job.id || !job.company || !job.position || !job.story ||
        job.results?.some(id => !keys.includes(id))) {
      throw new Error('Incomplete career entry');
    }
  }
  for (const degree of data.education) {
    if (!degree.institution || !degree.area || !degree.studyType) {
      throw new Error('Incomplete education entry');
    }
  }
}

async function main() {
  try {
    const response = await fetch('profile.yaml', { cache: 'no-store' });
    if (!response.ok) throw new Error('Profile unavailable');
    const data = window.jsyaml.load(await response.text(), { schema: window.jsyaml.JSON_SCHEMA });
    validate(data);
    const { basics } = data;
    document.title = basics.name + ' — ' + basics.label;
    document.querySelector('meta[name="description"]').content = data.intro.summary;
    app.replaceChildren(header(data), el('main', {},
      intro(data), impact(data), leadership(data), practice(data), career(data), contact(data)));
    wireComparison(document.querySelector('.comparison'), data.practice.demo.modes);
    wireNavigation();
  } catch (error) {
    const line = error.mark ? ' near line ' + (error.mark.line + 1) : '';
    const retry = el('button', { class: 'button primary' }, 'Try again');
    retry.addEventListener('click', () => location.reload());
    app.replaceChildren(div('notice',
      el('h1', {}, 'The profile could not be loaded.'),
      el('p', { role: 'alert' }, 'Check that profile.yaml is available and its entries are complete' + line + '.'),
      retry));
  } finally {
    app.removeAttribute('aria-busy');
  }
}

main();
