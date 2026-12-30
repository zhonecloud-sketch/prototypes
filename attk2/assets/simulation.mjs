import {cellAt, earthUnitVector, equalEarth, HEIGHT, nearestCell, seededRandom} from './geography.mjs';
import {Military} from './military.mjs';
import {RealmStrategy} from './strategy.mjs';

export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const palette = ['#e54b3d','#52b8e7','#e9b526','#8856d1','#78b848','#fa862d',
  '#329a8c','#dd578e','#405fc0','#acc742','#b45630','#3ebfa9','#e88a97','#793ca2',
  '#f2cb57','#387faf','#b2d16b','#a55dce','#d95369','#27a9ba'];
const roots = ['Ael','Arg','Aven','Bel','Caer','Dor','Eld','Est','Fael','Gal','Had','Iri',
  'Kal','Kor','Lyr','Mar','Mor','Nor','Or','Sar','Sel','Tal','Tor','Val','Var','Yar','Zan'];
const ends = ['ara','ath','avia','dane','dem','dora','essa','gard','ham','haven','ia','ion',
  'isar','mere','mor','nor','ora','os','ovia','ryn','saar','stan','thal','unas','vale','wyn'];
const personStarts = ['Al','An','Ar','Bel','Cas','Ead','El','Em','Is','Ka','Li','Ma','Na','Os','Ra','Se','Si','Ta','Ve','Ya'];
const personEnds = ['ara','eth','frid','gwin','ian','imir','ira','mund','ona','orin','os','ric','ta','uel','win','yra'];
const researchFields = ['economy','military','farming'];
const warEndings = {
  negotiated:'reach a negotiated peace',
  alliance:'make peace under the border alliance',
  frontier:'withdraw from the frontier',
  shortage:'withdraw for lack of troops',
  battles:'sign a truce',
};
const jobs = ['army','farmers','craftsmen','businessmen'];
const technologyMultiplier = level => 1 + level / 100;
export const minimumRebelArmy = 1000;
export const stabilityLimit = 200;
const tributeShare = 1/5;
const wartimeUpkeep = .14;

function calendarYear(year) {
  return year < 0 ? year+1 : year;
}

function periodBounds(period) {
  const separator = period.indexOf('-',1);
  return [calendarYear(Number(period.slice(0,separator))),calendarYear(Number(period.slice(separator+1)))];
}

export function periodContains(period, year) {
  if (typeof period !== 'string' || period.indexOf('-',1) < 0) return false;
  const [first, end] = periodBounds(period);
  return year >= first && year <= end;
}

export const historicalScenario = (config,year) =>
  config.historicalScenarios?.find(scenario => calendarYear(scenario.year) === year) ??
  config.historicalScenarios?.find(scenario => periodContains(scenario.period,year));

const randomItem = (values, random) => values[Math.floor(random() * values.length)];
const name = (random) => randomItem(roots, random) + randomItem(ends, random);
// Older story archives predate the explicit generated-name flags.
export function isProceduralRealm(value) {
  const base = value?.replace(/ \d+$/,'');
  return !!base && roots.some(root => base.startsWith(root) && ends.includes(base.slice(root.length)));
}

export function normal(random, mean, spread, min, max) {
  const n = Math.sqrt(-2 * Math.log(Math.max(Number.MIN_VALUE, random()))) * Math.cos(2 * Math.PI * random());
  return Math.round(clamp(mean + n * spread, min, max));
}

export function resourceCount(weights, roll) {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i];
    if (roll < sum) return i + 1;
  }
  return weights.length;
}

export function validateConfig(data, earthProvinceIds, historicalGeometry) {
  const requireRows = (name) => {
    if (!Array.isArray(data[name])) throw new Error(`${name} must be a YAML list.`);
  };
  for (const name of ['countries','leaders','provinces','eras','historical','random','resources']) requireRows(name);
  const validPeriod = period => {
    if (typeof period !== 'string' || !/^-?\d{4}--?\d{4}$/.test(period)) return false;
    const separator = period.indexOf('-',1);
    const [first,end] = periodBounds(period);
    return Number(period.slice(0,separator)) !== 0 && Number(period.slice(separator+1)) !== 0 && first <= end;
  };
  for (const name of ['countries','leaders','provinces','eras']) {
    for (const row of data[name]) {
      if (!row || !validPeriod(row.period)) throw new Error(`Invalid period in ${name}. Use 'yyyy-yyyy' or signed BCE years.`);
    }
  }
  if (!data.eras.length || !data.resources.length || !data.technology) throw new Error('Missing eras, resources, or technology rules.');
  if (data.resourceWeights?.length !== 4 || data.resourceWeights.some(n => !(n >= 0)) ||
      Math.abs(data.resourceWeights.reduce((a,b) => a+b, 0) - 1) > 1e-6) {
    throw new Error('The four resource weights must add up to 1.');
  }
  if (new Set(data.resources).size < 4) throw new Error('Provide at least four different resource types.');
  const positive = n => Number.isFinite(n) && n > 0;
  for (const era of data.eras) {
    if (!positive(era.population) || researchFields.some(key => !Number.isInteger(era[key]) || era[key] < 0) ||
        jobs.some(key => !Number.isFinite(era[key]) || era[key] < 0) ||
        Math.abs(jobs.reduce((sum,key) => sum + era[key], 0) - 100) > .001) {
      throw new Error(`Invalid population, technology levels, or workforce shares in ${era.period}.`);
    }
  }
  const tech = data.technology;
  if (!['months','costPerPerson','baseFinancing','baseDamage'].every(key => positive(tech[key])) ||
      !Array.isArray(tech.intelligenceDuration) || tech.intelligenceDuration.length !== 2 ||
      !tech.intelligenceDuration.every(positive) ||
      tech.intelligenceDuration[0] > tech.intelligenceDuration[1]) throw new Error('Invalid technology rules.');
  const coordinates = row => Number.isFinite(row.lon) && Number.isFinite(row.lat) &&
    Math.abs(row.lon) <= 180 && Math.abs(row.lat) <= 90;
  for (const row of data.countries) {
    if (!row.id || !row.name || !coordinates(row) || (row.foundingProvinces !== undefined &&
        (!Array.isArray(row.foundingProvinces) || !row.foundingProvinces.length ||
         row.foundingProvinces.some(id => typeof id !== 'string' || !id.startsWith('E-'))))) {
      throw new Error('Invalid country record or founding provinces.');
    }
    const shift = row.courtShift;
    if (shift && (!row.capital || !row.foundingProvinces?.length || !Array.isArray(shift.seats) ||
        !shift.seats.length || shift.seats.some(id => typeof id !== 'string' || !id.startsWith('E-') ||
          id === row.foundingProvinces[0]) || shift.name === row.name ||
        !data.countries.some(next => next.id === row.id && next.name === shift.name))) {
      throw new Error('A court shift needs a documented name of the same realm and a different seat.');
    }
  }
  const territories = data.historicalTerritories ?? [];
  if (!Array.isArray(territories) || territories.some(row => !row || typeof row.id !== 'string' || !row.id ||
      typeof row.name !== 'string' || !row.name || !validPeriod(row.period) || !Array.isArray(row.provinces) ||
      !row.provinces.length || new Set(row.provinces).size !== row.provinces.length ||
      row.provinces.some(id => typeof id !== 'string' || !id.startsWith('E-')))) {
    throw new Error('Invalid historical territory record. Provide a realm ID, name, period and distinct Earth province IDs.');
  }
  const claims = new Map();
  for (const row of territories) {
    const period = periodBounds(row.period);
    for (const id of row.provinces) {
      if (earthProvinceIds && !earthProvinceIds.has(id)) throw new Error(`Unknown historical province ${id}.`);
      if (!claims.has(id)) claims.set(id,[]);
      claims.get(id).push(period);
    }
  }
  for (const [id,years] of claims) {
    years.sort((a,b) => a[0]-b[0]);
    if (years.some(([start],index) => index > 0 && start <= years[index-1][1])) {
      throw new Error(`Overlapping historical claims for ${id}.`);
    }
  }
  validateHistoricalScenarios(data,earthProvinceIds,historicalGeometry,validPeriod);
  for (const row of data.provinces) {
    if (!row.name || !(typeof row.id === 'string' && row.id.trim() || coordinates(row))) {
      throw new Error('A province record needs an ID or legacy Earth coordinates.');
    }
  }
  const countryIds = new Set(data.countries.map(row => row.id));
  for (const row of data.leaders) {
    if (!row.name || !row.country || !positive(row.lifespan) || (row.reign && !validPeriod(row.reign)) ||
        (row.preferredCountry && !countryIds.has(row.preferredCountry)) ||
        (row.preferredCountryName && typeof row.preferredCountryName !== 'string') ||
        ['charm','intelligence','warmongering','people'].some(key => !(row[key] >= 0 && row[key] <= 100))) {
      throw new Error('Invalid leader record.');
    }
  }
  if (!(data.monthlyChance >= 0 && data.monthlyChance <= 1)) throw new Error('Invalid monthly event chance.');
  const effects = ['death','maimed','charm','technology','epidemic','revolt','tide','happiness','treasury','stability'];
  for (const row of [...data.random, ...data.historical]) {
    if (!row?.id || !row.title || !effects.includes(row.effect) ||
        (row.effect === 'technology' && !researchFields.includes(row.field))) {
      throw new Error('Invalid event record.');
    }
  }
  for (const row of data.random) {
    if (!(row.weight >= 0) || !['country','severalCountries','leader','severalLeaders'].includes(row.scope)) {
      throw new Error('Invalid random event weight or scope.');
    }
  }
  for (const row of data.historical) {
    if (!Number.isInteger(row.year) || !Number.isInteger(row.month) || row.month < 1 || row.month > 12 ||
        (!row.country && !coordinates(row))) throw new Error('Invalid historical event date or location.');
  }
  return data;
}

function validateHistoricalScenarios(data,baseIds,geometry,validPeriod) {
  const scenarios = data.historicalScenarios ?? [];
  if (!Array.isArray(scenarios)) throw new Error('historicalScenarios must be a YAML list.');
  const years = new Set();
  const ranges = [];
  for (const {year,period,divisions = [],claims = {},vassals = {}} of scenarios) {
    if (!Number.isInteger(year) || !year || years.has(year)) throw new Error(`Invalid historical scenario year ${year}.`);
    years.add(year);
    if (period !== undefined) {
      if (!validPeriod(period) || !periodContains(period,calendarYear(year))) throw new Error(`Invalid historical scenario period ${period}.`);
      const [first,last] = periodBounds(period);
      if (ranges.some(([start,end]) => start <= last && first <= end)) throw new Error(`Overlapping historical scenario period ${period}.`);
      ranges.push([first,last]);
    }
    const added = new Set(), claimed = new Set();
    const known = new Set(data.countries.filter(row => periodContains(row.period,calendarYear(year))).map(row => row.id));
    for (const {id,parent,name,realm,boundary} of divisions) {
      if (typeof id !== 'string' || !id.startsWith('E-') || baseIds?.has(id) || added.has(id) ||
          typeof name !== 'string' || !name || (baseIds && !baseIds.has(parent)) ||
          !Array.isArray(boundary) || boundary.length < 3 ||
          boundary.some(point => !Array.isArray(point) || point.length !== 2 ||
            !point.every(Number.isFinite) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90) ||
          (realm !== null && !known.has(realm))) throw new Error(`Invalid historic province ${id} in ${year}.`);
      added.add(id);
    }
    if (geometry) {
      const replacements = geometry[year] ?? {};
      const built = new Set(Object.values(replacements).flat().map(([id]) => id).filter(id => !baseIds?.has(id)));
      if (built.size !== added.size || [...added].some(id => !built.has(id))) throw new Error(`Historical map needs rebuilding for ${year}.`);
    }
    for (const [realm,provinces] of Object.entries(claims)) {
      if ((realm !== 'unclaimed' && !known.has(realm)) || !Array.isArray(provinces)) throw new Error(`Invalid claim for ${realm} in ${year}.`);
      for (const id of provinces) {
        if (claimed.has(id) || typeof id !== 'string' || !id.startsWith('E-') || (baseIds && !baseIds.has(id))) {
          throw new Error(`Invalid or repeated historic claim for ${id} in ${year}.`);
        }
        claimed.add(id);
      }
    }
    for (const [vassal,liege] of Object.entries(vassals)) {
      if (!known.has(vassal) || !known.has(liege) || vassal === liege || vassals[liege]) {
        throw new Error(`Invalid historical allegiance for ${vassal} in ${year}.`);
      }
    }
  }
}

function eraAt(eras, year) {
  return eras.find(row => periodContains(row.period, year)) ??
    eras.reduce((a,b) => Math.abs(periodBounds(a.period)[0] - year) <= Math.abs(periodBounds(b.period)[0] - year) ? a : b);
}

export function workforce(country) {
  const era = country.era;
  const army = era.army;
  const farmers = Math.max(Math.min(8,era.farmers), era.farmers / (1 + .021 * Math.max(0,country.tech.farming - era.farming)));
  const remainder = 100 - army - farmers;
  const tradeShare = era.businessmen + era.craftsmen > 0 ? era.businessmen / (era.businessmen + era.craftsmen) : .5;
  return {army, farmers, craftsmen: remainder * (1 - tradeShare), businessmen: remainder * tradeShare};
}

export const revoltChance = stability => (100-clamp(stability,0,100))/1200;

export function researchMonths(technology, leader, level) {
  const [fast, slow] = technology.intelligenceDuration;
  const intelligence = slow - (slow - fast) * leader.intelligence / 100;
  return Math.max(1, Math.ceil(technology.months * intelligence *
    (1 + leader.people * .006) * (1 + level * .045)));
}

function foundingSites(world, historical) {
  const cells = world.cells;
  const candidateByProvince = new Map();
  for (const record of historical) {
    for (const cell of world.foundingSeats(record)) {
      if (!candidateByProvince.has(cell.id)) candidateByProvince.set(cell.id,{record,cell});
    }
  }
  const candidates = [...candidateByProvince.values()];
  const featured = candidates.filter(({record}) => record.featured);
  const possible = cells.filter(c => c.near.length >= 2);
  const sites = [], distances = new Float64Array(cells.length).fill(Infinity);
  const used = new Set(), nearby = new Set(), reservedRealms = new Set();
  const add = site => {
    sites.push(site);
    used.add(site.cell.id);
    if (site.record) reservedRealms.add(site.record.id);
    for (const neighbor of site.cell.links) nearby.add(neighbor);
    for (const c of cells) {
      const ds = (c.x - site.cell.x) ** 2 + (c.y - site.cell.y) ** 2;
      distances[c.id] = Math.min(distances[c.id], ds);
    }
  };
  const choose = (pool,allowNeighbors = false) => {
    let best, score = -Infinity;
    for (const candidate of pool) {
      const c = candidate.cell;
      if (used.has(c.id) || reservedRealms.has(candidate.record?.id) || !allowNeighbors && nearby.has(c.id)) continue;
      const value = sites.length ? distances[c.id] * (.87 + world.random() * .26) : world.random();
      if (value > score) {
        score = value;
        best = candidate;
      }
    }
    return best;
  };
  if (world.map.kind === 'earth' && world.options.settlement === 'isolated') {
    const recorded = new Set(candidates.map(({cell}) => cell.landmass));
    const americanPools = [];
    if (world.options.count >= 2) {
      // The atlas joins North and South America across Panama. Reserve a
      // procedural seat in each region before picking historical seats.
      for (const mainland of [/^E-(CA|US|MX|GT|BZ|HN|SV|NI|CR|PA)-/, /^E-(AR|BO|BR|CL|CO|EC|GY|PY|PE|SR|UY|VE)-/]) {
        const regional = possible.filter(cell => mainland.test(cell.key));
        const area = new Map();
        for (const cell of regional) area.set(cell.landmass,(area.get(cell.landmass) ?? 0)+cell.area);
        const primary = [...area].sort((a,b) => b[1]-a[1])[0]?.[0];
        const pool = regional.filter(cell => cell.landmass === primary && !candidateByProvince.has(cell.id));
        if (pool.length) {
          americanPools.push(pool.map(cell => ({cell})));
          recorded.add(primary);
        }
      }
    }
    const landmasses = new Map();
    for (const cell of cells) {
      if (recorded.has(cell.landmass)) continue;
      const mass = landmasses.get(cell.landmass) ?? {area:0, sites:[]};
      mass.area += cell.area;
      mass.sites.push({cell});
      landmasses.set(cell.landmass,mass);
    }
    const separated = [...landmasses.values()].filter(mass => mass.area >= world.map.landArea*.035)
      .sort((a,b) => b.area-a.area);
    const vacancies = world.options.count-americanPools.length;
    for (const mass of separated.slice(0,Math.min(vacancies,Math.floor(world.options.count/4)))) {
      const coast = mass.sites.filter(({cell}) => cell.near.length >= 2);
      const site = choose(coast) ?? choose(mass.sites);
      if (site) add(site);
    }
    for (const pool of americanPools) add(choose(pool,true));
  }
  while (sites.length < world.options.count) {
    const preferred = candidates.filter(({cell}) => distances[cell.id] > 33 ** 2);
    const next = choose(featured.filter(({cell}) => distances[cell.id] > 33 ** 2)) ?? choose(preferred) ??
      choose(possible.map(cell => ({cell}))) ?? choose(cells.map(cell => ({cell}))) ??
      choose(cells.map(cell => ({cell})),true);
    if (!next) break;
    add(next);
  }
  return sites;
}

function assignHomeProvinces(cells, countries, divided) {
  for (const country of countries) cells[country.capitalCell].owner = country.id;
  if (!divided) return;
  const frontiers = countries.map(country => {
    const capital = cells[country.capitalCell];
    return {id:country.id,area:capital.area, pending:new Set(capital.links)};
  });
  // Grow contiguous starting realms, giving the smallest current land area first claim.
  while (frontiers.length) {
    frontiers.sort((a,b) => a.area-b.area || a.id-b.id);
    const frontier = frontiers[0];
    let next;
    for (const id of frontier.pending) {
      frontier.pending.delete(id);
      if (!cells[id].owner) { next = cells[id]; break; }
    }
    if (!next) {
      frontiers.shift();
      continue;
    }
    next.owner = frontier.id;
    frontier.area += next.area;
    for (const id of next.links) if (!cells[id].owner) frontier.pending.add(id);
  }
}

export class Simulation {
  constructor(map, config, options) {
    this.map = map;
    this.cells = map.cells;
    this.options = {settlement:'isolated', dominance:20, ...options, count: clamp(Math.trunc(options.count), 1, this.cells.length)};
    if (map.kind !== 'earth' && this.options.settlement === 'historical') this.options.settlement = 'isolated';
    this.config = config;
    this.random = seededRandom(`simulation:${options.seed}`);
    this.year = options.year;
    this.startYear = options.year;
    this.elapsed = 0;
    this.month = 0;
    this.countries = new Map();
    this.playerId = null;
    this.allegiance = null;
    this.usedLeaders = new Set();
    this.usedCountryIds = new Map();
    this.usedCountryNames = new Map();
    this.catalogNames = new Set(config.countries.map(row => row.name.toLowerCase()));
    this.historicalSeats = new Map();
    this.history = [];
    this.warCasualties = new Map();
    this.lastEventId = 0;
    this.wars = [];
    this.warsFought = 0;
    this.revolts = new Map();
    this.borderAlliance = null;
    this.truces = new Map();
    this.vassalOffers = new Map();
    this.spawns = [];
    this.revision = 0;
    this.winner = null;
    this.provinceRecords = new Map();
    this.military = new Military(this);
    this.strategy = new RealmStrategy(this);

    const byProvinceId = this.byProvinceId = new Map(this.cells.map(cell => [cell.key,cell]));
    for (const row of config.provinces) {
      let cell = byProvinceId.get(row.id);
      if (!row.id && map.kind === 'earth') {
        const [x,y] = equalEarth(row.lon,row.lat);
        cell = cellAt(this.cells,x,y) ?? nearestCell(this.cells,x,y);
      }
      if (!cell) continue;
      if (!this.provinceRecords.has(cell.id)) this.provinceRecords.set(cell.id,[]);
      const rows = this.provinceRecords.get(cell.id);
      if (row.id) rows.unshift(row);
      else rows.push(row);
    }

    for (const cell of this.cells) this.createProvince(cell);
    const founders = this.options.settlement === 'historical' ? this.foundHistoricalRealms() : this.foundStartingRealms();
    this.refreshTerritory();
    for (const country of founders) this.financeFounding(country);
    this.spawns.push(...founders.map(country => country.id));
  }

  foundStartingRealms() {
    const founders = foundingSites(this,this.historicalCountries()).map(({cell}) => {
      const leader = this.foundingLeader([cell]);
      const records = this.availableFoundings([cell]);
      const country = this.createCountry(cell,records[0]?.record,undefined,leader);
      this.registerFounding(country,records);
      return country;
    });
    assignHomeProvinces(this.cells,founders,this.options.settlement === 'divided');
    return founders;
  }

  foundHistoricalRealms() {
    const catalog = this.historicalCountries();
    const assignments = new Map();
    for (const row of this.config.historicalTerritories ?? []) {
      if (!periodContains(row.period,this.year)) continue;
      for (const id of row.provinces) {
        if (assignments.has(id)) throw new Error(`Multiple historical claims for ${id} in ${this.year}.`);
        assignments.set(id,row);
      }
    }
    const scenario = historicalScenario(this.config,this.year);
    const records = new Map(catalog.map(row => [row.id,row]));
    for (const [realm,provinces] of Object.entries(scenario?.claims ?? {})) {
      for (const id of provinces) {
        if (realm === 'unclaimed') assignments.delete(id);
        else assignments.set(id,records.get(realm));
      }
    }
    for (const {id,realm} of scenario?.divisions ?? []) {
      if (!this.byProvinceId.has(id)) throw new Error(`Missing historical map subdivision ${id}.`);
      if (realm) assignments.set(id,records.get(realm));
    }
    const holdings = new Map();
    for (const [id,{id:realm,name}] of assignments) {
      const cell = this.byProvinceId.get(id);
      if (!cell) throw new Error(`Unknown historical province ${id} for ${name}.`);
      if (!holdings.has(realm)) holdings.set(realm,{name,cells:[]});
      holdings.get(realm).cells.push(cell);
    }
    const founders = [];
    for (const [id,{name,cells}] of holdings) {
      const record = catalog.find(row => row.id === id);
      const namedSeat = scenario && record?.capital && cellAt(cells,...equalEarth(record.lon,record.lat));
      const seat = namedSeat || (record && this.foundingSeats(record).find(cell => cells.includes(cell)));
      const capital = seat ?? cells.reduce((best,cell) => cell.area > best.area ? cell : best);
      const country = this.createCountry(capital,{id,name:record?.name ?? name});
      if (record) this.assignHistoricalName(country,record,seat);
      else this.usedCountryIds.set(id,country.id);
      if (namedSeat) country.capital = record.capital;
      for (const cell of cells) cell.owner = country.id;
      founders.push(country);
    }
    const byRealm = new Map(founders.map(country => [country.key,country]));
    for (const [vassal,liege] of Object.entries(scenario?.vassals ?? {})) {
      if (byRealm.has(vassal) && byRealm.has(liege)) byRealm.get(vassal).liegeId = byRealm.get(liege).id;
    }
    return founders;
  }

  get ranking() {
    return [...this.countries.values()].filter(c => c.cells.length)
      .sort((a,b) => b.landArea - a.landArea || b.population - a.population || a.id - b.id);
  }

  historicalCountries() {
    if (this.map.kind !== 'earth') return [];
    if (this.countryCatalogYear !== this.year) {
      this.countryCatalogYear = this.year;
      this.countryCatalog = this.config.countries.filter(row => periodContains(row.period,this.year));
      this.foundingIndex = null;
    }
    return this.countryCatalog;
  }

  foundingSeats(record) {
    if (!this.historicalSeats.has(record)) {
      const seats = (record.foundingProvinces ?? []).map(id => this.byProvinceId.get(id)).filter(Boolean);
      this.historicalSeats.set(record,seats);
    }
    return this.historicalSeats.get(record);
  }

  foundingCandidates(cells) {
    if (this.map.kind !== 'earth') return [];
    const records = this.historicalCountries();
    if (!this.foundingIndex) {
      this.foundingIndex = new Map();
      for (const [order,record] of records.entries()) {
        for (const [priority,seat] of this.foundingSeats(record).entries()) {
          if (!this.foundingIndex.has(seat.id)) this.foundingIndex.set(seat.id,[]);
          this.foundingIndex.get(seat.id).push({record,seat,order,priority});
        }
      }
    }
    return cells.flatMap(cell => this.foundingIndex.get(cell.id) ?? [])
      .sort((a,b) => a.order-b.order || a.priority-b.priority);
  }

  availableFoundings(cells) {
    const unused = [], fallen = [];
    for (const candidate of this.foundingCandidates(cells)) {
      const {record} = candidate;
      if (!this.historicalNameAvailable(record)) continue;
      const reused = this.usedCountryNames.has(record.name.toLowerCase());
      (reused ? fallen : unused).push({...candidate,reused});
    }
    return [...unused,...fallen];
  }

  identityIsHeld(id, except) {
    return id !== undefined && id !== except && this.countries.get(id)?.alive;
  }

  historicalNameAvailable(record) {
    return !this.identityIsHeld(this.usedCountryIds.get(record.id)) &&
      !this.identityIsHeld(this.usedCountryNames.get(record.name.toLowerCase()));
  }

  foundingLeader(cells) {
    return this.matchingFoundingLeader(this.foundingCandidates(cells));
  }

  matchingFoundingLeader(records) {
    if (!records.length) return undefined;
    const ids = new Set(records.map(({record}) => record.id));
    const names = new Set(records.map(({record}) => record.name));
    return this.config.leaders.find(row =>
      (ids.has(row.country) || ids.has(row.preferredCountry) || names.has(row.preferredCountryName)) &&
      this.leaderAvailable(row));
  }

  registerFounding(country, records, parent, territoryChanges) {
    if (records.length) {
      const {record,seat} = records[0];
      this.assignHistoricalName(country,record,seat);
    }
    if (parent) {
      const province = this.cells[country.capitalCell];
      this.log('revolt',`${country.leader.name} leads ${country.name} in breaking away from ${parent.name} at ${province.name}.`,
        {eventId:'revolt-independence',realmIds:[country.id,parent.id],countryId:country.id,parentId:parent.id,
          provinceId:province.id,leader:country.leader.name,territoryChanges});
    }
    const preferredId = country.leader.preferredCountry ?? country.leader.country;
    const preferredName = country.leader.preferredCountryName;
    // A preferred name may break ties within the same usage category.
    const peers = records.length && !records[0].reused ? records.filter(row => !row.reused) : records;
    const preferred = peers.find(({record}) => record.name === preferredName &&
      (!country.leader.preferredCountry || record.id === preferredId)) ??
      peers.find(({record}) => record.id === preferredId);
    if (preferred && preferred !== records[0]) {
      const {record,seat} = preferred;
      const previous = country.name;
      this.assignHistoricalName(country,record,seat);
      if (previous !== country.name) this.log('rename',`${country.leader.name} renames ${previous} to ${country.name}.`,
        {countryId:country.id,leader:country.leader.name,previousName:previous,newName:country.name});
    }
  }

  assignHistoricalName(country,record,seat) {
    if (country.key !== record.id) country.courtOrigin = undefined;
    // A dated atlas may divide a founding province into smaller districts.
    // Remember the actual seat from this map before any court relocation.
    if (record.courtShift) country.courtOrigin = {...record,seatId:seat?.id};
    country.key = record.id;
    country.period = record.period;
    // Starting in a later historical scenario uses its documented title.
    // For a continuing court the geography of the campaign decides the label.
    const regional = country.courtOrigin?.courtShift.name === record.name;
    if (!country.renamed && !regional) country.name = record.name;
    if (seat) {
      country.capitalCell = seat.id;
      country.capital = seat === this.foundingSeats(record)[0] ? record.capital ?? seat.name : seat.name;
    }
    this.usedCountryIds.set(record.id,country.id);
    if (!regional) this.usedCountryNames.set(record.name.toLowerCase(),country.id);
  }

  recordCourtShift(country) {
    const origin = country.courtOrigin;
    if (!origin || country.name !== origin.name) return;
    const former = this.cells[origin.seatId];
    const seat = this.cells[country.capitalCell];
    const {name,seats} = origin.courtShift;
    if (!former?.owner || former.owner === country.id || seat.owner !== country.id ||
        !seats.includes(seat.key) || this.identityIsHeld(this.usedCountryNames.get(name.toLowerCase()),country.id)) return;
    country.name = name;
    this.usedCountryNames.set(name.toLowerCase(),country.id);
    this.log('rename',`The court now governs from ${country.capital} after losing ${origin.capital}. Historians call this period the ${name}.`,
      {eventId:'court-shift',countryId:country.id,previousName:origin.name,newName:name,
        formerSeat:origin.capital,provinceId:seat.id});
    this.revision++;
  }

  createProvince(cell) {
    const random = seededRandom(`province:${this.options.seed}:${cell.key}`);
    const {resources, resourceWeights} = this.config;
    const pool = [...resources], chosen = [];
    const count = resourceCount(resourceWeights, random());
    for (let i = 0; i < count; i++) chosen.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    cell.randomName = name(random);
    cell.randomResources = chosen;
    this.dateProvince(cell);
    const era = eraAt(this.config.eras, this.year);
    const size = clamp((cell.area / (this.map.landArea/this.cells.length))**.42,.3,8);
    cell.population = Math.round(era.population * size * (.58 + random() * .86) * (1 + .07 * (cell.resources.length - 1)));
    cell.farmingBase = cell.population * 2 / technologyMultiplier(era.farming);
    cell.owner = 0;
  }

  dateProvince(cell) {
    const matching = this.provinceRecords.get(cell.id)?.find(row => periodContains(row.period, this.year));
    cell.name = matching?.name ?? (this.options.settlement === 'historical' ? cell.geographicName : null) ?? cell.randomName;
    cell.period = matching?.period ?? null;
    const listed = matching && (matching.resources ?? [matching.resource1,matching.resource2,matching.resource3,matching.resource4]);
    cell.resources = listed?.filter(Boolean).slice(0,4);
    if (!cell.resources?.length) cell.resources = cell.randomResources;
  }

  uniqueName(origin) {
    const generated = name(this.random);
    // A successful revolt creates a new state. When no dated founder fits,
    // identify it by its founding province throughout its subsequent history.
    const local = this.options.settlement === 'historical' && origin?.geographicName;
    const base = local ? 'State of '+origin.name : generated;
    if (!this.catalogNames.has(base.toLowerCase()) && !this.identityIsHeld(this.usedCountryNames.get(base.toLowerCase()))) return base;
    const year = this.year > 0 ? this.year : (1-this.year)+' BCE';
    const label = local ? `${base} (${year})` : base;
    let candidate = label, suffix = 2;
    while (this.usedCountryNames.has(candidate.toLowerCase()) || this.catalogNames.has(candidate.toLowerCase())) {
      candidate = `${label} ${suffix++}`;
    }
    return candidate;
  }

  createCountry(capital, record, parent, historicalLeader) {
    const id = this.countries.size + 1;
    const era = eraAt(this.config.eras, this.year);
    const country = {
      id, alive: true, reign: 1, born: this.year, key: record?.id, period: record?.period,
      name: record?.name ?? this.uniqueName(capital), renamed: false,
      capital: record?.capital ?? capital.name, capitalCell: capital.id,
      color: palette[id - 1] ?? `hsl(${Math.round(id * 137.508) % 360} ${57 + id % 19}% ${46 + id % 16}%)`,
      era, cells: [], landArea:0, settlementAfter:0, population: 0, forces: [], treasury: 0, stability: 72, happiness: 65,
      get army() { return this.forces.reduce((sum,force) => sum + force.size,0); },
      tech: Object.fromEntries(researchFields.map(key => [key, era[key]])),
      focus: 'auto', posture: 'balanced',
      research: null, tide: 0, tideUntil: 0, truceUntil: 0, lastRevolt: -100,
      liegeId: null, tributePaid: 0, tributeReceived: 0,
    };
    if (parent) country.tech = {...parent.tech};
    country.leader = historicalLeader ? this.registerLeader(historicalLeader) : this.newLeader(country);
    country.stability = clamp(52 + country.leader.charm * .43,0,stabilityLimit);
    country.happiness = clamp(42 + country.leader.people * .52, 0,100);
    this.countries.set(id, country);
    this.usedCountryNames.set(country.name.toLowerCase(),id);
    return country;
  }

  financeFounding(country) {
    this.refreshPopulation(country,1);
    country.treasury = country.population * .26;
  }

  leaderAvailable(row) {
    return periodContains(row.period,this.year) && !this.usedLeaders.has(row.id ?? row.name);
  }

  registerLeader(historical) {
    this.usedLeaders.add(historical.id ?? historical.name);
    const [first,last] = periodBounds(historical.period);
    // For an attested founder, eligibility follows documented activity. The
    // simulation estimates a lifetime from that window and the YAML lifespan.
    const born = historical.attested ? first-32 : first;
    const deathYear = historical.attested ? Math.max(last,born+historical.lifespan) :
      Math.max(this.year,Math.min(last,born+historical.lifespan));
    return {...historical,born,deathYear,deathAt:(deathYear-this.startYear)*12+11};
  }

  newLeader(country) {
    const historical = this.map.kind === 'earth' && country.key && !country.recordEnded && this.config.leaders.find(row =>
      row.country === country.key && this.leaderAvailable(row) &&
      periodContains(row.reign ?? (this.options.settlement !== 'historical' ? row.period : null),this.year));
    if (historical) return this.registerLeader(historical);
    const random = this.random;
    const lifespan = normal(random, 64, 12, 25, 100);
    const age = normal(random, 30, 8, 16, lifespan - 2);
    const born = this.year - age, deathYear = born + lifespan;
    return {
      name: `${randomItem(personStarts,random)}${randomItem(personEnds,random)} of ${name(random)}`,
      generated: true,
      born, deathYear, deathAt: this.elapsed + (lifespan - age) * 12,
      charm: normal(random, 63, 17, 0, 100),
      intelligence: normal(random, 59, 18, 0, 100),
      lifespan, warmongering: Math.floor(random() * 101), people: normal(random, 52, 18, 0, 100),
    };
  }

  refreshTerritory() {
    this.military.invalidate();
    const fallen = [];
    for (const country of this.countries.values()) {
      country.cells = [];
      country.landArea = 0;
      country.population = 0;
    }
    this.unclaimed = 0;
    for (const cell of this.cells) {
      if (!cell.owner) { this.unclaimed++; continue; }
      const country = this.countries.get(cell.owner);
      country.cells.push(cell);
      country.landArea += cell.area;
    }
    for (const country of this.countries.values()) {
      if (!country.cells.length) {
        if (country.alive) fallen.push(country);
        country.alive = false;
        country.forces.length = 0;
        country.supplyShortages = undefined;
        country.liegeId = null;
        if (this.playerId === country.id) this.playerId = null;
        continue;
      }
      if (this.cells[country.capitalCell].owner !== country.id) {
        const capital = country.cells.reduce((a,b) => a.population >= b.population ? a : b);
        country.capitalCell = capital.id;
        country.capital = capital.name;
        this.log('realm', `${country.name} moves its court to ${country.capital}.`,
          {eventId:'capital-moved',countryId:country.id,provinceId:capital.id});
      }
      if (country.courtOrigin) this.recordCourtShift(country);
      this.military.retreat(country);
      this.refreshPopulation(country);
    }
    for (const country of this.countries.values()) {
      const liege = this.countries.get(country.liegeId);
      if (!country.liegeId || liege?.alive) continue;
      country.liegeId = null;
      if (!liege) continue;
      this.log('court',`With the fall of ${liege.name}, ${country.name} no longer owes it tribute.`,
        {eventId:'vassalage-ended',countryId:country.id,realmIds:[country.id,liege.id]});
    }
    this.refreshRevolts();
    for (const country of fallen) {
      const conqueror = this.countries.get(this.cells[country.capitalCell].owner);
      this.log('war', conqueror ? `${country.name} falls to ${conqueror.name}.` : `${country.name} falls.`,
        {eventId:'realm-fallen',countryId:country.id,realmIds:conqueror ? [country.id,conqueror.id] : [country.id],
          provinceId:country.capitalCell});
    }
    this.revision++;
  }

  refreshPopulation(country,recruitment = 0) {
    country.population = this.military.mobilize(country,workforce(country).army/100,recruitment);
  }

  armyCapacity(country,post) {
    return this.military.capacity(country,workforce(country).army/100,post);
  }

  takeControl(id, customName) {
    const selected = this.countries.get(id);
    const country = selected?.alive ? selected : null;
    const name = country && customName?.trim().slice(0,40);
    if (name && this.identityIsHeld(this.usedCountryNames.get(name.toLowerCase()),id)) return false;
    if (!this.started) {
      this.allegiance = country ? {id:country.id, events:[], ended:false} : null;
      if (country) {
        for (const entry of [...this.history].reverse()) this.recordAllegianceEvent(entry);
      }
    }
    if (name) {
      const previousName = country.name;
      country.name = name;
      country.renamed = true;
      this.usedCountryNames.set(name.toLowerCase(),country.id);
      this.revision++;
      if (name !== previousName) this.log('rename',`${country.leader.name} renames ${previousName} to ${name}.`,
        {countryId:country.id,previousName,newName:name});
    }
    this.playerId = country?.id ?? null;
    return true;
  }

  log(type, text, details) {
    const entry = {id:++this.lastEventId, type, text, details, year:this.year, month:this.month};
    this.history.unshift(entry);
    if (this.history.length > 1200) this.history.pop();
    this.recordAllegianceEvent(entry);
  }

  recordAllegianceEvent(entry) {
    const archive = this.allegiance;
    const details = entry.details;
    if (!archive || archive.ended || !details) return;
    const {id} = archive;
    const realmIds = details.realmIds ?? [details.countryId];
    if (!realmIds.includes(id) && !details.campaign) return;
    const country = this.countries.get(id);
    const rivalId = details.rivalId && details.rivalId !== id ? details.rivalId : realmIds.find(other => other && other !== id);
    const rival = this.countries.get(rivalId);
    const place = this.cells[details.provinceId ?? details.destination];
    const origin = this.cells[details.origin ?? details.attackerPost];
    const latitude = place && (this.map.kind === 'earth'
      ? Math.asin(earthUnitVector(place.x,place.y)[2]) * 180 / Math.PI : 90 - 180 * place.y / HEIGHT);
    const earthPosition = this.map.kind === 'earth' && (place ?? this.cells[country.capitalCell]);
    const coordinates = earthPosition && earthUnitVector(earthPosition.x,earthPosition.y);
    const terrain = place && (origin?.sea?.includes(place.id) ? 'crossing' :
      place.edges?.some(edge => edge.neighbor < 0) ? 'shore' : 'inland');
    const capitalFell = details.territoryChanges?.some(move => this.countries.get(move.from)?.capitalCell === move.provinceId);
    archive.events.push({
      entry, realm:country.name, capital:country.capital, ruler:country.leader.name,
      reign:country.reign, other:rival?.name, otherRuler:rival?.leader.name, place:place?.name,
      rulerGenerated:!!country.leader.generated, otherRulerGenerated:!!rival?.leader.generated, otherReign:rival?.reign,
      historical:this.options.settlement === 'historical',
      realmGenerated:!country.key && !country.renamed && isProceduralRealm(country.name),
      otherGenerated:!!rival && !rival.key && !rival.renamed && isProceduralRealm(rival.name),
      latitude, terrain, capitalFell,
      longitude:coordinates ? Math.atan2(coordinates[1],coordinates[0]) * 180 / Math.PI : undefined,
      theaterLatitude:coordinates ? Math.asin(coordinates[2]) * 180 / Math.PI : undefined,
      otherCapital:rival?.capital,
      rulerPlace:this.options.settlement === 'historical' && country.leader.generated ? country.capital : undefined,
      otherRulerPlace:this.options.settlement === 'historical' && rival?.leader.generated ? rival.capital : undefined,
      names:realmIds.map(realmId => this.countries.get(realmId)?.name).filter(Boolean),
    });
    if (details.eventId === 'realm-fallen' && details.countryId === id) archive.ended = true;
  }

  succession(country, sudden) {
    const previous = country.leader;
    country.leader = this.newLeader(country);
    country.reign++;
    const defending = this.wars.some(war => war.defender === country.id);
    const stabilityBefore = country.stability;
    const stabilityLoss = defending ? 0 : previous.charm;
    country.stability = clamp(stabilityBefore - stabilityLoss,0,stabilityLimit);
    this.log('court', `${previous.name} ${sudden ? 'dies suddenly' : 'dies'}. ${country.leader.name} inherits ${country.name}.`,
      {eventId:'succession',countryId:country.id,previousLeader:previous.name,sudden,defending,
        stabilityBefore,stabilityAfter:country.stability});
  }

  advance(country, field, amount = 1) {
    country.tech[field] += Math.max(1, Math.round(amount));
  }

  research(country) {
    const {technology} = this.config;
    const research = country.research;
    if (research) {
      research.remaining--;
      if (research.remaining <= 0) {
        this.advance(country, research.field);
        country.research = null;
        if (country.id === this.playerId || country.tech[research.field] % 10 === 0) {
          this.log('research', `${country.name} reaches ${research.field} level ${country.tech[research.field]}.`,
            {countryId:country.id,field:research.field,level:country.tech[research.field]});
        }
      }
      return;
    }
    const leader = country.leader;
    let field = country.focus;
    if (field === 'auto' && country.id !== this.playerId) field = this.strategy.research(country);
    if (field === 'auto') {
      const system = (100 - leader.people) / 100;
      const military = .13 + leader.warmongering * .006 * (.45 + system * .55);
      const farming = .21 + leader.people * .0018;
      const roll = this.random();
      field = roll < military ? 'military' : roll < military + farming ? 'farming' : 'economy';
    }
    const level = country.tech[field];
    const price = Math.max(85, country.population * technology.costPerPerson * (1 + level * .04));
    if (country.treasury < price) return;
    country.treasury -= price;
    country.research = {field, remaining: researchMonths(technology,leader,level), price};
  }

  economyMight(country, population = country.population) {
    return population * technologyMultiplier(country.tech.economy);
  }

  populationCapacity(country) {
    return country.cells.reduce((total,cell) => total + cell.farmingBase,0) *
      technologyMultiplier(country.tech.farming);
  }

  updateStability(country) {
    const change = (country.leader.people - 50)/12 + (country.happiness - 50)/12;
    country.stability = clamp(country.stability + change,0,stabilityLimit);
  }

  updateHappiness(country,population) {
    const casualties = this.warCasualties.get(country.id) ?? 0;
    const casualtyRate = 100 * casualties / Math.max(1,population);
    country.happiness = clamp(country.happiness + (country.leader.charm - 50)/12 - casualtyRate,0,100);
  }

  // Forecast with today's population. Only economyFunding advances growth.
  projectedIncome(country,population = country.population,extraResources) {
    extraResources ??= country.cells.reduce((sum,cell) => sum+cell.resources.length-1,0);
    return this.economyMight(country,population) * this.config.technology.baseFinancing *
      (.77 + country.happiness * .004 + extraResources / country.cells.length * .08);
  }

  wartimeBudget(country) {
    const capacity = this.armyCapacity(country);
    const income = this.projectedIncome(country) + country.tributeReceived - country.tributePaid;
    const cover = (country.treasury + income*18)/(18*Math.max(1,capacity*wartimeUpkeep));
    return {cover,readiness:Math.min(1,country.army/Math.max(1,capacity))};
  }

  economyFunding(country) {
    const growth = Math.max(.0001,.00055 + (country.happiness - 50) * .000016);
    const farming = technologyMultiplier(country.tech.farming);
    let population = 0, extraResources = 0;
    for (const cell of country.cells) {
      const room = cell.farmingBase * farming - cell.population;
      cell.population = Math.max(20,cell.population + clamp(room,-cell.population*.01,cell.population*growth));
      population += cell.population;
      extraResources += cell.resources.length - 1;
    }
    return this.projectedIncome(country,population,extraResources);
  }

  updateEconomy(country, funding = this.economyFunding(country)) {
    const atWar = this.activeWar(country.id);
    const upkeep = atWar ? wartimeUpkeep : .033;
    const budget = country.treasury + funding;
    country.troopBudget = Math.floor(budget / upkeep);
    this.refreshPopulation(country,atWar ? .11 : .23);
    country.treasury = clamp(budget - country.army * upkeep,0,country.population * 14);
    this.research(country);
  }

  distributeTribute(funding) {
    const net = new Map(funding);
    for (const country of this.countries.values()) country.tributePaid = country.tributeReceived = 0;
    for (const [id,income] of funding) {
      const country = this.countries.get(id);
      const liege = this.countries.get(country.liegeId);
      if (!net.has(liege?.id)) continue;
      const tribute = income * tributeShare;
      country.tributePaid = tribute;
      liege.tributeReceived += tribute;
      net.set(id,net.get(id)-tribute);
      net.set(liege.id,net.get(liege.id)+tribute);
    }
    return net;
  }

  canOfferVassalage(liege,vassal) {
    if (this.winner || !liege?.alive || !vassal?.alive || liege === vassal || vassal.liegeId ||
        this.activeWar(liege.id) || this.activeWar(vassal.id) ||
        this.militaryMight(liege) <= 0 || this.militaryMight(liege) < 5*this.militaryMight(vassal) ||
        (this.vassalOffers.get(this.truceKey(liege.id,vassal.id)) ?? 0) > this.elapsed) return false;
    for (let lord = liege; lord; lord = this.countries.get(lord.liegeId)) {
      if (lord === vassal) return false;
    }
    return true;
  }

  offerVassalage(liege,vassal) {
    if (!this.canOfferVassalage(liege,vassal)) return false;
    this.vassalOffers.set(this.truceKey(liege.id,vassal.id),this.elapsed+12);
    const chance = .10 + liege.leader.charm * .007;
    if (this.random() >= chance) {
      this.log('court',`${liege.name} and ${vassal.name} fail to agree on vassalage.`,
        {eventId:'vassalage-refused',realmIds:[vassal.id,liege.id]});
      return false;
    }
    vassal.liegeId = liege.id;
    this.log('court',`${vassal.name} becomes a vassal of ${liege.name} and owes one fifth of its income.`,
      {eventId:'vassalage',countryId:vassal.id,liegeId:liege.id,realmIds:[vassal.id,liege.id]});
    return true;
  }

  seekVassals(ranked) {
    for (const liege of ranked) {
      if (!liege.alive || liege.id === this.playerId || this.activeWar(liege.id)) continue;
      const vassal = this.strategy.vassal(liege,ranked);
      if (vassal) this.offerVassalage(liege,vassal);
    }
  }

  activeWar(id) {
    return this.wars.find(war => war.attacker === id || war.defender === id);
  }

  activeWars(id) {
    return this.wars.filter(war => war.attacker === id || war.defender === id);
  }

  neighbors(country) {
    return this.military.borders(country).neighbors;
  }

  settlementFrontier(country, preferLand = false) {
    const candidates = new Set(), land = new Set();
    for (const cell of country.cells) {
      for (const id of cell.links) {
        if (this.cells[id].owner) continue;
        candidates.add(id);
        if (preferLand && !cell.sea.includes(id)) land.add(id);
      }
    }
    return [...(land.size ? land : candidates)];
  }

  canSettle(country,cell) {
    return Boolean(this.started && !this.winner && country?.cells.length && cell && !cell.owner &&
      !this.activeWar(country.id) && this.elapsed >= country.settlementAfter &&
      cell.links.some(id => this.cells[id].owner === country.id));
  }

  transferProvince(cell,newOwner) {
    const change = {provinceId:cell.id, name:cell.name, from:cell.owner, to:newOwner};
    cell.owner = newOwner;
    return change;
  }

  settle(country,cell,refresh = true) {
    if (!this.canSettle(country,cell)) return false;
    const transfer = this.transferProvince(cell,country.id);
    country.settlementAfter = this.elapsed + (country.posture === 'expand' ? 1 : 3);
    this.log('settle',`${country.name} claims ${cell.name}.`,
      {countryId:country.id,provinceId:cell.id,territoryChanges:[transfer]});
    if (refresh) {
      this.refreshTerritory();
      this.updateBorderAlliance();
      this.assessWinner();
    }
    return true;
  }

  truceKey(a,b) {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }

  permitsWar(attacker, defender) {
    return Boolean(!this.winner && attacker?.cells.length && defender?.cells.length && attacker !== defender &&
      !(this.borderAlliance?.members.has(attacker.id) && this.borderAlliance.members.has(defender.id)) &&
      !this.activeWars(attacker.id).some(war => war.attacker === defender.id || war.defender === defender.id) &&
      (this.truces.get(this.truceKey(attacker.id,defender.id)) ?? 0) <= this.elapsed &&
      attacker.truceUntil <= this.elapsed && defender.truceUntil <= this.elapsed);
  }

  canDeclare(attacker, defender) {
    return this.permitsWar(attacker,defender) && this.military.canDeploy(attacker,defender);
  }

  declare(attacker, defender) {
    if (!this.canDeclare(attacker,defender)) return false;
    const edge = this.military.front(attacker,defender);
    const brokenOath = attacker.liegeId === defender.id || defender.liegeId === attacker.id;
    if (attacker.liegeId === defender.id) attacker.liegeId = null;
    if (defender.liegeId === attacker.id) defender.liegeId = null;
    const warId = ++this.warsFought;
    this.wars.push({id:warId, attacker:attacker.id, defender:defender.id, ...edge,
      started:this.elapsed, balance:0, battles:0, losses:[0,0], territoryTaken:[]});
    this.military.deploy(attacker);
    this.military.deploy(defender);
    this.log('war', `${attacker.name} declares war on ${defender.name}.`,
      {eventId:'war-declared',warId,realmIds:[attacker.id,defender.id],attacker:attacker.id,
        provinceId:edge.defenderPost,brokenOath});
    return true;
  }

  canOfferPeace(country,war) {
    return Boolean(war && this.elapsed - (war.lastOffers?.get(country.id) ?? -Infinity) >= 4);
  }

  peaceChance(country,war) {
    const rival = this.countries.get(this.rival(war,country.id));
    const leverage = country.id === war.attacker ? war.balance : -war.balance;
    const pressure = .08 * Math.min(2,this.activeWars(rival.id).length - 1) +
      (this.revolts.has(rival.id) ? .12 : 0);
    return clamp(.22 + country.leader.charm * .005 - rival.leader.warmongering * .0027 +
      leverage * .065 + pressure,.06,.88);
  }

  negotiate(country, rivalId) {
    const war = country && this.activeWars(country.id).find(row => !rivalId || this.rival(row,country.id) === rivalId);
    if (!this.canOfferPeace(country,war)) return false;
    war.lastOffers ??= new Map();
    war.lastOffers.set(country.id,this.elapsed);
    const rival = this.countries.get(this.rival(war,country.id));
    if (this.random() < this.peaceChance(country,war)) this.endWar(war,'negotiated',country.id);
    else this.log('court', `${rival.name} rejects the peace offer from ${country.name}.`,
      {eventId:'peace-rejected',warId:war.id,countryId:country.id,realmIds:[country.id,rival.id]});
    return true;
  }

  seekPeace(country,ranked = this.ranking) {
    if (country.id === this.playerId) return;
    const wars = this.activeWars(country.id);
    const revolt = this.revolts.has(country.id);
    const eligible = wars.filter(war => this.rival(war,country.id) !== this.playerId &&
      (revolt || this.elapsed - war.started >= 8) && this.canOfferPeace(country,war));
    if (!eligible.length) return;
    const war = this.strategy.peace(country,ranked,eligible);
    if (war) this.negotiate(country,this.rival(war,country.id));
  }

  canOpenAiFront(country) {
    const warmongering = country.leader.warmongering;
    const limit = 1 + Number(warmongering >= 60) + Number(warmongering >= 85);
    return !this.revolts.has(country.id) && this.activeWars(country.id).length < limit;
  }

  endWar(war, reason, proposer) {
    if (!this.wars.includes(war)) return;
    this.wars.splice(this.wars.indexOf(war),1);
    const a = this.countries.get(war.attacker), b = this.countries.get(war.defender);
    const parties = [a,b];
    const released = parties.map((country,index) => country.forces.reduce((size,force) =>
      size + (force.enemy === parties[1-index].id ? force.size : 0),0));
    const months = 13;
    this.truces.set(this.truceKey(a.id,b.id),this.elapsed + months);
    a.truceUntil = b.truceUntil = this.elapsed + 3;
    this.military.deploy(a);
    this.military.deploy(b);
    if (!a.alive || !b.alive) {
      const survivor = a.alive ? a : b;
      const fallen = a.alive ? b : a;
      if (survivor.alive && this.cells[fallen.capitalCell].owner !== survivor.id) {
        this.log('war',`${survivor.name}’s war with ${fallen.name} ends after ${fallen.name} falls.`,
          {eventId:'war-ended-fall',warId:war.id,countryId:fallen.id,realmIds:[a.id,b.id]});
      }
      return;
    }
    const captured = new Map(war.territoryChanges?.map(move => [move.provinceId,move]));
    const retained = [...captured.values()].filter(move => this.cells[move.provinceId].owner === move.to);
    const sides = parties.map((country,index) => ({
      id:country.id, name:country.name, ruler:country.leader.name, otherWars:this.activeWars(country.id).length,
      revolt:this.revolts.has(country.id), losses:war.losses?.[index] ?? 0, balance:index ? -war.balance : war.balance,
      released:released[index],
      territoryDelta:war.territoryChanges ? retained.reduce((net,move) => net + Number(move.to === country.id) - Number(move.from === country.id),0) :
        (index ? -1 : 1) * (war.territoryTaken?.length ?? 0),
    }));
    const conclusion = warEndings[reason];
    this.log('truce', `${a.name} and ${b.name} ${conclusion}.`,{
      eventId:'war-ended',warId:war.id,realmIds:[a.id,b.id],conclusion,reason,proposer,months,sides,
      battles:war.battles, territoryTaken:war.territoryTaken?.slice() ?? [],
      allianceTarget:reason === 'alliance' ? this.countries.get(this.borderAlliance.target).name : undefined,
    });
  }

  expireTruces() {
    for (const [key,until] of this.truces) {
      if (until > this.elapsed) continue;
      this.truces.delete(key);
      const realmIds = key.split(':').map(Number);
      const [a,b] = realmIds.map(id => this.countries.get(id));
      if (!a.alive || !b.alive) continue;
      this.log('truce',`The truce between ${a.name} and ${b.name} expires.`,{eventId:'truce-expired',realmIds});
    }
  }

  rival(war, id) {
    return war.attacker === id ? war.defender : war.attacker;
  }

  militaryMight(country, troops = country.army) {
    return troops * technologyMultiplier(country.tech.military);
  }

  combatPower(country, troops = country.army) {
    if (!troops) return 0;
    const skill = .68 + country.leader.intelligence * .008;
    const readiness = .81 + Math.min(country.stability,100) * .003 + (this.elapsed < country.tideUntil ? country.tide * .024 : 0);
    return Math.max(.01,this.militaryMight(country,troops) * this.config.technology.baseDamage * skill * readiness);
  }

  attackChance(attacker,attackSize,defender,defenseSize) {
    if (!defenseSize) return 1;
    const attack = this.combatPower(attacker,attackSize);
    const defense = this.combatPower(defender,defenseSize)*1.05;
    return clamp(attack/(attack+defense),.09,.91);
  }

  attackerWins(attacker,attackSize,defender,defenseSize) {
    return !defenseSize || this.random() < this.attackChance(attacker,attackSize,defender,defenseSize);
  }

  updateBorderAlliance() {
    let leader, strongest = 0, second = 0;
    for (const country of this.countries.values()) {
      if (!country.alive) continue;
      const power = this.militaryMight(country);
      if (!leader || power > strongest) {
        second = strongest;
        strongest = power;
        leader = country;
      } else {
        second = Math.max(second,power);
      }
    }
    if (this.borderAlliance && this.borderAlliance.target !== leader?.id) {
      const former = this.countries.get(this.borderAlliance.target);
      const {members} = this.borderAlliance;
      this.borderAlliance = null;
      this.log('court',`The border alliance against ${former.name} dissolves as it loses its military lead.`,
        {eventId:'alliance-dissolved',countryId:former.id,rivalId:former.id,realmIds:[former.id,...members]});
    }
    if (!leader || !this.borderAlliance && strongest <= 2*second) return;

    const members = new Set(this.neighbors(leader).keys());
    const previous = this.borderAlliance?.members;
    if (!previous && members.size < 2) return;
    if (previous?.size === members.size && [...members].every(id => previous.has(id))) return;
    this.borderAlliance = {target:leader.id,members};
    if (!previous) this.log('court',`${members.size} neighboring realms form a border alliance against ${leader.name}.`,
      {eventId:'alliance-formed',countryId:leader.id,rivalId:leader.id,realmIds:[leader.id,...members]});
    else {
      const joined = [...members].filter(id => !previous.has(id));
      const left = [...previous].filter(id => !members.has(id));
      const nameList = ids => ids.map(id => this.countries.get(id).name).join(', ');
      const changes = [joined.length && `New members: ${nameList(joined)}`,left.length && `Departures: ${nameList(left)}`].filter(Boolean);
      this.log('court',`The border alliance against ${leader.name} changes. ${changes.join('. ')}.`,
        {eventId:'alliance-changed',countryId:leader.id,rivalId:leader.id,realmIds:[leader.id,...new Set([...previous,...members])],
          joined:nameList(joined),left:nameList(left)});
    }
    for (const war of [...this.wars]) {
      if (members.has(war.attacker) && members.has(war.defender)) this.endWar(war,'alliance');
    }
  }

  defendBorderAlliance() {
    const alliance = this.borderAlliance;
    if (!alliance || !this.wars.some(war => war.attacker === alliance.target && alliance.members.has(war.defender))) return;
    const target = this.countries.get(alliance.target);
    for (const id of alliance.members) {
      const ally = this.countries.get(id);
      if (id !== this.playerId && this.canOpenAiFront(ally)) this.declare(ally,target);
    }
  }

  prepareWar(war, previous = war) {
    const a = this.countries.get(war.attacker), b = this.countries.get(war.defender);
    if (this.cells[war.attackerPost].owner === a.id && this.cells[war.defenderPost].owner === b.id) return true;
    const edge = a.alive && b.alive && this.military.front(a,b,previous);
    if (!edge) {
      this.endWar(war,'frontier');
      return false;
    }
    const moved = this.cells[edge.defenderPost].name;
    const origin = this.cells[edge.attackerPost].name;
    Object.assign(war,edge,{contactAt:undefined,shortSince:undefined});
    this.log('war',`The front between ${a.name} and ${b.name} shifts to ${origin} and ${moved}.`,{
      eventId:'front-moved',warId:war.id,realmIds:[a.id,b.id],provinceId:edge.defenderPost,originName:origin,origin:edge.attackerPost,
    });
    return true;
  }

  battle(war, orders) {
    if (!this.prepareWar(war) || (war.cooldownUntil ?? 0) > this.elapsed) return;
    const a = this.countries.get(war.attacker), b = this.countries.get(war.defender);
    const military = this.military;
    const containment = military.criticalRevoltRegion(a);
    if (containment && containment === military.supply(a).byCell.get(war.attackerPost)) {
      war.contactAt = war.shortSince = undefined;
      return;
    }
    const ready = military.ready(a,b.id,war.attackerPost), defending = military.ready(b,a.id,war.defenderPost);
    const attacking = ready.filter(force => war.contactAt === undefined || force.crossing === war.contactAt);
    const size = forces => forces.reduce((sum,force) => sum + force.size,0);
    const attackSize = size(attacking), defenseSize = size(defending);
    const minimum = military.minimum(a,b,war.attackerPost);
    if (attackSize < minimum) {
      war.contactAt = undefined;
      const assigned = a.forces.reduce((sum,force) => sum + (force.enemy === b.id ? force.size : 0),0);
      if (assigned >= minimum) war.shortSince = undefined;
      else {
        war.shortSince ??= this.elapsed;
        if (this.elapsed - war.shortSince >= 6) this.endWar(war,'shortage');
      }
      return;
    }
    war.shortSince = undefined;
    if (war.contactAt === undefined) {
      if (!military.guardsReady(a,orders ?? military.plan(a,this.activeWars(a.id)))) return;
      war.contactAt = this.elapsed + Math.ceil(military.travelTimes[war.attackerPost].get(war.defenderPost));
      for (const force of attacking) force.crossing = war.contactAt;
    }
    if (this.elapsed < war.contactAt) return;

    const win = this.attackerWins(a,attackSize,b,defenseSize);
    const victor = win ? a : b, loser = win ? b : a;
    const winners = win ? attacking : defending, losers = win ? defending : attacking;
    const origin = this.cells[war.attackerPost], edge = this.cells[war.defenderPost];
    war.battles++;
    war.balance += win ? 1 : -1;
    war.cooldownUntil = this.elapsed + 2 + Math.floor(this.random()*3);
    war.contactAt = undefined;
    for (const force of attacking) force.crossing = undefined;
    // Only the detachments which reached this crossing take casualties.
    const takeCasualties = (country,forces,rate) => {
      let casualties = 0;
      for (const force of forces) {
        const lost = Math.round(force.size*rate);
        force.size -= lost;
        casualties += lost;
      }
      this.warCasualties.set(country.id,(this.warCasualties.get(country.id) ?? 0)+casualties);
      return casualties;
    };
    const winnerCasualties = defenseSize ? takeCasualties(victor,winners,.032) : 0;
    const loserCasualties = defenseSize ? takeCasualties(loser,losers,.10) : 0;
    war.losses ??= [0,0];
    war.losses[0] += win ? winnerCasualties : loserCasualties;
    war.losses[1] += win ? loserCasualties : winnerCasualties;
    const territoryChanges = [];
    if (win) {
      for (const force of winners) force.at = edge.id;
      territoryChanges.push(this.transferProvince(edge,victor.id));
      (war.territoryChanges ??= []).push(...territoryChanges);
      (war.territoryTaken ??= []).push(edge.name);
      edge.population *= .984;
    }
    const lostRealm = win && loser.cells.length === 1;
    const result = win ? 'and takes the province' : 'and holds the province';
    this.log('battle',`${victor.name} defeats ${loser.name} at ${edge.name} ${result}.`,{
      warId:war.id,origin:origin.id,destination:edge.id,winner:victor.id,loser:loser.id,territoryChanges,
      realmIds:[a.id,b.id],attacker:a.id,defender:b.id,attackSize,defenseSize,winnerCasualties,loserCasualties,
      eliminated:lostRealm ? loser.capitalCell : null,
    });
    const decisive = Math.abs(war.balance) >= 5;
    if (win) {
      this.refreshTerritory();
      for (const active of [...this.wars]) this.prepareWar(active,active === war ? {attackerPost:edge.id,defenderPost:edge.id} : active);
    }
    if (!lostRealm && (war.battles >= 9 || decisive)) this.endWar(war,'battles');
  }

  revolt(country) {
    if (!this.canRevolt(country)) return false;
    country.lastRevolt = this.elapsed;
    const edge = country.cells.filter(cell => cell.id !== country.capitalCell &&
      (cell.edges.some(edge => edge.neighbor < 0) || cell.near.some(id => this.cells[id].owner !== country.id)));
    const origin = randomItem(edge,this.random) ?? country.cells.find(cell => cell.id !== country.capitalCell);
    const split = [origin], seen = new Set([origin.id]);
    const limit = Math.min(15,Math.max(1,Math.floor(country.cells.length * .12)));
    for (let i = 0; i < split.length && split.length < limit; i++) {
      for (const id of split[i].near) {
        const cell = this.cells[id];
        if (cell.owner !== country.id || id === country.capitalCell || seen.has(id)) continue;
        seen.add(id);
        split.push(cell);
        if (split.length >= limit) break;
      }
    }
    const months = 6 + Math.floor(this.random()*7);
    const critical = this.military.cutsSupply(country,origin.id,seen);
    const revolt = {origin:origin.id,provinces:seen,deadline:this.elapsed+months,critical,orderId:-country.id};
    this.revolts.set(country.id,revolt);
    this.log('revolt',`A revolt begins at ${origin.name} in ${country.name}. The rebels have ${months} months to secure independence.`,
      {eventId:'revolt-started',countryId:country.id,provinceId:origin.id,deadline:revolt.deadline,critical});
    this.military.deploy(country);
    return true;
  }

  clearRevolt(country,revolt) {
    this.revolts.delete(country.id);
    for (const force of country.forces) {
      if (force.enemy === revolt.orderId) force.enemy = 0;
    }
  }

  refreshRevolts() {
    for (const [id,revolt] of this.revolts) {
      const country = this.countries.get(id);
      const origin = this.cells[revolt.origin];
      if (origin.owner !== id) {
        this.clearRevolt(country,revolt);
        this.log('revolt',`The revolt at ${origin.name} ends after the province changes hands.`,
          {eventId:'revolt-displaced',countryId:id,realmIds:[id,origin.owner],provinceId:origin.id});
        continue;
      }
      const connected = new Set([origin.id]);
      for (const province of connected) {
        for (const neighbor of this.cells[province].near) {
          if (revolt.provinces.has(neighbor) && this.cells[neighbor].owner === id) connected.add(neighbor);
        }
      }
      revolt.provinces = connected;
      revolt.critical = this.military.cutsSupply(country,origin.id,connected);
    }
  }

  rebelArmy(country,revolt) {
    return this.military.revoltStrength([...revolt.provinces].map(id => this.cells[id]),country.stability);
  }

  resolveRevolts() {
    for (const [id,revolt] of this.revolts) {
      const country = this.countries.get(id);
      const due = this.elapsed >= revolt.deadline;
      const defenseSize = this.rebelArmy(country,revolt);
      if (defenseSize < minimumRebelArmy) {
        if (due) {
          this.clearRevolt(country,revolt);
          this.log('revolt',`The revolt at ${this.cells[revolt.origin].name} disperses with ${defenseSize} rebels. Independence requires ${minimumRebelArmy}.`,
            {eventId:'revolt-dispersed',countryId:id,provinceId:revolt.origin,defenseSize});
        }
        continue;
      }
      const troops = this.military.ready(country,revolt.orderId,revolt.origin);
      const attackSize = troops.reduce((sum,force) => sum+force.size,0);
      if (!due && attackSize < defenseSize) continue;
      if (attackSize) {
        const contained = this.attackerWins(country,attackSize,country,defenseSize);
        for (const force of troops) force.size -= Math.round(force.size*(contained ? .032 : .10));
        const text = contained ? `${country.name} contains the revolt` : `The rebels defeat ${country.name}'s army`;
        this.log('revolt',`${text} at ${this.cells[revolt.origin].name}.`,
          {eventId:'revolt-battle',countryId:id,provinceId:revolt.origin,attackSize,defenseSize,contained});
        if (contained) {
          this.clearRevolt(country,revolt);
          continue;
        }
      }
      this.foundRevolt(country,revolt);
    }
  }

  foundRevolt(country,revolt) {
    const origin = this.cells[revolt.origin];
    const split = [...revolt.provinces].map(id => this.cells[id]);
    const leader = this.foundingLeader(split);
    const records = this.availableFoundings(split);
    const rebel = this.createCountry(origin,records[0]?.record,country,leader);
    const defects = force => force.enemy !== revolt.orderId && revolt.provinces.has(force.at) && force.to === undefined;
    rebel.forces = country.forces.filter(defects).map(force => ({...force,enemy:0,crossing:undefined}));
    country.forces = country.forces.filter(force => !defects(force));
    this.clearRevolt(country,revolt);
    const territoryChanges = split.map(cell => this.transferProvince(cell,rebel.id));
    this.registerFounding(rebel,records,country,territoryChanges);
    this.refreshTerritory();
    for (const war of this.activeWars(country.id)) this.prepareWar(war);
    this.financeFounding(rebel);
    this.truces.set(this.truceKey(country.id,rebel.id),this.elapsed + 7);
    this.spawns.push(rebel.id);
  }

  canRevolt(country) {
    return country.cells.length >= 4 && !this.revolts.has(country.id) &&
      (country.stability <= 0 || this.elapsed-country.lastRevolt >= 12);
  }

  monthlyRevoltRisk(country) {
    return this.canRevolt(country) ? revoltChance(country.stability) : 0;
  }

  eventTargets(event, historical) {
    let eligible = this.ranking;
    if (event.effect === 'maimed' || event.effect === 'tide') eligible = eligible.filter(c => this.activeWar(c.id));
    if (event.effect === 'revolt') eligible = eligible.filter(c => this.canRevolt(c) && c.stability < 67);
    if (historical && event.country) return eligible.filter(c => c.key === event.country && !c.recordEnded);
    if (historical) {
      const [x,y] = equalEarth(event.lon,event.lat);
      return eligible.filter(c => c.cells.some(cell => Math.hypot(cell.x - x,cell.y - y) <= (event.radius ?? 20)));
    }
    const multiple = event.scope === 'severalCountries' || event.scope === 'severalLeaders';
    const picks = [];
    const count = multiple ? Math.max(2,event.count ?? 2) : 1;
    while (picks.length < count && eligible.length) {
      picks.push(eligible.splice(Math.floor(this.random() * eligible.length),1)[0]);
    }
    return picks;
  }

  applyEvent(event, historical = false) {
    const countries = this.eventTargets(event,historical);
    if (!countries.length) return false;
    const leaderEvent = ['death','maimed','charm'].includes(event.effect);
    const names = countries.map(c => leaderEvent ? c.leader.name : c.name);
    for (const country of countries) {
      const amount = event.amount ?? 10;
      switch (event.effect) {
        case 'death': this.succession(country,true); break;
        case 'maimed': country.leader.intelligence = clamp(country.leader.intelligence - amount,0,100); break;
        case 'charm': country.leader.charm = clamp(country.leader.charm + amount,0,100); break;
        case 'technology': this.advance(country,event.field,amount); break;
        case 'epidemic':
          for (const cell of country.cells) cell.population = Math.max(20, cell.population * clamp(event.factor ?? .9,.01,1));
          this.refreshPopulation(country);
          break;
        case 'tide':
          country.tide = amount;
          country.tideUntil = this.elapsed + (event.months ?? 8);
          break;
        case 'revolt': this.revolt(country); break;
        case 'happiness': country.happiness = clamp(country.happiness + amount,0,100); break;
        case 'stability': country.stability = clamp(country.stability + amount,0,stabilityLimit); break;
        case 'treasury': country.treasury = Math.max(0,country.treasury + country.population * amount); break;
      }
    }
    this.log(historical ? 'history' : 'event', `${event.title} · ${names.join(', ')}`, {
      eventId:event.id, eventTitle:event.title, effect:event.effect, field:event.field,amount:event.amount ?? 10,
      realmIds:countries.map(c => c.id), leaders:leaderEvent ? names : undefined,
    });
    return true;
  }

  runEvents() {
    if (this.map.kind === 'earth') {
      for (const event of this.config.historical) {
        if (event.year === this.year && event.month === this.month + 1) this.applyEvent(event,true);
      }
    }
    if (this.spawns.length || this.random() >= this.config.monthlyChance) return;
    const events = this.config.random.filter(event => event.weight > 0 &&
      (event.effect !== 'tide' && event.effect !== 'maimed' || this.wars.length));
    let draw = this.random() * events.reduce((sum,event) => sum + event.weight,0);
    for (const event of events) {
      draw -= event.weight;
      if (draw < 0) {
        this.applyEvent(event);
        return;
      }
    }
  }

  updateHistoricalCountry(country) {
    if (!country.period || periodContains(country.period,this.year)) return;
    const previousName = country.name, previousCapital = country.capital;
    const replacement = this.historicalCountries().find(row => row.id === country.key &&
      !this.identityIsHeld(this.usedCountryNames.get(row.name.toLowerCase()),country.id));
    if (replacement) {
      const seat = this.foundingSeats(replacement).find(cell => cell.owner === country.id);
      this.assignHistoricalName(country,replacement,seat);
    } else {
      // A catalogue boundary is not the fall of a state. Keep its title and
      // identity, but do not import rulers or events from a later restoration.
      country.period = undefined;
      country.recordEnded = true;
      if (!country.renamed) {
        // Older campaigns spent two draws on a replacement name here.
        // Keep subsequent battles and successions on the same seeded stream.
        this.random();
        this.random();
      }
    }
    if (country.name !== previousName) this.log('rename',`Chronicles now refer to ${previousName} as ${country.name}.`,
      {countryId:country.id,previousName,newName:country.name});
    if (country.capital !== previousCapital) this.log('realm',`${country.name} moves its court to ${country.capital}.`,
      {eventId:'capital-moved',countryId:country.id,provinceId:country.capitalCell});
    this.recordCourtShift(country);
    this.revision++;
  }

  assessWinner() {
    const {condition,years,dominance} = this.options;
    if (condition === 'years' && this.elapsed < years * 12) return this.winner;
    const first = this.ranking[0];
    if (!first) return null;
    const share = first.cells.length === this.cells.length ? 100 : first.landArea / this.map.landArea * 100;
    if ((condition === 'years' && this.elapsed >= years * 12) ||
        (condition === 'conquest' && first.cells.length === this.cells.length) ||
        (condition === 'dominance' && share + 1e-10 >= dominance)) {
      this.winner = {id:first.id, name:first.name, share, condition, year:this.year, month:this.month};
      this.log('victory', `${first.name} wins the campaign with ${share.toFixed(2)}% of all land.`,
        {campaign:true,countryId:first.id,share});
    }
    return this.winner;
  }

  start() {
    if (this.spawns.length || this.started) return;
    this.started = true;
    this.strategy.observe(this.ranking);
    this.log('realm', `${this.ranking.length} realms begin the campaign.`, {campaign:true,eventId:'campaign-start'});
    if (this.assessWinner()) return;
    this.runEvents();
    this.updateBorderAlliance();
    this.assessWinner();
  }

  tick() {
    if (!this.started || this.winner || this.spawns.length) return false;
    this.elapsed++;
    this.year = this.startYear + Math.floor(this.elapsed / 12);
    this.month = this.elapsed % 12;
    this.expireTruces();
    if (!this.month) {
      for (const cell of this.cells) if (this.provinceRecords.has(cell.id)) this.dateProvince(cell);
    }
    const ranked = this.ranking;
    const populations = ranked.map(country => country.population);
    this.warCasualties.clear();
    const finishHappiness = () => ranked.forEach((country,index) => this.updateHappiness(country,populations[index]));
    const funding = new Map();
    for (const country of ranked) {
      if (!this.month) this.updateHistoricalCountry(country);
      if (this.elapsed >= country.leader.deathAt) this.succession(country,false);
      this.updateStability(country);
      if (country.cells.length >= 4 && country.stability < 100 &&
          this.random() < this.monthlyRevoltRisk(country)) this.revolt(country);
      funding.set(country.id,this.economyFunding(country));
    }
    const net = this.distributeTribute(funding);
    for (const country of ranked) this.updateEconomy(country,net.get(country.id));
    this.updateBorderAlliance();
    for (const country of ranked) this.seekPeace(country,ranked);
    for (const war of [...this.wars]) this.prepareWar(war);
    const belligerents = new Set(this.wars.flatMap(war => [war.attacker,war.defender]));
    const deployments = new Map();
    for (const country of ranked) {
      if (belligerents.has(country.id) || this.revolts.has(country.id) || country.forces.some(force => force.to !== undefined)) {
        const orders = this.military.deploy(country);
        this.military.march(country,orders);
        deployments.set(country.id,orders);
      }
    }
    this.resolveRevolts();
    for (const war of [...this.wars]) {
      if (!this.wars.includes(war)) continue;
      const before = war.battles;
      this.battle(war,deployments.get(war.attacker));
      if (war.battles !== before && this.options.condition !== 'years' && this.assessWinner()) {
        finishHappiness();
        this.updateBorderAlliance();
        return true;
      }
    }
    finishHappiness();
    this.runEvents();
    if (this.unclaimed) {
      let changed = false;
      const settlers = this.ranking;
      for (const country of settlers) {
        if (country.id === this.playerId || this.activeWar(country.id) || this.elapsed < country.settlementAfter) continue;
        const claim = this.strategy.claim(country,settlers);
        if (!claim) continue;
        const posture = country.posture;
        if (claim.expand) country.posture = 'expand';
        try {
          if (this.settle(country,claim.cell,false)) changed = true;
        } finally {
          country.posture = posture;
        }
      }
      if (changed) {
        this.refreshTerritory();
        if (this.options.condition !== 'years' && this.assessWinner()) {
          this.updateBorderAlliance();
          return true;
        }
      }
    }
    this.updateBorderAlliance();
    const standings = this.ranking;
    if (!this.spawns.length) {
      for (const attacker of standings) {
        if (attacker.posture === 'defend' || !this.canOpenAiFront(attacker)) continue;
        if (attacker.id !== this.playerId) {
          const target = this.strategy.intent(attacker,standings);
          if (target) this.declare(attacker,target);
          continue;
        }
        // A player keeps the original Balanced and Expansion settings.
        const aggression = attacker.posture === 'expand' ? 1.9 : 1;
        const odds = aggression * (.0015 + .049 * (attacker.leader.warmongering / 100) ** 2);
        if (this.random() >= odds) continue;
        const adjacent = [...this.neighbors(attacker).keys()].map(id => this.countries.get(id));
        const targets = adjacent.filter(country => this.canDeclare(attacker,country));
        if (!targets.length) continue;
        const might = this.militaryMight(attacker);
        const weaker = targets.filter(country => this.militaryMight(country) < might * 1.8);
        this.declare(attacker,randomItem(weaker.length ? weaker : targets,this.random));
      }
      this.defendBorderAlliance();
    }
    if (!this.month) {
      this.strategy.observe(standings);
      if (!this.spawns.length) this.seekVassals(standings);
    }
    for (const [key,until] of this.vassalOffers) if (until <= this.elapsed) this.vassalOffers.delete(key);
    this.assessWinner();
    return true;
  }
}
