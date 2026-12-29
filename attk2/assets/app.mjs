import {makeMap} from './geography.mjs';
import {MapView} from './map-view.mjs';
import {clamp, historicalScenario, minimumRebelArmy, monthNames, Simulation, stabilityLimit, validateConfig, workforce} from './simulation.mjs';
import {eventSettings, eventTitles, validatePresentation} from './event-display.mjs';
import {exportStoryText, readStoryScene, RealmNovel, storyFinished, validateStoryCatalog} from './story.mjs';

const $ = id => document.getElementById(id);
const form = $('settings'), presentation = $('presentation'), court = $('court'), panel = $('campaign-panel');
const menu = $('atlas-menu'), menuToggle = $('menu-toggle'), rules = $('rules'), armyView = $('army-view');
const storyButton = $('story-button'), storyDialog = $('realm-story');
const storyShell = $('story-shell');
const storySearch = $('story-search'), storyStyle = $('story-style'), storyPages = $('story-pages');
const selectionMode = $('selection-mode');
const attributeFiles = ['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const esc = text => String(text ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
const integer = new Intl.NumberFormat(undefined,{maximumFractionDigits:0});
const compact = new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1});
const percentage = (value, digits = 1) => `${Number(value.toFixed(digits))}%`;
const shareOf = (country,world) => country.cells.length === world.cells.length ? 100 : country.landArea/world.map.landArea*100;
const yearLabel = year => year > 0 ? String(year) : `${1 - year} BCE`;
const eventDate = row => `${monthNames[row.month]} ${yearLabel(row.year)}`;
const yearsOf = leader => `${leader.datesApproximate ? 'c. ' : ''}${yearLabel(leader.born)}–${yearLabel(leader.deathYear)}`;
const titleCase = text => text[0].toUpperCase() + text.slice(1);
const freshSeed = () => Math.random().toString(36).slice(2,11);

let geo, config, world;
let stage = 'setup';
let running = false;
let inspected = null;
let province = null;
let currentPresentation = null;
let foundingTotal = 0;
let previewTimer, presentationTimer;
let observedEvent = 0;
let detailsVisible = false;
const pendingPauses = [];
const novels = new WeakMap();
const eventPageSize = 50;
let storyMatchLimit = eventPageSize;
let storyView = 'reading';
let chronicleLimit = eventPageSize;
let nextCard = null;
let courtKey = '';
let victoryDisplayed = false;
let notice = '';
let activeBatch;
let previousCampaign;
let previewMapSeed;
const map = new MapView($('map'),inspect);
if (matchMedia('(max-width: 600px)').matches) showArmies(false);

// Only expose campaign controls in the frame requested by the North Song optimiser.
if (window.parent !== window && location.search === '?embed=north-song') {
  window.songAtlas = {
    get world() { return world; },
    get atlas() { return geo; },
    consumeEvents, presentationBlocks, refreshCampaign,
    showHome(follow) {
      if (follow) {
        inspected = world.playerId;
        province = null;
        map.highlight(inspected);
      }
      $('follow-country').checked = follow;
      map.reset();
      update();
    }
  };
}

async function fetchRequired(path) {
  const response = await fetch(path,{cache:'no-cache'});
  if (!response.ok) throw new Error(`Unable to load ${path} (HTTP ${response.status}).`);
  return response;
}

function settings() {
  const values = new FormData(form);
  const startYear = Number(values.get('year'));
  const kind = values.get('map');
  const layout = values.get('settlement');
  const seed = values.get('seed')?.trim() || (kind === 'generated' ? (previewMapSeed ??= freshSeed()) : 'first-age');
  return {
    map:kind, settlement:kind !== 'earth' && layout === 'historical' ? 'isolated' : layout || 'isolated',
    count:Number(values.get('count')),
    year:values.get('calendar-era') === 'bce' ? 1-startYear : startYear,
    seed, condition:values.get('condition'),
    years:Number(values.get('years')) || Number($('years').value) || 1000,
    dominance:Number($('dominance').value) || Number($('dominance').defaultValue),
  };
}

function createWorld() {
  const options = settings();
  const scenario = options.settlement === 'historical' && historicalScenario(config,options.year);
  return new Simulation(makeMap(options.map,options.seed,geo,scenario?.year),config,options);
}

function syncStartingLayouts() {
  const values = new FormData(form);
  const earth = values.get('map') === 'earth';
  $('historical-starts').disabled = $('historical-starts').hidden = !earth;
  $('regenerate-map').hidden = earth;
  const historical = values.get('settlement') === 'historical';
  if (!earth && historical) $('settlement').value = 'isolated';
  $('realm-count').disabled = earth && historical;
}

function syncVictoryFields() {
  const value = $('condition').value;
  $('years-field').hidden = $('years').disabled = value !== 'years';
  $('dominance-field').hidden = $('dominance').disabled = value !== 'dominance';
}

// Replay a study seed through the ordinary setup and spectator forms.
// No allegiance or optimiser is involved, so every court uses the game AI.
function watchLandRace(seed) {
  form.reset();
  $('seed').value = seed;
  $('settlement').value = 'historical';
  $('condition').value = 'dominance';
  syncStartingLayouts();
  syncVictoryFields();
  form.requestSubmit();
  if (stage === 'choose') {
    $('speed').value = '120';
    $('choose-role').requestSubmit();
  }
}

function updatePreview() {
  if (stage !== 'setup') return;
  syncStartingLayouts();
  if (!config || !form.checkValidity()) return;
  showPreview(createWorld());
}

function showPreview(preview) {
  world = preview;
  const founder = eventSettings(config,'spawn');
  const message = !world.countries.size ? 'No historical territories are available for this year.' :
    founder.pause ? `Each new realm pauses for ${founder.seconds} seconds.` : '';
  const note = $('setup-note');
  note.textContent = message;
  note.hidden = !message;
  $('found').disabled = !world.countries.size;
  $('seed').placeholder = world.options.seed;
  observedEvent = 0;
  inspected = province = null;
  map.setWorld(world);
  update();
}

export async function load(bundled) {
  try {
    if (!window.jsyaml) throw new Error('The bundled YAML parser failed to load.');
    const source = bundled ? [bundled.earth,bundled.historical,...attributeFiles.map(name => window.jsyaml.load(
      bundled.attributes[name], {filename:`${name}.yaml`}))] : await Promise.all([
      fetchRequired('./assets/earth-provinces.json').then(file => file.json()),
      fetchRequired('./assets/earth-historical.json').then(file => file.json()),
      ...attributeFiles.map(name => fetchRequired(`./attributes/${name}.yaml`)
        .then(file => file.text())
        .then(text => window.jsyaml.load(text,{filename:`${name}.yaml`}))),
    ]);
    const [earth,historical,...data] = source;
    geo = {...earth,historical};
    const settings = validateConfig(Object.assign({},...data),new Set(geo.provinces.map(([id]) => id)),historical);
    validatePresentation(settings);
    validateStoryCatalog(settings.story);
    config = settings;
    const args = location.search && new URLSearchParams(location.search);
    const replay = args && args.get('watch') === 'dominance';
    const seed = replay && (args.get('seed')?.trim() || 'first-age');
    if (seed && seed.length <= 50 && !/[\r\n]/.test(seed)) watchLandRace(seed);
    else updatePreview();
  } catch (error) {
    $('setup-note').textContent = `Atlas could not load. ${error.message} Serve this folder over HTTP.`;
    $('setup-note').hidden = false;
    $('setup-note').classList.add('error');
    setPhase('Atlas unavailable');
  }
}

function setPhase(text,live = false) {
  $('phase').classList.toggle('live',live);
  $('phase').lastElementChild.textContent = text;
}

function inspect(id,cellId) {
  inspected = id;
  province = typeof cellId === 'number' ? cellId : null;
  map.highlight(id,province);
  if (id && stage === 'choose' && $('take-realm')) {
    $('take-realm').value = String(id);
    $('rename-field').hidden = false;
    $('rename').disabled = false;
  }
  if (stage === 'running' || stage === 'choose' && id) {
    notice = '';
    openPanel();
  }
  update();
}

function openPanel() {
  if (!panel.open) panel.show();
  $('campaign-button').setAttribute('aria-expanded',String(stage === 'setup'));
}

function closePanel() {
  if (panel.open) panel.close();
  $('campaign-button').setAttribute('aria-expanded','false');
  restoreCampaign();
  if (map.cameraTarget) map.queueCamera();
}

function jumpTo(id) {
  const destination = $(id);
  destination.scrollIntoView({block:'start',
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  destination.focus({preventScroll:true});
}

function dismissMenu() {
  if (!menu.open) return;
  menu.open = false;
  menuToggle.focus({preventScroll:true});
}

function showArmies(visible) {
  map.setArmyVisibility(visible);
  armyView.setAttribute('aria-pressed',String(visible));
}

function updateRankings(ranking) {
  const list = $('rankings');
  const worldCount = $('world-count');
  worldCount.textContent = ranking.length;
  $('free-provinces').textContent = world.unclaimed ? `${integer.format(world.unclaimed)} unclaimed` : '';
  const top = ranking.slice(0,6);
  const key = JSON.stringify(top.map(c => [c.id,c.name,c.landArea,c.id === inspected]));
  if (list.dataset.key === key) return;
  const focusId = list.contains(document.activeElement) && document.activeElement.dataset.realm;
  list.dataset.key = key;
  list.innerHTML = top.map((country,i) => `<li><button type="button" data-realm="${country.id}"
    aria-pressed="${country.id === inspected}" title="${esc(country.name)}">
    <span class="rank-index">${i+1}</span><i class="swatch" style="--swatch:${country.color}"></i>
    <span class="rank-name">${esc(country.name)}</span><span class="rank-share">${percentage(shareOf(country,world))}</span>
    </button></li>`).join('');
  if (focusId) list.querySelector(`[data-realm="${focusId}"]`)?.focus({preventScroll:true});
}

function updateChronicle() {
  const formatEntry = row =>
    `<li><time>${eventDate(row)}</time><span>${esc(row.text)}</span></li>`;
  const preview = $('chronicle-preview-entries');
  const last = world.history[0];
  if (preview.lastEntry !== last) {
    preview.lastEntry = last;
    preview.innerHTML = last ? world.history.slice(0,3).map(formatEntry).join('')
      : '<li>Awaiting the first events.</li>';
  }
  if (!detailsVisible) return;
  const filter = $('event-filter').value;
  const archive = $('chronicle-scope').value === 'realm' ? world.allegiance : null;
  const list = $('chronicle-entries');
  const latest = archive ? archive.events.at(-1)?.entry : last;
  const viewChanged = list.lastFilter !== filter || list.lastArchive !== archive;
  if (!viewChanged && list.lastEntry === latest && list.lastLimit === chronicleLimit) return;
  const keepScroll = Number(list.scrollTop) > 24 && !viewChanged && list.lastEntry !== latest && latest;
  const oldHeight = list.scrollHeight;
  const oldTop = list.scrollTop;
  list.lastEntry = latest;
  list.lastFilter = filter;
  list.lastArchive = archive;
  list.lastLimit = chronicleLimit;
  const source = archive ? archive.events.map(({entry}) => entry).reverse() : world.history;
  const entries = source.filter(row => {
    if (filter === 'all') return true;
    if (filter === 'war') return ['war','battle','truce'].includes(row.type);
    if (filter === 'court') return ['court','event','history','realm','rename','revolt','settle'].includes(row.type);
    return row.type === filter;
  });
  const older = archive && entries.length > chronicleLimit
    ? '<li class="empty"><button type="button" class="quiet" data-older-events>Show older events</button></li>' : '';
  list.innerHTML = entries.length ? (archive ? entries.slice(0,chronicleLimit) : entries).map(formatEntry).join('') + older
    : `<li class="empty">${filter === 'all' ? 'Campaign events will appear here.' : 'No matching entries yet.'}</li>`;
  if (keepScroll) list.scrollTop = oldTop + list.scrollHeight - oldHeight;
}

function presentationBlocks() {
  return Boolean(currentPresentation?.pause || pendingPauses.length);
}

function canReadStory() {
  return stage === 'running' && world.elapsed > 0 && world.allegiance?.events.length > 0 &&
    (!running || presentationBlocks());
}

function currentNovel() {
  return novels.get(world.allegiance);
}

function downloadStory() {
  const {filename,text} = exportStoryText(currentNovel(),storyStyle.value);
  const url = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

function selectStoryView(view) {
  storyView = view;
  for (const id of ['reading','cast','index']) $(`story-${id}`).setAttribute('aria-pressed',String(id === view));
}

function readerPages(novel) {
  return storyStyle.value === 'novel' ? novel.readingPages : novel.pages;
}

function showStoryPage(index, eventId) {
  const novel = currentNovel();
  const pages = readerPages(novel);
  const page = pages[index];
  if (!page) return;
  const picker = $('story-chapter');
  if (picker.pages !== pages) {
    picker.pages = pages;
    picker.innerHTML = pages.map(({title,chapter,part,scenes},index) =>
      `<option value="${index}">${chapter}. ${esc(title)}${part > 1 ? ` · Part ${part}` : ''} · ${eventDate(scenes[0].entry)}</option>`).join('');
  }
  selectStoryView('reading');
  storySearch.value = '';
  novel.pageIndex = index;
  $('story-chapter').value = String(index);
  $('story-prev').disabled = index === 0;
  const next = pages[index + 1];
  $('story-next').disabled = !next;
  storyPages.innerHTML = `<header class="story-chapter-heading">
    <p>Chapter ${page.chapter}${page.part > 1 ? ` · Part ${page.part}` : ''}</p>
    <h3>${esc(page.title)}</h3>
    ${page.part === 1 && page.epigraph ? `<blockquote>${esc(page.epigraph)}<cite>${esc(page.attribution)}</cite></blockquote>` : ''}
    </header>` + page.scenes.map(scene => {
    const {entry,backdrop,bridge,interlude,epitaph,spotlight} = scene;
    const style = storyStyle.value;
    const memo = spotlight && style === 'novel' ? scene.voices.court.reflection : '';
    return `<article class="story-scene" id="story-event-${entry.id}" data-event-id="${entry.id}" tabindex="-1">
      <div class="story-date"><time>${eventDate(entry)}</time><span>${esc(backdrop)}</span></div>
      ${bridge ? `<p class="story-bridge">${esc(bridge)}</p>` : ''}
      ${readStoryScene(scene,style,config.story).map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
      ${interlude ? `<aside class="story-inset"><h4>${esc(interlude.heading)}</h4><p>${esc(interlude.text)}</p></aside>` : ''}
      ${epitaph ? `<aside class="story-inset"><h4>Reign epitaph</h4>${epitaph.map(line => `<p>${esc(line)}</p>`).join('')}</aside>` : ''}
      ${style === 'novel' ? scene.postscript.map(line => `<p>${esc(line)}</p>`).join('') : ''}
      ${memo ? `<details class="story-source"><summary>Court reflection</summary><p>${esc(memo)}</p></details>` : ''}
      <details class="story-source"><summary>Chronicle entry</summary><p>${esc(entry.text)}</p></details>
    </article>`;
  }).join('') + `<footer class="story-page-footer">
    ${next ? `<button class="quiet" type="button" data-story-continue>Continue to Chapter ${next.chapter}${next.part > 1 ? ` · Part ${next.part}` : ''} →</button>` :
      storyFinished(novel.archive) ? '<p>End of chronicle</p>' : '<p>Latest entry</p>'}
    </footer>`;
  storyShell.scrollTop = 0;
  if (eventId !== undefined) {
    const event = $(`story-event-${eventId}`);
    event.scrollIntoView({block:'start'});
    event.focus({preventScroll:true});
  }
}

function showStoryMatches() {
  const novel = currentNovel();
  const terms = storySearch.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = novel.scenes.filter(scene => terms.every(term => scene.searchText.includes(term))).reverse();
  const results = matches.slice(0,storyMatchLimit).map(({entry}) =>
    `<li><button type="button" data-story-jump="${entry.id}"><time>${eventDate(entry)}</time><span>${esc(entry.text)}</span></button></li>`).join('');
  storyPages.innerHTML = results ? `<h3>${terms.length ? `${integer.format(matches.length)} ${matches.length === 1 ? 'event' : 'events'}` : 'Chronicle index'}</h3>
    <ul class="story-matches">${results}</ul>` +
    (matches.length > storyMatchLimit ? '<button type="button" class="quiet story-more" data-more-story>Show more events</button>' : '')
    : '<p>No matching events in this realm’s story.</p>';
}

function showStoryCast() {
  selectStoryView('cast');
  storySearch.value = '';
  const roles = {ruler:'Ruler',keeper:'Record keeper',envoy:'Envoy',marshal:'Marshal',chancellor:'Chancellor',
    rival:'Court rival',foreignEnvoy:'Foreign envoy',family:'Merchant and artisan household'};
  storyPages.innerHTML = '<h3>Cast of Characters</h3><ul class="story-matches">' +
    [...currentNovel().people].reverse().map(person => {
      const status = person.status ? ` · ${esc(person.status)}` : '';
      const note = person.note ? `<small>${esc(person.note.text)} · ${eventDate(person.note.entry)}</small>` : '';
      return `<li><button type="button" data-story-jump="${person.last.id}">
        <strong>${esc(person.name)}</strong><span>${roles[person.role]} · ${esc(person.realm)}${status}</span>
        <time>${eventDate(person.first)} – ${eventDate(person.last)}</time>${note}
        </button></li>`;
    }).join('') + '</ul>';
  storyShell.scrollTop = 0;
}

function openStory() {
  if (!canReadStory() || storyDialog.open) return;
  const archive = world.allegiance;
  // A presentation timer may finish while the book is open.
  running = false;
  activeBatch = null;
  dismissMenu();
  let novel = currentNovel();
  if (!novel) {
    novel = new RealmNovel(archive,world.options.seed,config.story);
    novels.set(archive,novel);
  }
  novel.update();
  $('story-title').textContent = novel.displayRealm;
  $('story-status').textContent = archive.ended ? 'Campaign fiction · The realm has fallen' : 'Campaign fiction';
  $('story-chapter').pages = null;
  novel.pageIndex = Math.min(novel.pageIndex,readerPages(novel).length-1);
  showStoryPage(novel.pageIndex);
  storyDialog.showModal();
  timeline(world.ranking);
}

function timeline(ranking) {
  $('date').textContent = `${monthNames[world.month]} ${yearLabel(world.year)}`;
  const blocked = stage !== 'setup' && presentationBlocks();
  storyButton.hidden = !canReadStory();
  $('chronicle-scope-field').hidden = !world.allegiance;
  const enabled = stage === 'running' && !world.winner && !blocked;
  for (const id of ['play','step','speed']) $(id).disabled = !enabled || id === 'step' && running;
  $('play').textContent = running && enabled ? 'Ⅱ' : '▶';
  $('play').setAttribute('aria-label',running && enabled ? 'Pause simulation' : 'Play simulation');
  let progress = 0, text = 'Found the realms to begin';
  if (stage === 'founding') {
    progress = 100 * (foundingTotal - pendingPauses.length) / foundingTotal;
    text = `Founding ${foundingTotal - pendingPauses.length} of ${foundingTotal}`;
  } else if (stage === 'choose') {
    text = 'Choose a realm or spectate';
  } else if (stage === 'running') {
    const {condition,years,dominance} = world.options;
    const leading = ranking[0] ? shareOf(ranking[0],world) : 0;
    if (condition === 'years') {
      const elapsed = Math.floor(world.elapsed / 12);
      text = `${integer.format(elapsed)} / ${integer.format(years)} years`;
      progress = 100 * world.elapsed / (years * 12);
    } else {
      const goal = condition === 'conquest' ? 100 : dominance;
      text = `${percentage(leading,2)} / ${percentage(goal)} of land`;
      progress = leading / goal * 100;
    }
  }
  if (blocked && stage === 'running') text = 'Paused for event';
  if (world.winner) text = `Victory · ${world.winner.name}`;
  $('progress-label').textContent = text;
  $('progress-label').title = text;
  $('progress-bar').style.width = `${clamp(progress,0,100)}%`;
  const phase = blocked ? 'Event pause' :
    world.winner ? 'Campaign complete' :
    stage === 'running' ? running ? 'Simulation live' : 'Simulation paused' :
    stage === 'choose' ? 'Choose allegiance' : 'Campaign setup';
  setPhase(phase,stage === 'running' && running && !blocked && !world.winner);
}

function profileHeader(country, headingId = '') {
  return `<div class="profile-head">
    <div class="banner" style="--swatch:${country.color}">${icon('crown')}</div>
    <div><h2${headingId ? ` id="${headingId}"` : ''}>${esc(country.name)}</h2><p>Capital · ${esc(country.capital)}</p></div></div>`;
}

function provinceDetails(cell) {
  return `<section class="subsection"><h3>${esc(cell.name)}</h3>
    <p>Province ID <code>${esc(cell.key)}</code></p>
    ${cell.geographicName && cell.geographicName !== cell.name ?
      `<p>Earth boundary · ${esc(cell.geographicName)}</p>` : ''}
    <p>${integer.format(cell.population)} residents · ${esc(cell.resources.join(', '))}</p></section>`;
}

function deploymentDetails(country) {
  const orders = new Map();
  for (const unit of world.military.deployment(country)) {
    const post = unit.post ?? unit.to ?? unit.at;
    const key = `${unit.role}:${unit.enemy}:${post}`;
    if (!orders.has(key)) orders.set(key,{...unit,post,size:0,moving:0});
    const group = orders.get(key);
    group.size += unit.size;
    if (unit.to !== undefined || unit.post !== undefined && unit.at !== unit.post) group.moving += unit.size;
  }
  const rows = [...orders.values()].sort((a,b) => Number(a.role === 'Reserve')-Number(b.role === 'Reserve') || b.size-a.size);
  return `<section class="subsection"><h3>Army deployment</h3>${rows.length ?
    `<ul class="deployment-orders">${rows.map(order => {
      const rival = world.countries.get(order.enemy);
      const post = world.cells[order.post], objective = world.cells[order.objective];
      const relief = order.role === 'Garrison' && order.reliefMonths !== undefined ?
        (Number.isFinite(order.reliefMonths) ? ` · Relief in ${Math.ceil(order.reliefMonths)} mo` : ' · No relief route') : '';
      return `<li><strong>${order.role} · ${integer.format(order.size)} troops</strong>
        <span>${esc(post.name)}${rival ? ` · ${esc(rival.name)}` : ''}${objective && objective !== post ? ` → ${esc(objective.name)}` : ''}</span>
        <span>${integer.format(order.size-order.moving)} stationed${order.moving ? ` · ${integer.format(order.moving)} assigned to move` : ''}${relief}</span></li>`;
    }).join('')}</ul>` : '<p>No troops raised.</p>'}</section>`;
}

function renderProfile(country, detailed = false) {
  const {leader,tech} = country, shares = workforce(country);
  const metrics = [
    ['Population',integer.format(country.population)],
    ['Army',integer.format(country.army)],
    ['Land',`${country.cells.length} provinces`],
    ['Treasury',compact.format(country.treasury)],
  ];
  const traits = [
    ['Charm',leader.charm], ['Intelligence',leader.intelligence], ['Lifespan',`${leader.lifespan} y`],
    ['Warmongering',leader.warmongering], ['People focus',leader.people], ['System focus',100-leader.people],
  ];
  const selected = world.cells[province];
  const project = country.research;
  const alliance = world.borderAlliance;
  const revolt = world.revolts.get(country.id);
  const relations = [];
  if (detailed) {
    if (alliance?.target === country.id) {
      relations.push(`Border alliance against this realm · ${alliance.members.size} members`);
    } else if (alliance?.members.has(country.id)) {
      relations.push(`Member of the border alliance against ${esc(world.countries.get(alliance.target).name)}`);
    }
    const liege = world.countries.get(country.liegeId);
    if (liege) relations.push(`Vassal of ${esc(liege.name)} · 20% tribute · ${compact.format(country.tributePaid ?? 0)} last month`);
    const vassals = world.ranking.filter(other => other.liegeId === country.id);
    if (vassals.length) relations.push(`${vassals.length} ${vassals.length === 1 ? 'vassal' : 'vassals'} · ${compact.format(country.tributeReceived ?? 0)} tribute last month`);
  }
  return `<dl class="metrics">${metrics.map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <section class="subsection"><h3>${esc(leader.name)}</h3><p>Ruler lifespan · ${yearsOf(leader)}</p>
    <dl class="traits">${traits.map(([label,value]) => `<div class="trait"><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></section>
    <section class="subsection"><h3>Technology</h3><p>Economy <b>${tech.economy}</b> · Military <b>${tech.military}</b> · Farming <b>${tech.farming}</b></p>
    ${detailed ? `<p>Military might ${integer.format(world.militaryMight(country))}</p>
    <p>Economic might ${integer.format(world.economyMight(country))}</p>
    <p>Population capacity ${integer.format(world.populationCapacity(country))}</p><p>${project ? `${titleCase(project.field)} research · ${project.remaining} months left` : 'No active research'}</p>` : ''}</section>
    ${relations.length ? `<section class="subsection"><h3>Diplomacy</h3>${relations.map(relation => `<p>${relation}</p>`).join('')}</section>` : ''}
    <section class="subsection"><h3>Workforce</h3><p>Army ${percentage(shares.army)} · Farmers ${percentage(shares.farmers)} · Craftsmen ${percentage(shares.craftsmen)} · Trade ${percentage(shares.businessmen)}</p>
    ${detailed ? `<p>Stability ${integer.format(country.stability)} / ${stabilityLimit} · Happiness ${percentage(country.happiness,0)}</p>
    <p>Monthly revolt risk ${percentage(world.monthlyRevoltRisk(country)*100,2)}</p>` : ''}</section>
    ${detailed && revolt ? `<section class="subsection"><h3>Active revolt</h3>
      <p>${esc(world.cells[revolt.origin].name)} · ${revolt.deadline-world.elapsed} mo left</p>
      <p>${integer.format(world.rebelArmy(country,revolt))} rebels · ${integer.format(minimumRebelArmy)} needed for independence</p>
      ${revolt.critical ? '<p>Critical supply route at risk. Local troops are prioritizing containment.</p>' : ''}</section>` : ''}
    ${detailed ? deploymentDetails(country) : ''}
    ${detailed && selected?.owner === country.id ? provinceDetails(selected) : ''}`;
}

function choicePanel() {
  const options = [...world.countries.values()].map(country =>
    `<option value="${country.id}">${esc(country.name)}</option>`).join('');
  court.innerHTML = `<div class="section-icon">${icon('crown')}</div>
    <h2>Choose your role</h2><p class="intro">Watch the world evolve, or guide one of its founding realms.</p>
    <form id="choose-role" class="court-form">
      <label>Allegiance<select id="take-realm"><option value="">Spectator</option>${options}</select></label>
      <label id="rename-field" hidden>Rename your realm <input id="rename" type="text" maxlength="40" disabled placeholder="Keep the founding name"></label>
      <button class="primary" type="submit">Begin simulation <span aria-hidden="true">→</span></button>
    </form>
    <p id="choice-preview" class="note court-alert"></p>`;
  if (inspected) {
    $('take-realm').value = String(inspected);
    $('rename-field').hidden = false;
    $('rename').disabled = false;
  }
}

function rulingPanel(player) {
  const wars = player ? world.activeWars(player.id) : [];
  return `<div id="court-title"></div><div id="court-profile"></div>${player ? `
    <div class="court-form">
      <div class="field-pair">
        <label>Research focus<select id="research-focus">
          <option value="auto">Automatic</option><option value="economy">Economy</option>
          <option value="military">Military</option><option value="farming">Farming</option></select></label>
        <label>Foreign policy<select id="posture">
          <option value="balanced">Balanced</option><option value="expand">Expansion</option><option value="defend">Defensive</option>
        </select></label>
      </div>
      ${wars.length ? `<label>At war with<select id="peace-target">${wars.map(war => {
        const rival = world.countries.get(world.rival(war,player.id));
        return `<option value="${rival.id}">${esc(rival.name)}</option>`;
      }).join('')}</select></label><button id="peace" class="quiet" type="button">Offer peace</button>` : ''}
      <label>Neighbor<select id="target"><option value="">Choose a neighbor</option></select></label>
      <button id="declare" class="quiet" type="button" disabled>Declare war</button>
      <label id="vassal-field" hidden>Vassalage<select id="vassal-target"></select></label>
      <button id="vassal-offer" class="quiet" type="button" hidden>Propose vassalage</button>
      ${!wars.length && world.unclaimed ? `<label>Claimable province<select id="claim-target"></select></label>
        <button id="claim-from-list" class="quiet" type="button" disabled>Claim province</button>` : ''}
    </div>` : ''}
    <p id="court-notice" class="court-alert" role="status"></p>`;
}

function updateCourt(ranking) {
  if (stage === 'setup' || stage === 'founding') return;
  if (stage === 'choose') {
    if (courtKey !== 'choose') {
      choicePanel();
      courtKey = 'choose';
    }
    const country = world.countries.get(Number($('take-realm').value));
    $('choice-preview').textContent = country ? `${country.capital} · ${country.leader.name}` : 'World view follows the map as a whole.';
    return;
  }
  if (!panel.open) return;
  const player = world.countries.get(world.playerId);
  const selected = world.cells[province];
  if (selected?.owner === 0) {
    const key = `unclaimed:${selected.id}`;
    if (courtKey !== key) {
      courtKey = key;
      court.innerHTML = `<h2>Unclaimed province</h2>${provinceDetails(selected)}
        ${player ? '<div class="court-form"><button id="claim" class="primary" type="button">Claim province</button></div>' : ''}
        <p id="court-notice" class="court-alert" role="status"></p>`;
    }
    if (player) $('claim').disabled = presentationBlocks() || !world.canSettle(player,selected);
    $('court-notice').textContent = notice;
    return;
  }
  const inspectedCountry = world.countries.get(inspected);
  const country = inspectedCountry?.cells.length ? inspectedCountry : player ?? ranking[0];
  if (!country) return;
  const wars = player ? world.activeWars(player.id) : [];
  const rivals = wars.map(war => world.countries.get(world.rival(war,player.id)));
  const key = JSON.stringify([country.id,player?.id,rivals.map(rival => [rival.id,rival.name]),Boolean(world.winner),Boolean(world.unclaimed)]);
  if (courtKey !== key) {
    court.innerHTML = rulingPanel(player);
    courtKey = key;
  }
  $('court-title').innerHTML = `<p class="eyebrow">${country.id === player?.id ? 'YOUR REALM' : 'REALM DETAILS'}</p>${profileHeader(country)}`;
  $('court-profile').innerHTML = renderProfile(country,true);
  $('court-notice').textContent = notice;
  if (!player) return;
  const unavailable = Boolean(world.winner) || presentationBlocks();
  $('research-focus').value = player.focus;
  $('posture').value = player.posture;
  $('research-focus').disabled = unavailable;
  $('posture').disabled = unavailable;
  if (wars.length) {
    const war = wars.find(row => world.rival(row,player.id) === Number($('peace-target').value));
    $('peace').disabled = unavailable || !world.canOfferPeace(player,war);
  }
  const target = $('target');
  const list = [...world.neighbors(player).keys()]
    .map(id => world.countries.get(id)).sort((a,b) => a.name.localeCompare(b.name));
  const canDeclare = new Set(list.filter(other => world.canDeclare(player,other)).map(other => other.id));
  const signature = JSON.stringify(list.map(other => [other.id,other.name,canDeclare.has(other.id)]));
  if (target.dataset.key !== signature) {
    const prior = target.value;
    target.dataset.key = signature;
    target.innerHTML = '<option value="">Choose a neighbor</option>' + list.map(other =>
      `<option value="${other.id}"${canDeclare.has(other.id) ? '' : ' disabled'}>${esc(other.name)}${canDeclare.has(other.id) ? '' : ' · unavailable'}</option>`).join('');
    target.value = canDeclare.has(Number(prior)) ? prior : '';
  }
  target.disabled = unavailable || !canDeclare.size;
  $('declare').disabled = unavailable || !canDeclare.has(Number(target.value));
  const vassalTarget = $('vassal-target');
  const offers = [];
  if (!wars.length) {
    for (const other of ranking) {
      if (world.canOfferVassalage(player,other)) offers.push([other.id,`Request tribute from ${other.name}`]);
      if (world.canOfferVassalage(other,player)) offers.push([-other.id,`Offer allegiance to ${other.name}`]);
    }
  }
  const offerKey = JSON.stringify(offers);
  if (vassalTarget.dataset.key !== offerKey) {
    const prior = vassalTarget.value;
    vassalTarget.dataset.key = offerKey;
    vassalTarget.innerHTML = offers.map(([id,label]) => `<option value="${id}">${esc(label)}</option>`).join('');
    if (offers.some(([id]) => String(id) === prior)) vassalTarget.value = prior;
  }
  $('vassal-field').hidden = $('vassal-offer').hidden = !offers.length;
  vassalTarget.disabled = $('vassal-offer').disabled = unavailable || !offers.length;
  if (!wars.length && world.unclaimed) {
    const claimTarget = $('claim-target');
    const claims = world.settlementFrontier(player).map(id => world.cells[id])
      .sort((a,b) => a.name.localeCompare(b.name));
    const signature = JSON.stringify(claims.map(cell => [cell.id,cell.name]));
    if (claimTarget.dataset.key !== signature) {
      const previous = claimTarget.value;
      claimTarget.dataset.key = signature;
      claimTarget.innerHTML = '<option value="">Choose an adjacent province</option>' +
        claims.map(cell => `<option value="${cell.id}">${esc(cell.name)} · ${esc(cell.key)}</option>`).join('');
      claimTarget.value = claims.some(cell => String(cell.id) === previous) ? previous : '';
    }
    claimTarget.disabled = unavailable || !claims.length;
    $('claim-from-list').disabled = claimTarget.disabled || !claimTarget.value ||
      !world.canSettle(player,world.cells[Number(claimTarget.value)]);
  }
}

function update() {
  if (!world) return;
  const ranking = world.ranking;
  const earth = world.map.kind === 'earth';
  $('map-subtitle').textContent = earth ? 'Earth · Equal Earth Projection' : 'Generated world · Procedural continents';
  map.update();
  updateRankings(ranking);
  timeline(ranking);
  updateCourt(ranking);
  updateChronicle();
  const following = Boolean(map.cameraTarget);
  panel.classList.toggle('camera-docked',following);
  $('zoom-in').disabled = $('zoom-out').disabled = following;
  if (following) map.queueCamera();
}

function enqueuePresentation(type, text, details, makeProfile) {
  const options = eventSettings(config,type,details?.eventId);
  if (!options.display && !options.pause) return;
  const item = {...options,type,text,profile:options.display ? makeProfile?.() : null};
  if (options.pause) pendingPauses.push(item);
  else nextCard = item;
}

function consumeEvents() {
  const rows = [];
  for (const row of world.history) {
    if (row.id <= observedEvent) break;
    rows.push(row);
  }
  for (const row of rows.reverse()) enqueuePresentation(row.type,row.text,row.details);
  observedEvent = world.lastEventId;
  for (const id of world.spawns.splice(0)) {
    const country = world.countries.get(id);
    enqueuePresentation('spawn',country.name,null,() => profileHeader(country,'presentation-title') + renderProfile(country));
  }
  if ((!currentPresentation?.pause && pendingPauses.length) || (!currentPresentation && nextCard)) {
    showNextPresentation();
  }
}

function enterChoice() {
  stage = 'choose';
  update();
  openPanel();
  $('take-realm').focus({preventScroll:true});
}

function showNextPresentation() {
  clearTimeout(presentationTimer);
  currentPresentation = pendingPauses.shift() ?? nextCard;
  if (currentPresentation === nextCard) nextCard = null;
  if (!currentPresentation) {
    presentation.hidden = true;
    if (stage === 'founding') enterChoice();
    return;
  }
  displayPresentation();
}

function displayPresentation() {
  const {type,text,profile,display,pause,seconds} = currentPresentation;
  presentation.hidden = !display;
  if (display) {
    const title = eventTitles[type];
    $('presentation-content').innerHTML = `<p class="eyebrow">${title.toUpperCase()}</p>
      ${profile ?? `<h2 id="presentation-title">${title}</h2><p class="intro">${esc(text)}</p>`}
      <div class="timer" aria-hidden="true"><i style="--card-duration:${seconds}s"></i></div>
      ${pause ? '<p class="time-note">Simulation paused</p>' : ''}`;
  }
  presentationTimer = setTimeout(() => {
    showNextPresentation();
    update();
  },seconds*1000);
}

function finishIfNeeded() {
  if (!world.winner || victoryDisplayed) return;
  running = false;
  victoryDisplayed = true;
  if (!world.playerId) {
    inspected = world.winner.id;
    province = null;
    map.highlight(inspected);
  }
}

function advance(months, batch) {
  if (stage !== 'running' || presentationBlocks() || world.winner ||
      batch && (!running || batch !== activeBatch || batch.world !== world)) {
    if (batch && batch === activeBatch) activeBatch = null;
    return;
  }
  const player = batch ? batch.player : world.playerId;
  const deadline = batch ? performance.now() + 7 : Infinity;
  while (months > 0) {
    if (!world.tick()) break;
    months--;
    consumeEvents();
    if (presentationBlocks() || world.winner) break;
    if (months && batch && performance.now() >= deadline) {
      requestAnimationFrame(() => advance(months,batch));
      return;
    }
  }
  if (batch) activeBatch = null;
  refreshCampaign(player);
}

function refreshCampaign(player) {
  if (player && !world.playerId) {
    map.reset();
    notice = 'Your realm has fallen. The campaign continues in spectator mode.';
  }
  if (province !== null && world.cells[province].owner !== inspected) {
    inspected = world.cells[province].owner;
    map.highlight(inspected,province);
  }
  finishIfNeeded();
  update();
}

function openCampaignSetup() {
  if (stage !== 'setup') {
    previousCampaign = {world,stage,running,inspected,province,observedEvent, camera:[map.x,map.y,map.zoom,map.overview]};
    clearTimeout(presentationTimer);
    presentation.hidden = true;
    stage = 'setup';
    running = false;
    activeBatch = null;
    previewMapSeed = undefined;
    court.hidden = true;
    $('setup').hidden = false;
    updatePreview();
  }
  jumpTo('world-page');
  openPanel();
  ($('realm-count').disabled ? $('start-year') : $('realm-count')).focus({preventScroll:true});
}

function restoreCampaign() {
  if (!previousCampaign) return;
  const {camera,...campaign} = previousCampaign;
  previousCampaign = null;
  ({world,stage,running,inspected,province,observedEvent} = campaign);
  $('setup').hidden = true;
  court.hidden = false;
  map.setWorld(world);
  [map.x,map.y,map.zoom,map.overview] = camera;
  map.highlight(inspected,province);
  map.camera();
  if (currentPresentation) displayPresentation();
  if (stage === 'choose') openPanel();
  update();
}

function clearCampaignPresentation() {
  clearTimeout(presentationTimer);
  currentPresentation = nextCard = null;
  pendingPauses.length = 0;
  presentation.hidden = true;
  victoryDisplayed = false;
  notice = courtKey = '';
  observedEvent = 0;
}

form.addEventListener('change',event => {
  syncStartingLayouts();
  if (event.target.id === 'condition') syncVictoryFields();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview,80);
});
$('regenerate-map').addEventListener('click',() => {
  if (stage !== 'setup' || new FormData(form).get('map') !== 'generated') return;
  $('seed').value = '';
  previewMapSeed = freshSeed();
  updatePreview();
});
form.addEventListener('submit',event => {
  event.preventDefault();
  if (!config || stage !== 'setup' || !form.checkValidity()) return;
  const nextWorld = createWorld();
  if (!nextWorld.countries.size) {
    showPreview(nextWorld);
    return;
  }
  previousCampaign = null;
  clearCampaignPresentation();
  world = nextWorld;
  map.setWorld(world);
  stage = 'founding';
  running = false;
  inspected = province = null;
  foundingTotal = world.spawns.length;
  $('setup').hidden = true;
  court.hidden = false;
  closePanel();
  consumeEvents();
  if (!presentationBlocks() && stage === 'founding') enterChoice();
  else update();
});
court.addEventListener('submit',event => {
  if (event.target.id !== 'choose-role') return;
  event.preventDefault();
  const id = Number($('take-realm').value);
  if (!world.takeControl(id,$('rename').value)) {
    $('choice-preview').textContent = 'That realm name is already in use. Choose another name.';
    $('rename').focus();
    return;
  }
  $('chronicle-scope').value = world.allegiance ? 'realm' : 'world';
  chronicleLimit = eventPageSize;
  inspected = world.playerId;
  province = null;
  stage = 'running';
  running = true;
  closePanel();
  map.reset();
  map.highlight(inspected);
  world.start();
  consumeEvents();
  finishIfNeeded();
  update();
});
court.addEventListener('change',event => {
  const player = world?.countries.get(world.playerId);
  if (event.target.id === 'take-realm') {
    const id = Number(event.target.value);
    $('rename-field').hidden = $('rename').disabled = !id;
    inspected = id || null;
    province = null;
    map.highlight(inspected);
  }
  if (event.target.id === 'research-focus' && player) player.focus = event.target.value;
  if (event.target.id === 'posture' && player) player.posture = event.target.value;
  update();
});
court.addEventListener('click',event => {
  const id = event.target.closest('button')?.id;
  const player = world?.countries.get(world.playerId);
  if ((id === 'claim' || id === 'claim-from-list') && player && !presentationBlocks()) {
    const selected = id === 'claim' ? province : $('claim-target').value;
    const cell = selected !== '' && world.cells[selected];
    if (world.settle(player,cell)) {
      inspect(player.id,cell.id);
      notice = `${cell.name} has joined your realm.`;
      consumeEvents();
      finishIfNeeded();
      update();
    }
  }
  if (id === 'declare' && player) {
    const rival = world.countries.get(Number($('target').value));
    notice = world.declare(player,rival) ? `War declared on ${rival.name}.` : 'War cannot be declared on that realm now.';
    consumeEvents();
    update();
  }
  if (id === 'vassal-offer' && player && !presentationBlocks()) {
    const value = Number($('vassal-target').value);
    const other = world.countries.get(Math.abs(value));
    const [liege,vassal] = value > 0 ? [player,other] : [other,player];
    if (world.canOfferVassalage(liege,vassal)) {
      notice = world.offerVassalage(liege,vassal) ? 'The vassalage agreement was accepted.' : 'The vassalage agreement was declined.';
    }
    consumeEvents();
    update();
  }
  if (id === 'peace' && player) {
    const rival = Number($('peace-target').value);
    if (rival && world.negotiate(player,rival)) {
      const stillAtWar = world.activeWars(player.id).some(war => world.rival(war,player.id) === rival);
      notice = stillAtWar ? 'The peace offer was rejected.' : 'The peace offer was accepted.';
    }
    consumeEvents();
    update();
  }
});
$('rankings').addEventListener('click',event => {
  const button = event.target.closest('[data-realm]');
  if (!button) return;
  dismissMenu();
  inspect(Number(button.dataset.realm));
});
$('play').addEventListener('click',() => {
  running = !running;
  if (!running && activeBatch) {
    const {player} = activeBatch;
    activeBatch = null;
    refreshCampaign(player);
  } else update();
});
$('step').addEventListener('click',() => advance(1));
storyButton.addEventListener('click',openStory);
storyDialog.addEventListener('close',() => storyButton.focus({preventScroll:true}));
storySearch.addEventListener('input',() => {
  storyMatchLimit = eventPageSize;
  if (!storySearch.value.trim() && storyView === 'reading') {
    showStoryPage(currentNovel().pageIndex);
    return;
  }
  selectStoryView('index');
  showStoryMatches();
  storyShell.scrollTop = 0;
});
storyStyle.addEventListener('change',() => {
  const novel = currentNovel();
  const first = $('story-chapter').pages?.[novel.pageIndex]?.scenes[0];
  const pages = readerPages(novel);
  const index = first ? pages.findIndex(page => page.scenes.at(-1).index >= first.index) : 0;
  novel.pageIndex = index === -1 ? pages.length-1 : index;
  if (storyView === 'reading') showStoryPage(novel.pageIndex);
});
$('story-reading').addEventListener('click',() => showStoryPage(currentNovel().pageIndex));
$('story-export').addEventListener('click',downloadStory);
$('story-cast').addEventListener('click',showStoryCast);
$('story-index').addEventListener('click',() => {
  selectStoryView('index');
  storySearch.value = '';
  storyMatchLimit = eventPageSize;
  showStoryMatches();
  storyShell.scrollTop = 0;
});
storyPages.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (button?.hasAttribute('data-story-continue')) {
    showStoryPage(currentNovel().pageIndex + 1);
    storyPages.focus({preventScroll:true});
    return;
  }
  if (button?.hasAttribute('data-more-story')) {
    storyMatchLimit += eventPageSize;
    showStoryMatches();
    return;
  }
  const id = Number(button?.dataset.storyJump);
  const scene = id && currentNovel().scenes.find(candidate => candidate.entry.id === id);
  if (scene) {
    let index = readerPages(currentNovel()).findIndex(page => page.scenes.includes(scene));
    // The index also contains dates condensed out of the novel.
    if (index === -1) {
      storyStyle.value = 'chronicle';
      index = scene.pageIndex;
    }
    showStoryPage(index,id);
  }
});
$('story-chapter').addEventListener('change',() => showStoryPage(Number($('story-chapter').value)));
$('story-prev').addEventListener('click',() => showStoryPage(currentNovel().pageIndex - 1));
$('story-next').addEventListener('click',() => showStoryPage(currentNovel().pageIndex + 1));
for (const [id,action] of [
  ['zoom-in',() => map.resizeBy(1.32)],
  ['zoom-out',() => map.resizeBy(1/1.32)],
  ['home-view',() => map.reset()],
]) {
  $(id).addEventListener('click',() => {
    dismissMenu();
    action();
  });
}
$('follow-country').addEventListener('change',() => {
  dismissMenu();
  update();
  map.queueCamera();
});
armyView.addEventListener('click',() => showArmies(!map.showArmies));
selectionMode.addEventListener('click',() => {
  map.setProvinceSelection(!map.provinceSelection);
  selectionMode.textContent = map.provinceSelection ? 'Province' : 'Nation';
});
for (const id of ['event-filter','chronicle-scope']) $(id).addEventListener('change',() => {
  chronicleLimit = eventPageSize;
  if (world) updateChronicle();
});
$('chronicle-entries').addEventListener('click',event => {
  if (!event.target.closest('[data-older-events]')) return;
  chronicleLimit += eventPageSize;
  updateChronicle();
});
document.addEventListener('pointerdown',event => {
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || !menu.open) return;
  event.preventDefault();
  dismissMenu();
});
$('campaign-button').addEventListener('click',() => {
  dismissMenu();
  if (stage === 'setup' && panel.open) closePanel();
  else openCampaignSetup();
});
$('campaign-close').addEventListener('click',() => {
  closePanel();
  menuToggle.focus({preventScroll:true});
});
panel.addEventListener('close',() => {
  if (!panel.open) restoreCampaign();
  if (map.cameraTarget) map.queueCamera();
  $('campaign-button').setAttribute('aria-expanded',String(stage === 'setup' && panel.open));
});
$('rules-button').addEventListener('click',() => {
  dismissMenu();
  rules.showModal();
});
$('chronicle-down').addEventListener('click',() => {
  dismissMenu();
  closePanel();
  detailsVisible = true;
  if (world) updateChronicle();
  jumpTo('chronicle-page');
});
$('chronicle-up').addEventListener('click',() => jumpTo('world-page'));
if (typeof IntersectionObserver !== 'undefined') {
  new IntersectionObserver(([entry]) => {
    detailsVisible = entry.isIntersecting;
    if (detailsVisible && world) updateChronicle();
  },{threshold:.15}).observe($('chronicle-page'));
}
setInterval(() => {
  if (!running || activeBatch || document.hidden) return;
  activeBatch = {world,player:world.playerId};
  advance(Number($('speed').value),activeBatch);
},260);
