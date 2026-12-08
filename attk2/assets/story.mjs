import {seededRandom} from './geography.mjs';
import {monthNames} from './simulation.mjs';

const storyEraFields = ['name','room','light','message','records','news','soldiers','travel','atmosphere','gathering','venue'];
const domesticRoles = ['keeper','envoy','marshal','chancellor','rival'];
const startingMoods = ['ambitious','cautious','proud','pragmatic'];
const rulerMoods = [...startingMoods,'suspicious','ruthless'];
const storySeasons = ['winter','spring','summer','autumn','tropical','unknown'];
const courtConflictStages = ['opening','pressure','decision','aftermath'];
const storyPlaceholder = /\{\{([a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)*)\}\}/g;
const storyPlaceholders = new Set([
  'realm','ruler','other','otherRuler','capital','place','keeper','envoy','formerKeeper','affectedRuler',
  ...storyEraFields.map(key => `era.${key}`),
  'details.previousLeader','details.previousName','details.newName','details.originName','details.leader',
  'details.field','details.eventTitle','details.joined','details.left','details.allianceTarget','details.battles','details.months',
  'side.ruler','side.name','side.otherWars','attacker.ruler','defender.ruler','proposingRuler','acceptingRuler',
  'declaration','reflection','shift','fallen','ending','decision',
  'allianceTarget','provinceNames','reasons','aftermath','rebelTroops','rising',
  'lostTroops','change','question','eventTitle','stabilityChange','defeat','dispatch','official','personal',
  ...domesticRoles,'foreignEnvoy','provocation','rulerVoice','battleAftermath','stakes','fallout',
  'formerMarshal','newMarshal','formerChancellor','grudgePlace','formerEra',
  'family','trade','previousRuler','oldMarshal','foreignCourt',
  'front','frontRoad','otherSeat','chapterTopic','researchWork',
  'fieldCommander','formerForeignRuler','newRoleHolder','expiry','oldCapital','supplyLosses','supplyLimit',
  'supplyPeriod','attackStrength','defenseStrength',
]);

const narrativeNumber = new Intl.NumberFormat('en-US');
const narrativeList = new Intl.ListFormat('en-US');
const countText = value => narrativeNumber.format(value);
const timeOf = ({year,month}) => year * 12 + month;
const storyDateInProse = (time, previous) => {
  const months = time - previous;
  if (months < 24 || !Number.isFinite(months)) return '';
  const years = Math.floor(months / 12), remainder = months % 12;
  const elapsed = countText(years) + ' years' + (remainder ? ' and ' + remainder + (remainder === 1 ? ' month' : ' months') : '');
  return 'The account resumes ' + elapsed + ' after ' + dateOf(previous) + '.';
};
function dateOf(time) {
  const year = Math.floor(time / 12);
  return `${monthNames[time - year * 12]} ${year > 0 ? `${year} CE` : `${1 - year} BCE`}`;
}
const capitalize = text => text ? text[0].toUpperCase() + text.slice(1) : '';
const minorTitleWords = new Set(['a','an','and','as','at','by','for','from','in','of','on','or','the','to','under','with']);
function chapterTitleCase(title) {
  return title.replace(/\p{L}+[\p{L}\p{M}’'-]*/gu,(word,offset) =>
    offset === 0 || !minorTitleWords.has(word.toLowerCase()) ? capitalize(word) : word.toLowerCase());
}

function storyPath(value, path) {
  return path.split('.').reduce((node, key) => node != null && Object.hasOwn(node,key) ? node[key] : undefined, value);
}

function storyError(path, message) {
  throw new Error(`story.yaml · ${path} · ${message}`);
}

function renderStoryText(story, path, facts) {
  const render = (template, location) => {
    if (Array.isArray(template)) return template.map((row,index) => render(row,`${location}[${index + 1}]`));
    if (typeof template !== 'string') storyError(location,'Expected narration text.');
    return template.replace(storyPlaceholder,(_,key,offset) => {
      const value = storyPath(facts,key);
      if (value == null) storyError(location,`Missing event value for {{${key}}}.`);
      const prose = String(value);
      const startsSentence = offset === 0 || /[.!?][”’"]?\s+[“"]?$/.test(template.slice(0,offset));
      return startsSentence && prose.startsWith('the ') ? capitalize(prose) : prose;
    }).replace(/ {2,}/g,' ').trim();
  };
  return render(storyPath(story,path),path);
}

const storySubjects = ['founding','succession','territory','war','battle','truce','diplomacy','revolt',
  'illness','prosperity','knowledge','court','ending'];
const worldEffects = ['death','maimed','charm','epidemic','technology','revolt','stability','tide','happiness','treasury'];
const storyTemplateLists = [
  'scenes.realm-fallen.player','scenes.victory.player',
  'scenes.victory.otherWinner','styles.court.openings','styles.witness.openings',
  'scenes.battle.recurring.openings','scenes.battle.recurring.replies',
  'scenes.war-declared.sparks.outgoing','scenes.war-declared.sparks.incoming',
  'book.epitaph.public','book.interludes.incoming','book.interludes.outgoing',
];
const storyVariantGroups = ['campaign-start','war-declared','front-moved','war-ended-fall','battle','diplomacy',
  'war-ended','truce-expired','revolt','civil'];
const storyPhraseGroups = {
  'war-ended-fall.phrases': ['ending'],
  'diplomacy.decisions': ['swearAllegiance','receiveAllegiance','vassalage-refused','tributeEnds','tributeStops',
    'peaceRejectedByOther','peaceRejectedByRuler','allianceAgainstRealm','joinAlliance','alliance-dissolved','alliance-changed','joined','left'],
  'war-ended.decisions': ['negotiated','alliance','frontier','shortage','battles'],
  'revolt.outcomes': ['revolt-started','revolt-displaced','revolt-dispersed','contained','rebelVictory','independence','secession','moreTerritory'],
  'civil.changes': ['rename','capital-moved','settle','supply-loss'],
  'world-event.phrases': ['stabilityFell','stabilityRose'],
  'realm-fallen.phrases': ['conquered','lostLastProvince'],
  'continuity.phrases': ['keepSecret'],
  'continuity.plots': ['censure','restored','dismissed','levyGranted','contractsEnd','contractsCollapse',
    'grudgeBegins','grudgeRevolt','grudgePeace'],
  'campaign-start.rulerMoods': rulerMoods,
};
const rotatingPhrases = {
  'succession.phrases': ['suddenDeath','death','defending','petitions','handover'],
  'war-declared.phrases': ['oathRecalled','tiesAcrossBorder'],
  'war-declared.rulerMoods': rulerMoods,
  'battle.aftermath': ['win','loss'],
  'war-ended.motives': ['revolt','otherWar','otherWars','disadvantage','advantage','stalemate',
    'territoryAhead','territoryBehind','costAhead','costBehind','groundAtCost','fewerLossesLessLand'],
  'civil.questions': ['rename','capital-moved','settle','supply-loss'],
  'continuity.bridges': ['era','reign','war'],
  'continuity.plots': ['renewedWar'],
  'diplomacy.pressure': ['tribute','refusal','alliance'],
  'diplomacy.fallout': ['tribute','refusal','alliance'],
  'revolt.fallout': ['revolt-started','revolt-displaced','revolt-dispersed','contained','rebelVictory','independence','secession'],
};

export function validateStoryCatalog(story) {
  if (story?.version !== 1) storyError('version','Expected version 1.');
  const plain = (value,path) => {
    if (typeof value !== 'string' || !value.trim()) storyError(path,'Expected a nonempty string.');
  };
  const template = (value,path) => {
    plain(value,path);
    const unmatched = value.replace(storyPlaceholder,(_,key) => {
      if (!storyPlaceholders.has(key)) storyError(path,`Unknown placeholder {{${key}}}.`);
      return '';
    });
    if (unmatched.includes('{{') || unmatched.includes('}}')) storyError(path,'Malformed placeholder.');
  };
  const list = (value,path,check) => {
    if (!Array.isArray(value) || !value.length) storyError(path,'Expected a nonempty list.');
    value.forEach((row,index) => check(row,`${path}[${index + 1}]`));
  };
  const templates = (value,path) => list(value,path,template);
  const alternatives = (value,path,check = template) => {
    list(value,path,check);
    if (value.length < 2 || new Set(value.map(item => JSON.stringify(item))).size !== value.length) {
      storyError(path,'Provide at least two distinct alternatives.');
    }
  };

  let previousYear = -Infinity;
  list(story.eras,'eras',(era,path) => {
    const year = era?.fromYear;
    if (path === 'eras[1]' ? year !== null : !Number.isInteger(year) || year <= previousYear) {
      storyError(path,'Use a null starting boundary, then strictly increasing start years.');
    }
    previousYear = year ?? -Infinity;
    for (const key of storyEraFields) plain(era[key],`${path}.${key}`);
    for (const key of ['epigraph','epigraphSource','trade']) template(era[key],`${path}.${key}`);
  });
  for (const key of ['firstNames','familyNames','envoyNames','fieldNames','laterNames','laterHouses']) list(story.cast?.[key],`cast.${key}`,plain);
  for (const [culture,cast] of Object.entries(story.cast.cultures ?? {})) {
    for (const key of ['rulers','envoys']) list(cast[key],`cast.cultures.${culture}.${key}`,plain);
    for (const [name,number] of Object.entries(cast.regnal ?? {})) {
      if (!cast.rulers.includes(name) || !Number.isInteger(number) || number < 0) {
        storyError(`cast.cultures.${culture}.regnal.${name}`,'Expected a nonnegative starting regnal number.');
      }
    }
  }
  if ([story.cast.firstNames,story.cast.familyNames].some(names => new Set(names.map(nameKey)).size < domesticRoles.length + 2)) {
    storyError('cast','Provide distinct first names and house names for the court, successor, and household.');
  }
  for (const group of storyVariantGroups) {
    const path = `scenes.${group}.variants`;
    if (group === 'campaign-start') list(storyPath(story,path),path,templates);
    else alternatives(storyPath(story,path),path,templates);
  }
  story.scenes['war-declared'].variants.forEach((paragraphs,index) => {
    for (const key of ['provocation','declaration','reflection']) {
      if (!paragraphs.some(paragraph => paragraph.includes(`{{${key}}}`))) {
        storyError(`scenes.war-declared.variants[${index + 1}]`,`Missing {{${key}}}.`);
      }
    }
  });
  for (const [group,keys] of Object.entries(storyPhraseGroups)) {
    for (const key of keys) {
      const path = `scenes.${group}.${key}`;
      template(storyPath(story,path),path);
    }
  }
  for (const [group,keys] of Object.entries(rotatingPhrases)) {
    for (const key of keys) {
      const path = `scenes.${group}.${key}`;
      alternatives(storyPath(story,path),path);
    }
  }
  for (const path of storyTemplateLists) templates(storyPath(story,path),path);
  for (const key of ['capital','relief','supply','supplyLater']) templates(story.book?.disasters?.[key],`book.disasters.${key}`);
  alternatives(story.book?.disasters?.laterCapitals,'book.disasters.laterCapitals',templates);
  template(story.book?.disasters?.battleMath,'book.disasters.battleMath');
  for (const key of ['letters','epitaphs','accessions','offices']) alternatives(story.book?.later?.[key],`book.later.${key}`);
  for (const key of ['courtConflicts','courtAftershocks']) {
    list(story.book[key],`book.${key}`,(arc,path) => {
      plain(arc.title,`${path}.title`);
      for (const stage of courtConflictStages) template(arc[stage],`${path}.${stage}`);
      if (arc.aftermathAfter != null && (!Number.isInteger(arc.aftermathAfter) || arc.aftermathAfter < 1)) {
        storyError(`${path}.aftermathAfter`,'Expected a positive number of months.');
      }
    });
  }
  for (const group of ['battles','epigraphs']) {
    alternatives(story.book?.later?.[group],`book.later.${group}`,(pair,path) => {
      templates(pair,path);
      if (pair.length !== 2) storyError(path,'Provide two passages.');
    });
  }
  for (const key of ['military','farming','economy']) {
    alternatives(story.book?.later?.research?.[key],`book.later.research.${key}`);
  }
  alternatives(story.book?.epigraphs,'book.epigraphs');
  alternatives(story.book?.epigraphSources,'book.epigraphSources');
  alternatives(story.book?.truceDeadlines,'book.truceDeadlines');
  alternatives(story.book?.closedFrontEpigraphs,'book.closedFrontEpigraphs',(epigraph,path) => {
    template(epigraph?.title,`${path}.title`);
    template(epigraph?.words,`${path}.words`);
    template(epigraph?.source,`${path}.source`);
  });
  if (story.book.epigraphs.length !== story.book.epigraphSources.length) storyError('book.epigraphSources','Pair each epigraph with a source.');
  for (const [key,value] of Object.entries(story.places?.aliases ?? {})) plain(value,`places.aliases.${key}`);
  for (const [key,value] of Object.entries(story.places?.spellings ?? {})) plain(value,`places.spellings.${key}`);
  for (const [key,value] of Object.entries(story.factions ?? {})) {
    if (typeof value?.needs_the !== 'boolean') storyError(`factions.${key}`,'Set needs_the to true or false.');
    if (value.display != null) plain(value.display,`factions.${key}.display`);
    if (value.culture != null && !story.cast.cultures?.[value.culture]) storyError(`factions.${key}.culture`,'Unknown cast culture.');
  }
  for (const [index,theater] of (story.places?.theaters ?? []).entries()) {
    plain(theater.front,`places.theaters[${index + 1}].front`);
    plain(theater.road,`places.theaters[${index + 1}].road`);
    if (!Array.isArray(theater.bounds) || theater.bounds.length !== 4 || !theater.bounds.every(Number.isFinite)) {
      storyError('places.theaters','Expected four coordinate bounds.');
    }
    if (theater.provinces != null) list(theater.provinces,`places.theaters[${index + 1}].provinces`,plain);
  }
  if (story.places?.strategicCrossings != null) list(story.places.strategicCrossings,'places.strategicCrossings',plain);
  alternatives(story.book?.interludes?.oath,'book.interludes.oath');
  for (const key of ['followups','postscripts']) alternatives(story.book?.interludes?.[key],`book.interludes.${key}`);
  alternatives(story.book?.bonds?.foreignTurnover,'book.bonds.foreignTurnover');
  for (const [group,keys] of Object.entries({
    titles:['opening'],
    'epitaph.streets':rulerMoods,
    bonds:['marshal','censure','restored','dismissed','family','descendants','familyLoss','familyCredit','familyPaid','familyReceipt',
      'creditOffered','creditExposed','creditSettled','marshalChallenged','marshalWitness','marshalAnswer',
      'marshalPledge','marshalInquiry','marshalLimit','marshalAudit','marshalNewOrder','marshalResolves','olderCourt',
      'retirement','familyEnding'],
    interludes:['heading'],
    weather:storySeasons,
  })) {
    for (const key of keys) template(storyPath(story,`book.${group}.${key}`),`book.${group}.${key}`);
  }
  for (const key of ['scandalHearing','scandalHearingUnlinked','scandalVerdict','scandalSuccession','scandalFall']) {
    template(story.scenes.continuity.plots[key],`scenes.continuity.plots.${key}`);
  }
  for (const key of ['recovered','italianRoad','steppe','majorDefeat','newCapital','newName','revoltReturns','lastSupply']) {
    template(story.scenes.continuity.plots[key],`scenes.continuity.plots.${key}`);
  }
  for (const path of ['scenes.civil.research','scenes.realm-fallen.opponent','scenes.world-event.fallback',
    ...worldEffects.map(effect => `scenes.world-event.effects.${effect}`)]) {
    alternatives(storyPath(story,path),path,templates);
  }
  for (const style of ['court','witness']) {
    for (const key of ['heading','reflection']) template(story.styles?.[style]?.[key],`styles.${style}.${key}`);
    for (const subject of storySubjects) alternatives(story.styles?.subjects?.[subject]?.[style],`styles.subjects.${subject}.${style}`);
  }
  return story;
}

export const storyEraAt = (year, story) => story.eras.findLast(era => era.fromYear === null || year >= era.fromYear);

function nameKey(name) {
  return name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/(.)\1+/g,'$1');
}

function availableName(names, start, taken) {
  for (let step = 0; step < names.length; step++) {
    const name = names[(start + step) % names.length];
    if (!taken.has(nameKey(name))) return name;
  }
  return null;
}

function regnalNumber(number) {
  const numerals = [['X',10],['IX',9],['V',5],['IV',4],['I',1]];
  let text = '';
  for (const [letter,value] of numerals) {
    text += letter.repeat(Math.floor(number / value));
    number %= value;
  }
  return text;
}

function storyName(seed, {firstNames,familyNames}, givenNames, surnames, usedNames = new Set(), earlierGiven = new Set()) {
  const random = seededRandom(`novel:${seed}`);
  const offset = Math.floor(random() * firstNames.length * familyNames.length);
  const family = availableName(familyNames,Math.floor(offset / firstNames.length),surnames);
  const reusable = new Set(earlierGiven);
  for (const given of givenNames) reusable.add(given);
  let given = availableName(firstNames,offset % firstNames.length,reusable);
  if (!given && family) {
    const unavailable = new Set(givenNames);
    for (const name of firstNames) if (usedNames.has(nameKey(`${name} ${family}`))) unavailable.add(nameKey(name));
    given = availableName(firstNames,offset % firstNames.length,unavailable);
  }
  if (!given && family) {
    given = availableName(firstNames.flatMap(first => firstNames.map(second => `${first}-${second}`)),
      offset,new Set([...givenNames,...earlierGiven]));
  }
  if (!given || !family) storyError('cast','No distinct court name is available.');
  givenNames.add(nameKey(given));
  earlierGiven.add(nameKey(given));
  surnames.add(nameKey(family));
  const name = `${given} ${family}`;
  usedNames.add(nameKey(name));
  return name;
}

function storyCast(seed, reign, names, givenNames, surnames, usedNames, earlierGiven) {
  const cast = {};
  for (const role of domesticRoles) {
    cast[role] = storyName(`${seed}:${reign}:${role}`,names,givenNames,surnames,usedNames,earlierGiven);
  }
  return cast;
}

function factionName(story, name, alias = name) {
  if (!alias || /^the\s/i.test(alias)) return alias;
  const proceduralArticle = alias !== name && /^(?:Court|March|House) of /u.test(alias);
  const needsArticle = story.factions?.[name]?.needs_the ?? (proceduralArticle ||
    /^(?:Kingdom|Duchy|County|Principality|Sultanate|Khanate|Republic|Emirate) of | (?:Empire|Caliphate|Khanate|Sultanate|Dynasty|Republic|Confederation|Kingdom|Emirate)$/u.test(alias));
  return needsArticle ? 'the ' + alias : alias;
}

function storyPlaceName(aliases, name) {
  return Object.hasOwn(aliases,name) ? aliases[name] : name;
}

function replaceStoryNames(text, names) {
  const keys = Object.keys(names).sort((a,b) => b.length - a.length);
  if (!keys.length) return text;
  const patterns = keys.map(key => key.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'));
  return text.replace(new RegExp('(?<![\\p{L}\\p{N}])(?:' + patterns.join('|') + ')(?![\\p{L}\\p{N}])','gu'),name => names[name]);
}

function narrativeLocation(story, snapshot) {
  const {entry,longitude,theaterLatitude} = snapshot;
  const aliases = {...story.places?.spellings,...(entry.year < 1850 ? story.places?.aliases : {})};
  const useName = name => storyPlaceName(aliases,name);
  const {details} = entry;
  const storyDetails = {...details};
  if (details.originName) storyDetails.originName = useName(details.originName);
  if (details.territoryTaken) storyDetails.territoryTaken = details.territoryTaken.map(useName);
  if (details.territoryChanges) storyDetails.territoryChanges = details.territoryChanges.map(move => ({...move,name:useName(move.name)}));
  const place = useName(snapshot.place), capital = useName(snapshot.capital);
  const theaters = story.places?.theaters ?? [];
  const theater = theaters.find(row => row.provinces?.includes(snapshot.place)) ??
    theaters.find(({bounds:[west,south,east,north]}) =>
    longitude >= west && longitude < east && theaterLatitude >= south && theaterLatitude < north);
  const strategicCrossing = story.places?.strategicCrossings?.some(name => name === details.originName || name === snapshot.place);
  const front = theater?.front ?? place ?? 'the frontier';
  const frontRoad = theater?.road ?? (place ? `the road to ${place}` : 'the frontier road');
  return {aliases,details:storyDetails,place,capital,front,frontRoad,theater,strategicCrossing,narrativeEntry:replaceStoryNames(entry.text,aliases),
    otherSeat:useName(snapshot.otherCapital) ?? front};
}

function successionScenes(story, facts) {
  const keys = [facts.details.sudden ? 'suddenDeath' : 'death',facts.details.defending ? 'defending' : 'petitions','handover'];
  const opening = spareStoryLine(story,`scenes.succession.phrases.${keys[0]}`,facts) ||
    `The death of ${facts.details.previousLeader} brought ${facts.ruler} to the oath at ${facts.capital}.`;
  const handover = facts.reign <= 3
    ? keys.slice(1).map(key => spareStoryLine(story,`scenes.succession.phrases.${key}`,facts))
    : [spareStoryLine(story,'book.later.accessions',facts)];
  const office = spareStoryLine(story,'book.later.offices',facts) ||
    `The warrant at ${facts.capital} made ${facts.marshal} marshal under ${facts.ruler}.`;
  return [opening,...handover,office].filter(Boolean);
}

function warDeclaration(facts) {
  const {id, realm, other, details, place} = facts;
  const [attacker,defender] = details.attacker === id ? [realm,other] : [other,realm];
  const target = place ? ` at ${place}` : '';
  const turn = facts.nextVariant(`declaration.${attacker}:${defender}:${place}`);
  const recurrence = turn > 1 ? ` for the ${countText(turn)}${ordinalEnding(turn)} time` : '';
  const oath = details.brokenOath ? ', breaking their oath' : '';
  return turn === 0 ? `${capitalize(attacker)} declared war${target} against ${defender}${oath}.` :
    `War with ${defender} reopened${recurrence}${target} at ${attacker}’s urging${oath}.`;
}

function ordinalEnding(number) {
  if (number % 100 >= 11 && number % 100 <= 13) return 'th';
  return ({1:'st',2:'nd',3:'rd'})[number % 10] ?? 'th';
}

function warScenes(story, facts, index) {
  const {id, details} = facts;
  const direction = details.attacker === id ? 'outgoing' : 'incoming';
  const declaration = warDeclaration(facts);
  const reflection = spareStoryLine(story,`scenes.war-declared.phrases.${details.brokenOath ? 'oathRecalled' : 'tiesAcrossBorder'}`,facts);
  const path = `scenes.war-declared.sparks.${direction}`;
  const provocation = index < storyPath(story,path).length ? takeStoryLine(story,path,facts,index) : '';
  const layout = storyPath(story,'scenes.war-declared.variants');
  if (provocation && index < layout.length && facts.fresh(`war-narration.${index}`)) {
    return renderStoryText(story,`scenes.war-declared.variants.${index}`,{...facts,declaration,reflection,provocation});
  }
  // The provocation can be used on its own after the shared scene layouts have run out.
  return [provocation,declaration,reflection].filter(Boolean);
}

function battleKind(facts) {
  const {id, details} = facts;
  return details.winner === id ? details.attacker === id ? 'capture' : 'hold'
    : details.attacker === id ? 'repelled' : 'defeat';
}

function battleReport({kind,place,attacker,defender,attackLoss,defenseLoss,unopposed,unopposedNote}, facts) {
  const completeTally = Number.isFinite(attackLoss) && Number.isFinite(defenseLoss);
  const losses = completeTally ? ` (${countText(attackLoss)} attacking, ${countText(defenseLoss)} defending losses)` :
    Number.isFinite(attackLoss) ? ` (${countText(attackLoss)} attacking casualties)` :
    Number.isFinite(defenseLoss) ? ` (${countText(defenseLoss)} defending casualties)` : '';
  const tookGround = kind === 'capture' || kind === 'defeat';
  const outcome = tookGround ? `${capitalize(attacker)} took ${place} from ${defender}` :
    `${capitalize(defender)} held ${place} against ${attacker}`;
  const occurrence = facts.nextVariant(`battle fact.${outcome}:${attackLoss}:${defenseLoss}`) + 1;
  const recurrence = occurrence > 1 ? ` on the ${countText(occurrence)}${ordinalEnding(occurrence)} such occasion` : '';
  if (tookGround && unopposed) {
    const repeat = facts.nextVariant(`unopposed.${attacker}:${place}`);
    const count = repeat > 1 ? ` for the ${countText(repeat)}${ordinalEnding(repeat)} time` : '';
    const entry = repeat ? `${capitalize(attacker)} returned unopposed to ${place}${count}.` :
      `${capitalize(attacker)} entered ${place} unopposed.`;
    return entry + (unopposedNote ? ' No garrison had come out to meet the advance.' : '');
  }
  if (recurrence || !facts.fresh(`battle wording.${outcome}`)) {
    const [victor,loser] = tookGround ? [attacker,defender] : [defender,attacker];
    return `${capitalize(victor)} ${tookGround ? 'ousted' : 'repelled'} ${loser} at ${place}${recurrence}${losses}.`;
  }
  return `${outcome}${losses}.`;
}

function battleRecord(facts) {
  const {id,place,realm,other,details} = facts;
  const anAttack = details.attacker === id;
  const attackerWon = details.attacker === details.winner;
  return {
    kind:battleKind(facts), place:place ?? 'the frontier',
    attacker:anAttack ? realm : other, defender:anAttack ? other : realm,
    attackLoss:attackerWon ? details.winnerCasualties : details.loserCasualties,
    defenseLoss:attackerWon ? details.loserCasualties : details.winnerCasualties,
    unopposed:details.defenseSize === 0,
  };
}

function battleScene(story, facts, record, spotlight) {
  const dispatch = battleReport(record,facts);
  if (facts.battleEpisode) return [facts.battleEpisode[0],dispatch,facts.battleEpisode[1]];
  if (!spotlight || record.unopposed) return [dispatch];
  const variant = facts.nextVariant('battle spotlight');
  const pool = story.scenes.battle;
  const battleAftermath = spareStoryLine(story,`scenes.battle.aftermath.${facts.details.winner === facts.id ? 'win' : 'loss'}`,facts);
  if (variant < pool.variants.length) {
    return renderStoryText(story,`scenes.battle.variants.${variant}`,{...facts,dispatch,battleAftermath});
  }
  if (variant - pool.variants.length < pool.recurring.openings.length) {
    const opening = spareStoryLine(story,'scenes.battle.recurring.openings',facts);
    const reply = spareStoryLine(story,'scenes.battle.recurring.replies',facts);
    return [opening,dispatch,reply,battleAftermath].filter(Boolean);
  }
  return [dispatch,battleAftermath].filter(Boolean);
}

function casualtyContext(story, facts, record) {
  const {attackSize,defenseSize,winner,attacker} = facts.details;
  const {attackLoss,defenseLoss,place} = record;
  if (winner !== attacker || !defenseSize || !Number.isFinite(attackLoss) ||
    !Number.isFinite(defenseLoss) || attackLoss < 800 || attackLoss < 5 * Math.max(1,defenseLoss)) return null;
  const attackStrength = countText(attackSize), defenseStrength = countText(defenseSize);
  const overwhelmingNumbers = attackSize >= 8 * defenseSize;
  if (overwhelmingNumbers && facts.fresh('battle muster explanation')) {
    return renderStoryText(story,'book.disasters.battleMath',{...facts,attackStrength,defenseStrength});
  }
  if (attackSize >= 100000 && defenseSize <= 500 && facts.fresh('assault on a very small garrison')) {
    return `Of the ${attackStrength} who went in, the army could leave a guard at each gate and still have men enough to hold the city. The garrison started with ${defenseStrength}. The two rolls of wounded told the court how costly the assault had been. The gates told it who had won.`;
  }
  if (overwhelmingNumbers && attackLoss / attackSize < defenseLoss / defenseSize &&
    facts.fresh(`column and garrison comparison.${place}`)) {
    return `The muster at ${place} counted ${defenseStrength} defenders against ${attackStrength} in the assault.`;
  }
  return null;
}

function diplomacyScenes(story, facts) {
  const {id, realm, other, details} = facts;
  const own = details.countryId === id;
  const keys = {
    vassalage:own ? 'swearAllegiance' : 'receiveAllegiance',
    'vassalage-ended':own ? 'tributeEnds' : 'tributeStops',
    'peace-rejected':own ? 'peaceRejectedByOther' : 'peaceRejectedByRuler',
    'alliance-formed':own ? 'allianceAgainstRealm' : 'joinAlliance',
    'vassalage-refused':'vassalage-refused',
    'alliance-dissolved':'alliance-dissolved',
    'alliance-changed':'alliance-changed',
  };
  const key = keys[details.eventId];
  if (!key) return null;
  const context = {...facts,allianceTarget:own ? realm : other};
  const words = id => renderStoryText(story,`scenes.diplomacy.decisions.${id}`,context);
  let decision = words(key);
  if (key === 'alliance-changed') {
    if (details.joined) decision += ' ' + words('joined');
    if (details.left) decision += ' ' + words('left');
  }
  const issue = details.eventId.startsWith('alliance-') ? 'alliance' :
    details.eventId.endsWith('refused') || details.eventId === 'peace-rejected' ? 'refusal' : 'tribute';
  const stakes = spareStoryLine(story,`scenes.diplomacy.pressure.${issue}`,facts);
  const fallout = spareStoryLine(story,`scenes.diplomacy.fallout.${issue}`,facts);
  return uniqueScene(story,'scenes.diplomacy.variants',{...facts,decision,stakes,fallout},[decision,stakes,fallout].filter(Boolean));
}

function peaceMotive(side, opponent, gained, credibility) {
  if (side.revolt) return 'revolt';
  if (side.otherWars) return side.otherWars === 1 ? 'otherWar' : 'otherWars';
  const material = side.losses > opponent.losses * 1.25 ? -1 : opponent.losses > side.losses * 1.25 ? 1 : 0;
  if (gained && material && Math.sign(gained) !== material) return gained > 0 ? 'groundAtCost' : 'fewerLossesLessLand';
  if (gained) return gained > 0 ? 'territoryAhead' : 'territoryBehind';
  if (credibility || (side.balance < 0 && material > 0) || (side.balance > 0 && material < 0)) {
    return side.balance < 0 ? 'disadvantage' : side.balance > 0 ? 'advantage' : 'stalemate';
  }
  if (material) return material > 0 ? 'costAhead' : 'costBehind';
  if (side.balance < 0) return 'disadvantage';
  if (side.balance > 0) return 'advantage';
  return 'stalemate';
}

function truceReport(story, facts, war) {
  const {details,entry,place,other} = facts;
  const [attacker, defender] = details.sides;
  const proposer = details.sides.find(side => side.id === details.proposer);
  const accepter = details.sides.find(side => side !== proposer);
  const front = war?.lastPlace ?? place;
  const duration = Math.max(0,details.months ?? 0);
  const expiry = duration ? dateOf(timeOf(entry) + duration) : '';
  const decision = renderStoryText(story,`scenes.war-ended.decisions.${details.reason}`,{
    ...facts,attacker,defender,proposingRuler:proposer?.ruler,acceptingRuler:accepter?.ruler,
  });
  const transfers = [...new Set(details.territoryTaken ?? [])];
  const opposingSizes = war?.attackMax != null && war.minRatio >= 4;
  const losses = details.sides.map(side => `${countText(side.losses ?? 0)} for ${side.name}`).join(', ');
  const withdrawals = details.sides.map(side => Number.isFinite(side.released)
    ? `${countText(side.released)} from ${side.name}` : `an unrecorded number from ${side.name}`).join(', ');
  const reasons = [];
  if (opposingSizes && attacker.losses < defender.losses / 4 && war.attackerWins && facts.fresh('gains amid repulses')) {
    const repulses = war.battles - war.attackerWins;
    if (repulses) {
      reasons.push(`${capitalize(defender.name)} drove the invaders back ${repulses} times. Three kinds of return reached the court: ground it still held, ground it had conceded, and losses even the successful garrisons had taken.`);
    }
  }
  if (opposingSizes && attacker.losses < defender.losses / 4 && facts.fresh('uneven battle rolls')) {
    reasons.push(`The battle returns counted separate musters. The larger garrison lost men even when it held its ground. Those losses accumulated faster than the attacking detachment’s.`);
  }
  if (opposingSizes && war.attackMax != null) {
    const troopRange = (low,high) => low === high ? countText(high) : `${countText(low)}–${countText(high)}`;
    reasons.push(`The field musters recorded ${troopRange(war.attackMin,war.attackMax)} for ${attacker.name} against ${troopRange(war.defenseMin,war.defenseMax)} for ${defender.name}.`);
  }
  if (opposingSizes && war.attackerWins === 0 && attacker.losses < defender.losses / 4 &&
    facts.fresh('uneven losses in a failed offensive')) {
    reasons.push('The defenders kept the field. Their smaller share of losses still meant more men because the muster they fought from was so much larger.');
  }
  for (const [index,side] of details.sides.entries()) {
    const gained = side.territoryDelta ?? (index ? -1 : 1) * transfers.length;
    const key = peaceMotive(side,details.sides[1-index],gained,opposingSizes);
    if (war?.battles === 0 && details.battles === 0 && !side.revolt && !side.otherWars) continue;
    const motive = spareStoryLine(story,`scenes.war-ended.motives.${key}`,{...facts,side});
    if (motive) reasons.push(motive);
  }
  const showLosses = opposingSizes || details.sides.some(side => side.losses >= 10000 || !side.released);
  const ground = transfers.length && !defender.released ? `Captured ground included ${narrativeList.format(transfers)}.` : '';
  const factsLine = showLosses ? `Dead and wounded numbered ${losses}. The truce released ${withdrawals}.` : '';
  const subject = other || defender.name;
  const placeLabel = front ? ` at ${front}` : '';
  const first = facts.fresh(`truce decision.${details.reason}`);
  const term = expiry ? ` until ${expiry}` : '';
  const shortDecision = ({
    negotiated:`${accepter?.ruler} accepted ${proposer?.ruler}’s terms${placeLabel}${term}.`,
    alliance:`The truce with ${subject}${term} freed both armies to face ${details.allianceTarget}.`,
    frontier:`The war${placeLabel} with ${subject} lapsed${term}.`,
    shortage:`Truce${placeLabel}${term}, ${attacker.name} short of troops.`,
    battles:`Truce${term} with ${subject}${placeLabel}.`,
  })[details.reason];
  const variation = first && expiry && (spareStoryLine(story,'book.truceDeadlines',{...facts,expiry}) || `The treaty ran to ${expiry}.`);
  const longDecision = first ? [decision,variation].filter(Boolean).join(' ') : shortDecision;
  return {decision:longDecision,reasons:reasons.join(' '),aftermath:[ground,factsLine].filter(Boolean).join(' '),expiry,showLosses};
}

function revoltScenes(story, facts) {
  const {id, details, place} = facts;
  let key = details.eventId;
  if (key === 'revolt-battle') key = details.contained ? 'contained' : 'rebelVictory';
  else if (key === 'revolt-independence') key = details.countryId === id ? 'independence' : 'secession';
  const words = (name, vars = {}) => renderStoryText(story,`scenes.revolt.outcomes.${name}`,{...facts,...vars});
  if (!Object.hasOwn(story.scenes.revolt.outcomes,key)) return null;
  const turn = facts.nextVariant(`rising.${key}:${place}`);
  const returnCount = turn > 1 ? ` for the ${countText(turn + 1)}${ordinalEnding(turn + 1)} time` : turn === 1 ? ' again' : '';
  const risingSummary = {
    'revolt-started':`${capitalize(place)} rose${returnCount}.`,
    'revolt-displaced':`The rising at ${place} ended${returnCount} with a change of rule.`,
    'revolt-dispersed':`${countText(details.defenseSize ?? 0)} rebels dispersed at ${place}${returnCount}.`,
    contained:`${capitalize(place)} was pacified${returnCount}.`,
    rebelVictory:`Rebels held ${place}${returnCount}.`,
    secession:`${facts.details.leader} founded ${facts.other} at ${place}${returnCount}.`,
  };
  let rising = facts.fresh(`revolt wording.${key}`) || !risingSummary[key]
    ? words(key,{rebelTroops:details.defenseSize?.toLocaleString('en-US')}) : risingSummary[key];
  if (details.territoryChanges?.length > 1) {
    const provinceNames = details.territoryChanges.map(change => change.name).filter(name => name !== place).join(', ');
    rising += ' ' + words('moreTerritory',{provinceNames});
  }
  const fallout = spareStoryLine(story,`scenes.revolt.fallout.${key}`,facts);
  return uniqueScene(story,'scenes.revolt.variants',{...facts,rising,fallout},[rising,fallout].filter(Boolean));
}

function civilScenes(story, facts) {
  const {type, details} = facts;
  const key = details.eventId ?? type;
  if (key === 'research') {
    const researchWork = story.scenes.civil.fields?.[details.field] ?? details.field;
    return uniqueScene(story,'scenes.civil.research',{...facts,researchWork},facts.researchEpisode ? [facts.researchEpisode] : []);
  }
  if (!Object.hasOwn(story.scenes.civil.changes,key)) return null;
  const change = renderStoryText(story,`scenes.civil.changes.${key}`,{...facts,lostTroops:details.lost?.toLocaleString('en-US')});
  const question = spareStoryLine(story,`scenes.civil.questions.${key}`,facts);
  return uniqueScene(story,'scenes.civil.variants',{...facts,change,question},[change]);
}

function worldEventScenes(story, facts) {
  const {id, ruler, details} = facts;
  const affectedRuler = details.leaders?.[details.realmIds.indexOf(id)] ?? ruler;
  const eventTitle = details.eventTitle.toLowerCase();
  const phrase = details.amount < 0 ? 'stabilityFell' : 'stabilityRose';
  const stabilityChange = renderStoryText(story,`scenes.world-event.phrases.${phrase}`,facts);
  const context = {...facts,affectedRuler,eventTitle,stabilityChange};
  const effect = Object.hasOwn(story.scenes['world-event'].effects,details.effect)
    ? `effects.${details.effect}` : 'fallback';
  return uniqueScene(story,`scenes.world-event.${effect}`,context,[facts.narrativeEntry]);
}

function uniqueScene(story, path, facts, fallback) {
  const index = facts.nextVariant(path);
  if (index >= storyPath(story,path).length) return fallback;
  facts.markAuthored();
  return takeStoryLine(story,path,facts,index).filter(Boolean);
}

function storyDraft(story, facts, direction, record, spotlight) {
  const {details, type, id, realm, other} = facts;
  const words = (key, values = {}) => renderStoryText(story,`scenes.${key}`,{...facts,...values});
  switch (details.eventId) {
    case 'campaign-start': return words('campaign-start.variants.0',{
      rulerVoice:words(`campaign-start.rulerMoods.${facts.mood}`),
    });
    case 'succession': return successionScenes(story,facts);
    case 'realm-fallen': {
      if (details.countryId !== id) return uniqueScene(story,'scenes.realm-fallen.opponent',facts,[facts.narrativeEntry]);
      const defeat = words(other ? 'realm-fallen.phrases.conquered' : 'realm-fallen.phrases.lostLastProvince');
      return words('realm-fallen.player',{defeat});
    }
    case 'war-declared': return warScenes(story,facts,facts.warSpark);
    case 'front-moved': {
      const origin = details.originName;
      const repeat = facts.nextVariant(`front route.${origin}:${facts.place}`);
      const recurrence = repeat > 1 ? `, the ${countText(repeat + 1)}${ordinalEnding(repeat + 1)} move along that route` : '';
      const opponent = other ? ` against ${other}` : '';
      const transition = facts.previousTheater;
      const route = `from ${origin} to ${facts.place}`;
      let shift = transition
        ? `The line moved${repeat ? ' again' : ''} from ${origin} (${transition.replace(/^the /,'')}) to ${facts.place} (${facts.front.replace(/^the /,'')})${opponent}.` :
        `The line ran${repeat ? ' again' : ''} ${route}${opponent}${recurrence}.`;
      if (transition && !facts.originOnPreviousFront) {
        shift = `The war${opponent} moved to ${facts.front} from ${transition}. The line there ran ${route}.`;
      }
      return uniqueScene(story,'scenes.front-moved.variants',{...facts,shift},[shift]);
    }
    case 'war-ended-fall': {
      const ending = words('war-ended-fall.phrases.ending',{fallen:details.countryId === id ? realm : other});
      return uniqueScene(story,'scenes.war-ended-fall.variants',{...facts,ending},[ending]);
    }
    case 'truce-expired': {
      const count = facts.nextVariant(`expiration.${other}`) + 1;
      const expired = count === 1 ? `The truce with ${other} expired.` :
        `The ${countText(count)}${ordinalEnding(count)} truce to expire with ${other} ended.`;
      return uniqueScene(story,'scenes.truce-expired.variants',facts,[expired]);
    }
  }
  switch (type) {
    case 'victory': return words(details.countryId === id ? 'victory.player' : 'victory.otherWinner');
    case 'battle': return battleScene(story,facts,record,spotlight);
    case 'revolt': return revoltScenes(story,facts);
    case 'truce': return facts.truce ? uniqueScene(story,'scenes.war-ended.variants',{...facts,...facts.truce},
      [facts.truce.decision,facts.truce.reasons,facts.truce.aftermath].filter(Boolean)) : null;
    case 'court': return diplomacyScenes(story,facts);
    case 'event':
    case 'history': return worldEventScenes(story,facts);
    default: return civilScenes(story,facts);
  }
}

function storySubject({type,details}) {
  if (type === 'event' || type === 'history') return ({
    death:'succession', maimed:'illness', charm:'court', epidemic:'illness', technology:'knowledge',
    revolt:'revolt', tide:'war', happiness:'prosperity', stability:'court', treasury:'prosperity',
  })[details.effect] ?? 'court';
  switch (details.eventId) {
    case 'campaign-start': return 'founding';
    case 'succession': return 'succession';
    case 'realm-fallen': return 'ending';
    case 'capital-moved': return 'territory';
  }
  return ({settle:'territory', battle:'battle', war:'war', truce:'truce', court:'diplomacy', revolt:'revolt',
    research:'knowledge', victory:'ending'})[type] ?? 'court';
}

function storyBridge(story, facts, previous) {
  if (!previous) return null;
  const {entry, era} = facts;
  const words = (key, extra) => spareStoryLine(story,`scenes.continuity.bridges.${key}`,{...facts,...extra});
  if (era !== previous.era) return words('era',{formerEra:previous.era.name});
  if (entry.details.eventId === 'succession') return words('reign');
  if (entry.details.eventId === 'war-declared') return words('war');
  return null;
}

export function storySeason(month, latitude) {
  if (!Number.isInteger(month) || month < 0 || month > 11 || !Number.isFinite(latitude)) return 'unknown';
  if (Math.abs(latitude) < 23.5) return 'tropical';
  const localMonth = latitude < 0 ? (month + 6) % 12 : month;
  return storySeasons[Math.floor(((localMonth + 1) % 12) / 3)];
}

function takeStoryLine(story, path, facts, offset) {
  const lines = storyPath(story,path);
  return renderStoryText(story,`${path}.${offset % lines.length}`,facts);
}

function spareStoryLine(story, path, facts) {
  const lines = storyPath(story,path);
  const index = lines.findIndex((_,index) => facts.fresh(`${path}.${index}`));
  return index < 0 ? '' : takeStoryLine(story,path,facts,index);
}

function storyVoices(story, facts, subject) {
  return Object.fromEntries(['court','witness'].map(style => {
    const opening = spareStoryLine(story,`styles.${style}.openings`,facts);
    const phrase = spareStoryLine(story,`styles.subjects.${subject}.${style}`,facts);
    const reflection = phrase && renderStoryText(story,`styles.${style}.reflection`,
      {...facts,official:phrase,personal:phrase});
    return [style,{opening,reflection}];
  }));
}

export function readStoryScene(scene, style, story, paragraphs = scene.paragraphs) {
  if (style !== 'court' && style !== 'witness') return paragraphs;
  const {opening,reflection} = scene.voices[style];
  return [renderStoryText(story,`styles.${style}.heading`,scene),opening,...paragraphs,reflection].filter(Boolean);
}

function routineSummary(group, includeLosses = true) {
  const {entry:first,routine} = group[0];
  const {entry:last} = group.at(-1);
  const date = dateSpan(first,last);
  const sum = field => group.every(scene => Number.isFinite(scene.routine[field]))
    ? group.reduce((total,scene) => total + scene.routine[field],0) : undefined;
  if (routine.type === 'supply') {
    return `At ${routine.place} (${date}), supply limits cost ${countText(sum('lost'))} troops.`;
  }
  const {attacker,defender,place,kind} = routine;
  const attackLoss = sum('attackLoss'), defenseLoss = sum('defenseLoss');
  const action = kind === 'hold' ? `${capitalize(defender)} held ${place} through ${group.length} attacks (${date}) by ${attacker}.` :
    `At ${place}, ${group.length} attacks by ${attacker} (${date}) broke against ${defender}.`;
  const losses = !includeLosses || attackLoss == null || defenseLoss == null ? '' :
    ` Losses amounted to ${countText(attackLoss)} attackers and ${countText(defenseLoss)} defenders.`;
  return action + losses;
}

function dateSpan(first,last) {
  return timeOf(first) === timeOf(last) ? dateOf(timeOf(first)) :
    `${dateOf(timeOf(first))}–${dateOf(timeOf(last))}`;
}

function advanceSummaries(scenes, prose, visibleFronts) {
  const marching = new Map();
  function collect(group) {
    if (!group || group.captures.length < 2) return;
    const {captures,shifts} = group;
    const {attacker,defender} = captures[0].advance;
    const places = narrativeList.format([...new Set(captures.map(scene => scene.advance.place))]);
    const last = captures.at(-1);
    const period = dateSpan(captures[0].entry,last.entry);
    const loss = field => {
      const values = captures.map(scene => scene.advance[field]);
      return values.every(Number.isFinite) ? countText(values.reduce((sum,value) => sum + value,0)) : null;
    };
    const attacking = loss('attackLoss'), defending = loss('defenseLoss');
    const tally = attacking != null && defending != null ? `${attacking} attackers and ${defending} defenders fell or were wounded.` : '';
    for (const capture of captures) prose.set(capture,[]);
    for (const shift of shifts) if (!visibleFronts.has(shift)) prose.set(shift,[]);
    prose.set(last,[`${capitalize(attacker)} took ${places} (${period}) from ${defender}.`,tally].filter(Boolean));
    if (shifts.at(-1)?.entry.id > last.entry.id) prose.delete(shifts.at(-1));
  }
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    if (details.warId == null) continue;
    const group = marching.get(details.warId);
    if (scene.advance) {
      const first = group?.captures[0];
      if (first && first.advance.attacker === scene.advance.attacker && first.advance.theater === scene.advance.theater &&
        timeOf(scene.entry) - timeOf(first.entry) <= 24) group.captures.push(scene);
      else {
        collect(group);
        marching.set(details.warId,{captures:[scene],shifts:[]});
      }
    } else if (group && details.eventId === 'front-moved' && !scene.authored &&
      scene.paragraphs.length === 1 && timeOf(scene.entry) === timeOf(group.captures.at(-1).entry)) {
      group.shifts.push(scene);
    } else if (group && (type === 'battle' || type === 'truce' || details.eventId === 'front-moved')) {
      collect(group);
      marching.delete(details.warId);
    }
  }
  for (const group of marching.values()) collect(group);
}

function warSummaries(scenes) {
  const groups = new Map(), prose = new Map();
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    if (details.warId == null) continue;
    if (type === 'battle') {
      const group = groups.get(details.warId) ?? [];
      group.push(scene);
      groups.set(details.warId,group);
    } else if (details.eventId === 'war-ended') {
      const group = groups.get(details.warId);
      const key = group?.[0].routine?.key;
      if (key && group.length > 1 && group.every(battle => battle.routine?.key === key)) {
        for (const battle of group) prose.set(battle,[]);
        prose.set(scene,[routineSummary(group,!scene.truce?.showLosses),...scene.paragraphs]);
      }
      groups.delete(details.warId);
    }
  }
  return prose;
}

function chapterReports(scenes, prose, visibleFronts) {
  const pending = new Map();
  const collect = scope => {
    const group = pending.get(scope);
    pending.delete(scope);
    if (!group || group.length < 2) return;
    for (const scene of group) prose.set(scene,[]);
    prose.set(group.at(-1),[routineSummary(group)]);
  };
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    const scope = type === 'battle' ? `battle:${details.warId ?? scene.place}` :
      details.eventId === 'supply-loss' ? `supply:${scene.place}` : null;
    if (scene.routine && !prose.has(scene)) {
      const group = pending.get(scope);
      if (group && group[0].routine.key === scene.routine.key &&
        timeOf(scene.entry) - timeOf(group[0].entry) <= 24) group.push(scene);
      else {
        collect(scope);
        pending.set(scope,[scene]);
      }
      continue;
    }
    // A separately told engagement or supply loss closes that episode.
    if (scope) collect(scope);
    if (prose.has(scene)) continue;
    // Routine routes are available in the source chronicle. The prose needs a
    // route when the theater changes, two wars move at once, or a scene uses it.
    if (details.eventId === 'front-moved' && !visibleFronts.has(scene)) prose.set(scene,[]);
    if (scene.expiryAlreadyTold && !scene.authored && scene.paragraphs.length === 1 && !scene.bridge) {
      prose.set(scene,[]);
    }
  }
  for (const scope of pending.keys()) collect(scope);
}

export function exportStoryText(novel, style = 'novel') {
  novel.update();
  const voiced = style === 'court' || style === 'witness';
  const {events} = novel.archive;
  const opening = events.find(({entry}) => entry.details.eventId === 'campaign-start');
  const realm = (opening?.realm ?? events[0]?.realm ?? '').normalize('NFC').replace(/[\r\n\t*<>]/g,' ').replace(/\s+/g,' ').trim() || 'Realm';
  const blocks = [];
  const heading = value => blocks.push(`**${value.replace(/[\r\n*]+/g,' ').trim()}**`);
  const paragraph = value => {
    const prose = value.trim();
    if (prose) blocks.push(prose);
  };
  heading(realm.toUpperCase());
  let chapterNumber = 0, previousTime, previousVoice;
  const reports = warSummaries(novel.scenes);
  const subsumed = new Set(novel.scenes.flatMap(scene => scene.supplyCovered ?? []));
  const frontMonths = new Map(), visibleFronts = new Set();
  for (const scene of novel.scenes) {
    if (scene.routine?.type === 'supply' && subsumed.has(scene.entry.id)) reports.set(scene,[]);
    if (scene.entry.details.eventId !== 'front-moved') continue;
    const time = timeOf(scene.entry);
    const simultaneous = frontMonths.get(time) ?? [];
    simultaneous.push(scene);
    frontMonths.set(time,simultaneous);
    if (scene.authored || scene.spotlight || scene.previousTheater || scene.strategicCrossing) visibleFronts.add(scene);
  }
  for (const simultaneous of frontMonths.values()) {
    if (new Set(simultaneous.map(scene => scene.entry.details.warId)).size > 1) {
      for (const scene of simultaneous) visibleFronts.add(scene);
    }
  }
  const chapters = new Map();
  for (const page of novel.pages) {
    if (!chapters.has(page.chapter)) chapters.set(page.chapter,[]);
    chapters.get(page.chapter).push(...page.scenes);
  }
  for (const scenes of chapters.values()) {
    advanceSummaries(scenes,reports,visibleFronts);
    chapterReports(scenes,reports,visibleFronts);
  }
  const readable = scene => {
    const voice = voiced && scene.voices[style];
    return (reports.get(scene) ?? scene.paragraphs).length > 0 ||
      !!(scene.bridge || scene.interlude || scene.epitaph || voice?.opening || voice?.reflection);
  };
  for (const page of novel.pages) {
    if (page.part === 1) {
      if (!chapters.get(page.chapter).some(readable)) continue;
      heading(`Chapter ${++chapterNumber} ${page.title}`);
      paragraph(page.epigraph);
      paragraph(page.attribution);
      previousVoice = undefined;
    }
    for (const scene of page.scenes) {
      if (!readable(scene)) continue;
      const compact = reports.get(scene);
      const voice = voiced && scene.voices[style];
      const time = timeOf(scene.entry);
      if (time !== previousTime) {
        heading(dateOf(time));
        paragraph(storyDateInProse(time,previousTime));
      }
      previousTime = time;
      if (scene.bridge) paragraph(scene.bridge);
      const prose = readStoryScene(scene,style,novel.story,compact);
      if (voice) {
        if (previousVoice !== prose[0]) heading(prose[0]);
        previousVoice = prose[0];
        prose.slice(1).forEach(paragraph);
      } else prose.forEach(paragraph);
      if (scene.interlude) {
        heading(scene.interlude.heading);
        paragraph(scene.interlude.text);
      }
      if (scene.epitaph) {
        heading('Reign epitaph');
        scene.epitaph.forEach(paragraph);
      }
    }
  }
  if (novel.archive.ended || events.at(-1)?.entry.type === 'victory') heading('End of chronicle');
  const stem = realm.replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'') || 'Realm';
  return {filename:`${stem}_story.txt`,text:blocks.join('\n\n') + '\n'};
}

const scenesPerPage = 16;

export class RealmNovel {
  constructor(archive, seed, story) {
    this.story = story;
    this.archive = archive;
    this.seed = `${seed}:${archive.id}`;
    this.pages = [];
    this.scenes = [];
    this.length = 0;
    this.rotations = new Map();
    this.reign = null;
    this.cast = {};
    this.foreignEnvoys = new Map();
    this.foreignHouses = new Map();
    this.usedForeignHouses = new Set();
    this.leaderNames = new Map();
    this.leaderGivens = new Set();
    this.leaderLabels = new Set();
    this.regnalCounts = new Map();
    this.envoyGivens = new Set();
    this.courtGivens = new Set();
    this.courtNames = new Set();
    this.polityLabels = new Map();
    this.usedPolityLabels = new Set();
    this.grudges = new Map();
    this.provisioning = new Map();
    this.truces = new Map();
    this.wars = new Map();
    this.courtSecret = null;
    this.chapter = 0;
    this.chapterTitles = new Set();
    this.foreignLetters = new Set();
    this.foreignRulers = new Map();
    this.regionalCommanders = new Map();
    this.fieldNames = new Set();
    this.usedBeats = new Set();
    this.lostProvinces = new Set();
    this.placesInRevolt = new Map();
    this.supplyByPlace = new Map();
    this.supplyIncidents = new Map();
    this.epigraphChapter = -Infinity;
    this.lastLetter = -Infinity;
    this.lastBattleEpisode = -Infinity;
    this.lastResearchEpisode = -Infinity;
    this.people = [];
    this.activePeople = new Map();
    const surnames = story.cast.familyNames;
    this.family = surnames[Math.floor(seededRandom(`${this.seed}:family`)() * surnames.length)];
    this.pageIndex = 0;
  }

  update() {
    const {events} = this.archive;
    while (this.length < events.length) {
      this.addScene(events[this.length]);
      this.length++;
    }
  }

  roles(reign, otherId, snapshot, otherSeat) {
    const {ruler,otherRuler} = snapshot;
    const other = this.polityLabel(snapshot.other,otherSeat);
    if (this.reign !== reign) {
      this.reign = reign;
      this.givenNames = new Set([nameKey(ruler.split(' ')[0])]);
      this.surnames = new Set([nameKey(this.family)]);
      const {laterNames,laterHouses} = this.story.cast;
      this.namesForReign = reign === 1 ? this.story.cast : {firstNames:laterNames,familyNames:laterHouses};
      this.cast = storyCast(this.seed,reign,this.namesForReign,this.givenNames,this.surnames,this.courtNames,this.courtGivens);
      this.replacementMarshal = this.newCourtier('relief');
      this.foreignEnvoys.clear();
      this.censure = null;
      this.commandReviewed = false;
      this.battleLosses = 0;
      this.mood = startingMoods[Math.floor(seededRandom(`${this.seed}:${reign}:ruler`)() * startingMoods.length)];
      this.marshalBond = false;
      this.commandChallenge = null;
      this.creditCrisis = null;
      this.chancellorRetirement = null;
      this.aftershockSeeded = false;
      this.reignStarted = timeOf(snapshot.entry);
    }
    let foreignEnvoy = this.foreignEnvoys.get(otherId);
    if (otherId && !foreignEnvoy) {
      let house = this.foreignHouses.get(otherId);
      if (!house) {
        const seat = otherSeat ?? other;
        house = [`of ${seat}`,`of ${other}`,`of ${seat} in ${other}`].find(name => !this.usedForeignHouses.has(name)) ??
          `of the ${other} embassy`;
        this.foreignHouses.set(otherId,house);
        this.usedForeignHouses.add(house);
      }
      if (otherRuler) this.givenNames.add(nameKey(otherRuler.split(' ')[0]));
      const {envoyNames,laterNames,cultures} = this.story.cast;
      const localNames = cultures?.[this.story.factions?.[snapshot.other]?.culture]?.envoys;
      const pool = localNames ?? envoyNames;
      const salt = `${this.seed}:${reign}:foreign:${otherId}`;
      const start = Math.floor(seededRandom(`novel:${salt}`)() * this.story.cast.firstNames.length);
      const unavailable = new Set([...this.givenNames,...this.envoyGivens,...this.courtGivens]);
      const reserve = localNames ?? laterNames;
      const given = availableName(pool,start,unavailable) ?? (!localNames ? availableName(reserve,start,unavailable) : null) ??
        availableName(pool.flatMap(first => reserve.map(second => `${first}-${second}`)),start,unavailable);
      if (!given) storyError('cast','No distinct envoy name is available.');
      this.givenNames.add(nameKey(given));
      this.envoyGivens.add(nameKey(given));
      foreignEnvoy = `${given} ${house}`;
      this.foreignEnvoys.set(otherId,foreignEnvoy);
    }
    return {...this.cast,foreignEnvoy,mood:this.mood};
  }

  newCourtier(role) {
    return storyName(`${this.seed}:${this.reign}:${role}`,this.namesForReign,this.givenNames,this.surnames,this.courtNames,this.courtGivens);
  }

  polityLabel(name, seat) {
    if (!name) return name;
    const configured = this.story.factions?.[name]?.display;
    if (configured) return configured;
    const numbered = /^(\p{L}+) (?:[2-9]|[1-9]\d+)$/u.exec(name);
    if (!numbered) return name;
    if (!this.polityLabels.has(name)) {
      const [_,root] = numbered;
      const candidates = seat ? [`Court of ${seat}`,`March of ${seat}`,`House of ${root} at ${seat}`] : [];
      const label = candidates.find(candidate => !this.usedPolityLabels.has(candidate)) ?? `House of ${root}`;
      this.polityLabels.set(name,label);
      this.usedPolityLabels.add(label);
    }
    return this.polityLabels.get(name);
  }

  fieldCommander(facts) {
    const label = facts.theater?.front ?? facts.place ?? facts.capital;
    const now = timeOf(facts.entry);
    let assignment = this.regionalCommanders.get(label);
    if (!assignment || assignment.reign !== facts.reign || now - assignment.first >= 25 * 12) {
      const key = `${this.seed}:field:${facts.reign}:${label}:${now}`;
      const {fieldNames,laterHouses} = this.story.cast;
      const start = Math.floor(seededRandom(key)() * fieldNames.length * laterHouses.length);
      const names = fieldNames.flatMap(given => laterHouses.map(house => `${given} ${house}`));
      const name = availableName(names,start,new Set([...this.fieldNames,...this.courtNames]));
      const display = name ? `${name} of ${label}` : `the field commander at ${label}`;
      if (name) this.fieldNames.add(nameKey(name));
      assignment = {name:display,reign:facts.reign,first:now};
      this.regionalCommanders.set(label,assignment);
    }
    return assignment.name;
  }

  recordPerson(role, name, entry, realm) {
    const former = this.activePeople.get(role);
    if (former?.name === name) return former;
    const person = {role:role.startsWith('foreign:') ? 'foreignEnvoy' : role, name, realm, first:entry, last:entry};
    this.people.push(person);
    this.activePeople.set(role,person);
    return person;
  }

  leaderName(name, place, culture) {
    if (name && !this.leaderNames.has(name)) {
      const [given,house] = name.split(' of ');
      if (!house) {
        this.leaderGivens.add(nameKey(given));
        return name;
      }
      const names = this.story.cast.cultures?.[culture];
      const pool = names?.rulers ?? this.story.cast.laterNames;
      const start = Math.floor(seededRandom(`${this.seed}:leader:${name}`)() * pool.length);
      const byname = place || house;
      const original = `${given} of ${byname}`;
      const collision = names || this.leaderLabels.has(original) || this.leaderGivens.has(nameKey(given));
      const distinct = collision ? availableName(pool,start,this.leaderGivens) ?? (names ? pool[start] : given) : given;
      this.leaderGivens.add(nameKey(distinct));
      let label = `${distinct} of ${byname}`;
      if (culture === 'byzantine') {
        const count = (this.regnalCounts.get(distinct) ?? names.regnal?.[distinct] ?? 0) + 1;
        this.regnalCounts.set(distinct,count);
        label = `Emperor ${distinct} ${regnalNumber(count)}`;
      }
      this.leaderNames.set(name,label);
      this.leaderLabels.add(label);
    }
    return this.leaderNames.get(name) ?? name;
  }

  recordCourt(facts, otherId, formerReign) {
    const {entry, reign} = facts;
    if (reign !== formerReign) {
      for (const [role, person] of this.activePeople) {
        person.status = role === 'ruler' && entry.details.eventId === 'succession' ? 'Died in office' : 'Appointment ended';
        person.last = entry;
      }
      this.activePeople.clear();
    }
    for (const role of ['ruler',...domesticRoles]) {
      this.recordPerson(role,facts[role],entry,facts.realm).last = entry;
    }
    if (facts.foreignEnvoy) this.recordPerson(`foreign:${otherId}`,facts.foreignEnvoy,entry,facts.other).last = entry;
    const family = this.familyRecord ??= {role:'family',name:`The ${facts.family} family`,realm:facts.realm,first:entry,last:entry};
    if (!this.people.includes(family)) this.people.push(family);
    family.last = entry;
  }

  updateMood({type,details,id}) {
    if (type === 'battle' && details.winner !== id && ++this.battleLosses >= 2 && this.mood !== 'ruthless') {
      this.mood = 'suspicious';
    }
    if (details.countryId === id && details.eventId === 'revolt-battle' && details.contained) this.mood = 'ruthless';
  }

  familyBeat(facts) {
    const {entry,era,capital,id} = facts;
    const words = key => renderStoryText(this.story,`book.bonds.${key}`,{...facts,trade:era.trade});
    if (!this.familyLoss && entry.details.territoryChanges?.some(move => move.from === id && move.name === this.familyHome)) {
      this.familyLoss = true;
      this.familyRecord.status = 'Displaced from ' + this.familyHome;
      return words('familyLoss');
    }
    if (entry.details.eventId === 'realm-fallen' && entry.details.countryId === id && this.familyYear != null) {
      return words('familyEnding');
    }
    if (this.familyEra === era || !['realm','war','court','settle','event','history','research','rename'].includes(entry.type)) return null;
    const descendants = this.familyYear != null && entry.year - this.familyYear >= 25;
    this.familyHome ??= capital;
    this.familyYear = entry.year;
    this.familyEra = era;
    if (descendants && !facts.fresh('family descendants')) return null;
    return words(descendants ? 'descendants' : 'family');
  }

  foreignLetter(facts, direction) {
    const {entry,details} = facts;
    if (details.eventId !== 'war-declared' || !facts.foreignEnvoy) return null;
    const key = details.warId ?? entry.id;
    if (this.foreignLetters.has(key)) return null;
    this.foreignLetters.add(key);
    const context = {...facts,foreignCourt:facts.otherRuler ?? facts.other};
    const path = `book.interludes.${details.brokenOath ? 'oath' : direction}`;
    const variants = renderStoryText(this.story,path,context);
    const start = facts.nextVariant(path);
    const salutation = `To ${context.foreignCourt}.`;
    const heading = renderStoryText(this.story,'book.interludes.heading',context);
    for (let step = 0; step < variants.length; step++) {
      const index = (step + start) % variants.length;
      if (facts.fresh(`${path}.${index}`)) {
        this.lastLetter = timeOf(entry);
        return {heading,text:variants[index]};
      }
    }
    const report = spareStoryLine(this.story,'book.interludes.followups',context);
    const now = timeOf(entry);
    if (!report && now - this.lastLetter < 22 * 12) return null;
    const body = report ? [report,spareStoryLine(this.story,'book.interludes.postscripts',context)] :
      [spareStoryLine(this.story,'book.later.letters',context)];
    if (!body[0]) return null;
    this.lastLetter = now;
    return {heading,text:[salutation,details.brokenOath ? 'The oath is broken.' : '',...body].filter(Boolean).join(' ')};
  }

  chapterTitle(facts, reason, topic) {
    // Each candidate refers to the recorded event that opened the chapter.
    const candidate = ({
      opening:() => renderStoryText(this.story,'book.titles.opening',facts),
      capital:() => `The Breach at ${topic}`,
      war:() => `The War at ${topic}`,
      truce:() => `The Truce at ${topic}`,
      reign:() => `Under ${facts.ruler} at ${topic}`,
      era:() => `The ${facts.era.name} at ${topic}`,
      decade:() => `${topic} Under ${facts.ruler}`,
    })[reason]();
    const title = chapterTitleCase(candidate);
    if (!this.chapterTitles.has(title)) return title;
    const dated = `${title} in ${dateOf(timeOf(facts.entry)).slice(4)}`;
    return this.chapterTitles.has(dated) ? `${title} in ${dateOf(timeOf(facts.entry))}` : dated;
  }

  chapterLead(facts, previous, war) {
    if (!previous) return {reason:'opening'};
    const event = facts.details.eventId;
    if (event === 'succession') this.chapterAccession = facts;
    if (timeOf(previous.entry) === timeOf(facts.entry)) return null;
    if (this.chapterAccession || facts.reign !== previous.reign) {
      const accession = this.chapterAccession;
      this.chapterAccession = null;
      return {reason:'reign',accession};
    }
    if (facts.era !== previous.era) return {reason:'era'};
    if (facts.ownCapitalFell) return {reason:'capital'};
    const closedFront = facts.type === 'battle' && this.reign === 1 && war?.battles === 5 &&
      war.attackerWins === 0 && war.minRatio >= 4;
    if (closedFront) return {reason:'truce',closedFront:true};
    const span = timeOf(facts.entry) - this.pages.at(-1).opened;
    if (span < (this.reign === 1 ? 12 : 36)) return null;
    if (event === 'war-ended') return {reason:'truce'};
    if (event === 'war-declared') return {reason:'war'};
    if (Math.floor(previous.entry.year / 10) !== Math.floor(facts.entry.year / 10)) return {reason:'decade'};
    return null;
  }

  chapterPage(facts, previous, war) {
    const lead = this.chapterLead(facts,previous,war);
    const last = this.pages.at(-1);
    const now = timeOf(facts.entry);
    if (lead) {
      const {reason,accession} = lead;
      const context = accession ?? facts;
      const topic = (reason === 'truce' ? war?.lastPlace ?? facts.details.territoryTaken?.at(-1) ?? war?.firstPlace
        : reason === 'war' || reason === 'capital' ? context.place : context.capital) ?? context.capital;
      const epigraphFacts = {...facts,chapterTopic:topic};
      const closure = lead.closedFront ? facts.nextVariant('closed front epigraph') : Infinity;
      const closedFrontPath = closure < this.story.book.closedFrontEpigraphs.length ? `book.closedFrontEpigraphs.${closure}` : '';
      const title = closedFrontPath ? chapterTitleCase(renderStoryText(this.story,`${closedFrontPath}.title`,epigraphFacts)) :
        this.chapterTitle(context,reason,topic);
      this.chapterTitles.add(title);
      const eraPath = `eras.${this.story.eras.indexOf(facts.era)}`;
      let epigraph = '', attribution = '';
      if (closedFrontPath) {
        epigraph = renderStoryText(this.story,`${closedFrontPath}.words`,epigraphFacts);
        attribution = renderStoryText(this.story,`${closedFrontPath}.source`,epigraphFacts);
      } else if (facts.fresh(eraPath)) {
        epigraph = renderStoryText(this.story,`${eraPath}.epigraph`,facts);
        attribution = renderStoryText(this.story,`${eraPath}.epigraphSource`,facts);
      } else if (topic) {
        const slot = facts.nextVariant('chapter epigraph');
        if (slot < this.story.book.epigraphs.length) {
          epigraph = takeStoryLine(this.story,'book.epigraphs',epigraphFacts,slot);
          attribution = takeStoryLine(this.story,'book.epigraphSources',epigraphFacts,slot);
        } else if (this.chapter + 1 - this.epigraphChapter >= 3 || reason === 'capital') {
          const later = facts.nextVariant('book.later.epigraphs');
          if (later < this.story.book.later.epigraphs.length) {
            [epigraph,attribution] = takeStoryLine(this.story,'book.later.epigraphs',epigraphFacts,later);
          }
        }
      }
      if (epigraph) this.epigraphChapter = this.chapter + 1;
      this.pages.push({ruler:context.ruler,reign:context.reign,chapter:++this.chapter,part:1,opened:now,title,epigraph,attribution,topic,reason,scenes:[]});
    } else if (last.scenes.length >= scenesPerPage) {
      this.pages.push({...last,part:last.part + 1,scenes:[]});
    }
    return this.pages.at(-1);
  }

  trackWar(facts, record) {
    const {details,place} = facts;
    if (details.warId == null) return null;
    let war = this.wars.get(details.warId);
    if (!war) {
      war = {firstPlace:place,battles:0,attackerWins:0,minRatio:Infinity,frontChanges:0};
      this.wars.set(details.warId,war);
    }
    if (details.eventId === 'front-moved') {
      war.frontChanges++;
      if (war.theater && facts.theater && war.theater !== facts.theater) {
        facts.previousTheater = war.theater.front;
        facts.originOnPreviousFront = war.position === details.originName;
      }
      if (facts.theater) war.theater = facts.theater;
      war.position = place;
    }
    if (record) {
      war.battles++;
      war.attackerWins += Number(details.winner === details.attacker);
      war.lastPlace = place;
      war.position = place;
      if (facts.theater) war.theater = facts.theater;
      const {attackSize,defenseSize} = details;
      if (attackSize > 0 && defenseSize > 0) {
        war.minRatio = Math.min(war.minRatio,defenseSize / attackSize);
        war.attackMin = Math.min(war.attackMin ?? Infinity,attackSize);
        war.attackMax = Math.max(war.attackMax ?? 0,attackSize);
        war.defenseMin = Math.min(war.defenseMin ?? Infinity,defenseSize);
        war.defenseMax = Math.max(war.defenseMax ?? 0,defenseSize);
      }
    }
    return war;
  }

  scenePacing(facts, beats, war, record, otherId, direction) {
    const {details,type} = facts;
    let spotlight = !!beats.length || !!facts.battleEpisode || facts.capitalFell || details.eliminated != null ||
      ['succession','realm-fallen','revolt-independence','revolt-battle'].includes(details.eventId) || type === 'victory';
    let routine;
    const muster = record && casualtyContext(this.story,facts,record);
    if (record) {
      const capture = record.kind === 'capture' || record.kind === 'defeat';
      if (record.unopposed) record.unopposedNote = facts.fresh('unopposed occupation');
      const ownLoss = details.winner === facts.id ? details.winnerCasualties : details.loserCasualties;
      const firstHeavyAction = war?.battles === 1 && ownLoss >= 2000;
      spotlight ||= capture || firstHeavyAction;
      if (!spotlight) routine = {...record,type:'battle',
        key:`battle:${details.warId ?? otherId}:${war?.frontChanges}:${record.place}:${record.kind}`};
    } else if (details.eventId === 'supply-loss' && !spotlight && facts.place != null) {
      routine = {type:'supply',place:facts.place,lost:details.lost,key:`supply:${facts.place}`};
    }
    const paragraphs = storyDraft(this.story,facts,direction,record,spotlight) ?? [facts.narrativeEntry];
    if (muster) {
      paragraphs.push(muster);
      facts.markAuthored();
    }
    if (routine && paragraphs.length > 1) routine = null;
    return {spotlight,routine,paragraphs:[...paragraphs,...beats]};
  }

  advancePlots(facts, otherId) {
    const {type, details, id} = facts;
    const {eventId, warId} = details;
    const now = timeOf(facts.entry);
    const beats = [];
    const beat = (key, extra) => {
      if (facts.fresh(`plot.${key}`)) beats.push(renderStoryText(this.story,`scenes.continuity.plots.${key}`,{...facts,...extra}));
    };

    const {place,front} = facts;
    if (eventId === 'front-moved') {
      if (front === 'southern Italy' && facts.terrain !== 'crossing') beat('italianRoad');
      if (place === 'the lower Volga steppe' || details.originName === 'the lower Volga steppe') beat('steppe');
    }
    if (eventId === 'capital-moved') {
      if (this.lastLostSeat) this.courtRelocatedAt = now;
      if (this.lastLostSeat && facts.fresh('evacuation hearing')) {
        beats.push(...renderStoryText(this.story,'book.disasters.relief',{...facts,oldCapital:this.lastLostSeat}));
      }
      this.lastLostSeat = null;
      if (this.familyHome && this.familyHome !== facts.capital) beat('newCapital');
    }
    if (type === 'rename') beat('newName');
    if (eventId === 'revolt-started') {
      const earlier = this.placesInRevolt.get(place) ?? 0;
      this.placesInRevolt.set(place,earlier + 1);
      if (earlier === 2) beat('revoltReturns');
    }
    if (eventId === 'supply-loss' && place && details.lost > 0) {
      const lost = (this.supplyByPlace.get(place) ?? 0) + details.lost;
      this.supplyByPlace.set(place,lost);
      if (details.limit < 3000 && lost > 5000) beat('lastSupply');
      const incident = this.supplyIncidents.get(place);
      const report = incident && now - incident.last <= 1 && now - incident.first < 6
        ? incident : {first:now,ids:[],losses:0,described:false};
      report.last = now;
      report.ids.push(facts.entry.id);
      report.losses += details.lost;
      this.supplyIncidents.set(place,report);
      if (report.losses >= 50000 && !report.described) {
        report.described = true;
        facts.supplyCovered = report.ids.slice(0,-1);
        const supplyLosses = countText(report.losses), supplyLimit = countText(details.limit);
        const supplyPeriod = report.first === now ? dateOf(now) : `${dateOf(report.first)}–${dateOf(now)}`;
        if (facts.fresh('major supply disaster')) {
          beats.push(...renderStoryText(this.story,'book.disasters.supply',{...facts,supplyLosses,supplyLimit,supplyPeriod}));
        } else if (facts.fresh('second supply disaster')) {
          beats.push(...renderStoryText(this.story,'book.disasters.supplyLater',{...facts,supplyLosses,supplyLimit,supplyPeriod}));
        } else beats.push(`The losses from supply limits at ${place} totaled ${supplyLosses} (${supplyPeriod}). The last supply ceiling there was ${supplyLimit}.`);
      }
    }

    if (otherId && facts.otherRuler) {
      const formerForeignRuler = this.foreignRulers.get(otherId);
      if (formerForeignRuler && formerForeignRuler !== facts.otherRuler) {
        const context = {...facts,formerForeignRuler};
        const turnover = spareStoryLine(this.story,'book.bonds.foreignTurnover',context);
        if (turnover) beats.push(turnover);
      }
      this.foreignRulers.set(otherId,facts.otherRuler);
    }
    const terminal = eventId === 'succession' || eventId === 'realm-fallen' && details.countryId === id;
    if (details.effect === 'charm' && facts.fresh('court scandal arc')) {
      this.courtSecret = {keeper:facts.keeper,envoy:facts.envoy,rival:facts.rival,chancellor:facts.chancellor,
        marshal:facts.marshal,stage:0,next:now,linked:this.commandChallenge?.stage >= 6};
    } else if (this.courtSecret && (this.courtSecret.next <= now || terminal)) {
      const secret = this.courtSecret;
      if (terminal) {
        beat(eventId === 'succession' ? 'scandalSuccession' : 'scandalFall',{...secret,newRoleHolder:facts.ruler});
        this.courtSecret = null;
      } else if (secret.stage === 0) {
        beats.push(renderStoryText(this.story,'scenes.continuity.phrases.keepSecret',{...facts,...secret}));
        secret.stage = 1;
        secret.next = now + 3;
      } else if (secret.stage === 1) {
        beat(secret.linked ? 'scandalHearing' : 'scandalHearingUnlinked',secret);
        if (secret.linked && this.commandChallenge) this.commandChallenge = null;
        secret.stage = 2;
        secret.next = now + 10;
      } else {
        beat('scandalVerdict',secret);
        if (facts.chancellor === secret.chancellor) this.chancellorRetirement = now + 6;
        this.courtSecret = null;
      }
    }

    if (type === 'battle') {
      const bond = (key, extra) => beats.push(renderStoryText(this.story,`book.bonds.${key}`,{...facts,...extra}));
      if (!this.marshalBond) {
        this.marshalBond = true;
        if (facts.fresh('riverboat rescue')) bond('marshal');
      }
      const won = details.winner === id;
      const taken = details.territoryChanges?.find(change => change.to === id && change.name);
      if (taken && this.lostProvinces.delete(taken.name)) beat('recovered');
      if (!won && !this.commandReviewed) {
        this.commandReviewed = true;
        this.censure = {marshal:facts.marshal,remaining:2};
        facts.marshalAuthority = {marshal:facts.marshal,action:'suspended'};
        if (this.reign === 1) {
          beat('censure');
          if (facts.fresh('chair censure')) bond('censure');
        } else beats.push(`After the defeat at ${place}, ${facts.ruler} suspended ${facts.marshal}’s right to appoint officers.`);
      } else if (this.censure?.marshal === facts.marshal && --this.censure.remaining === 0) {
        this.censure = null;
        if (won) {
          facts.marshalAuthority = {marshal:facts.marshal,action:'restored'};
          if (this.reign === 1) {
            beat('restored');
            if (facts.fresh('chair restored')) bond('restored');
          } else beats.push(`${facts.ruler} restored ${facts.marshal}’s right to appoint officers after the defense of ${place}.`);
        }
        else {
          const formerMarshal = this.cast.marshal;
          const newMarshal = this.replacementMarshal;
          facts.marshalAuthority = {marshal:formerMarshal,action:'dismissed'};
          beat('dismissed',{formerMarshal,newMarshal});
          if (this.reign === 1 && facts.fresh('chair dismissed')) bond('dismissed',{oldMarshal:formerMarshal,newMarshal});
          else beats.push(`After the setback at ${place ?? facts.front}, ${facts.ruler} removed Marshal ${formerMarshal}. The command passed to ${newMarshal}.`);
          this.activePeople.get('marshal').status = 'Dismissed';
          this.recordPerson('marshal',newMarshal,facts.entry,facts.realm);
          this.cast.marshal = newMarshal;
          if (!this.commandPlotStarted) {
            this.commandPlotStarted = true;
            this.commandChallenge = {stage:0,next:facts.entry.year * 12 + facts.entry.month + 12};
          }
        }
      }
      const lost = details.territoryChanges?.find(change => change.from === id && change.name);
      if (lost) this.lostProvinces.add(lost.name);
      if (facts.ownCapitalFell) {
        this.lastLostSeat = lost.name;
        if (facts.fresh('capital breached')) beats.push(...renderStoryText(this.story,'book.disasters.capital',facts));
        else if (details.eliminated == null) {
          const slot = facts.nextVariant('book.disasters.laterCapitals');
          if (slot < this.story.book.disasters.laterCapitals.length) {
            beats.push(...takeStoryLine(this.story,'book.disasters.laterCapitals',facts,slot));
          }
        }
      }
      if (lost && details.loserCasualties >= 10000) beat('majorDefeat');
      if (lost && otherId && !this.grudges.size && !this.usedBeats.has('plot.grudgeBegins')) {
        this.grudges.set(otherId,lost.name);
        beat('grudgeBegins',{grudgePlace:lost.name});
      }
      if (warId != null) {
        const supply = this.provisioning.get(warId) ?? {battles:0,otherId};
        supply.battles++;
        if (supply.battles === 2 && !this.supplyPlotStarted) {
          this.supplyPlotStarted = true;
          supply.sponsor = facts.chancellor;
          supply.person = this.activePeople.get('chancellor');
          beat('levyGranted');
        }
        this.provisioning.set(warId,supply);
      }
    }

    if (eventId === 'revolt-started' && this.grudges.size) {
      const [enemy,grudgePlace] = this.grudges.entries().next().value;
      beat('grudgeRevolt',{grudgePlace});
      this.grudges.delete(enemy);
    } else if (eventId === 'war-ended' && this.grudges.has(otherId)) {
      beat('grudgePeace',{grudgePlace:this.grudges.get(otherId)});
      this.grudges.delete(otherId);
    }
    if (eventId === 'war-ended' || eventId === 'war-ended-fall' || eventId === 'realm-fallen') {
      for (const [war,supply] of this.provisioning) {
        const ended = eventId === 'realm-fallen' ? details.countryId === id || supply.otherId === otherId : war === warId;
        if (!ended) continue;
        if (supply.sponsor) beat(eventId === 'war-ended' ? 'contractsEnd' : 'contractsCollapse',{
          formerChancellor:supply.sponsor,
        });
        if (supply.person) supply.person.note = {text:'Called to account for wartime supplies',entry:facts.entry};
        if (eventId === 'war-ended' && supply.sponsor === facts.chancellor && !this.creditPlotStarted) {
          this.creditPlotStarted = true;
          this.creditCrisis = {stage:0,next:facts.entry.year * 12 + facts.entry.month};
        }
        this.provisioning.delete(war);
      }
    }
    if (eventId === 'war-ended' && otherId) this.truces.set(otherId,{expiry:facts.truce?.expiry,expired:false});
    if (eventId === 'truce-expired' && this.truces.has(otherId)) {
      const truce = this.truces.get(otherId);
      facts.expiryAlreadyTold = truce.expiry === dateOf(now);
      truce.expired = true;
    }
    if (eventId === 'war-declared' && this.truces.get(otherId)?.expired) {
      const line = spareStoryLine(this.story,'scenes.continuity.plots.renewedWar',facts);
      if (line) beats.push(line);
      this.truces.delete(otherId);
    }
    this.advanceCourtArcs(facts,beats);
    if (this.reign === 1 && now - this.reignStarted >= 14 * 12 && facts.fresh('the first court grows old')) {
      beats.push(renderStoryText(this.story,'book.bonds.olderCourt',facts));
    }
    if (this.chancellorRetirement != null && now >= this.chancellorRetirement) {
      this.chancellorRetirement = null;
      const newRoleHolder = this.newCourtier('accounts');
      beats.push(renderStoryText(this.story,'book.bonds.retirement',{...facts,newRoleHolder}));
      this.activePeople.get('chancellor').status = 'Retired';
      this.recordPerson('chancellor',newRoleHolder,facts.entry,facts.realm);
      this.cast.chancellor = newRoleHolder;
    }
    return beats;
  }

  advanceCourtArcs(facts, beats) {
    const {type,details,entry} = facts;
    const now = entry.year * 12 + entry.month;
    const write = key => beats.push(renderStoryText(this.story,`book.bonds.${key}`,facts));
    const command = this.commandChallenge;
    if (command && now >= command.next) {
      if (command.stage === 0 && (details.eventId === 'war-declared' || type === 'battle')) {
        write('marshalChallenged');
        command.stage = 1;
        command.next = now + 12;
      } else if (command.stage === 1 && type === 'battle') {
        write('marshalWitness');
        command.stage = 2;
      } else if (command.stage === 2 && details.eventId === 'war-ended') {
        write('marshalAnswer');
        command.stage = 3;
        command.next = now + 30;
      } else if (command.stage === 3 && (details.eventId === 'war-declared' || type === 'truce')) {
        write('marshalPledge');
        command.stage = 4;
        command.next = now + 8;
      } else if (command.stage === 4 && ['court','truce','research'].includes(type)) {
        write('marshalInquiry');
        command.stage = 5;
        command.next = now + 12;
      } else if (command.stage === 5 && ['court','truce','research'].includes(type)) {
        write('marshalLimit');
        command.stage = 6;
        command.next = now + 36;
      } else if (command.stage === 6) {
        write('marshalAudit');
        command.stage = 7;
        command.next = now + 48;
      } else if (command.stage === 7) {
        write('marshalNewOrder');
        command.stage = 8;
        command.next = now + 72;
      } else if (command.stage === 8) {
        write('marshalResolves');
        this.commandChallenge = null;
      }
    }
    const credit = this.creditCrisis;
    if (credit && now >= credit.next) {
      if (credit.stage === 0) {
        write('creditOffered');
        credit.stage = 1;
        credit.next = now + 30;
      } else if (credit.stage === 1 && ['court','truce','research'].includes(type)) {
        write('familyCredit');
        write('creditExposed');
        credit.stage = 2;
        credit.next = now + 24;
      } else if (credit.stage === 2 && ['court','truce','research'].includes(type)) {
        write('creditSettled');
        write('familyPaid');
        this.creditCrisis = {stage:3,next:now + 72};
      } else if (credit.stage === 3 && ['court','truce','research'].includes(type)) {
        write('familyReceipt');
        this.creditCrisis = null;
      }
    }
    this.advancePoliticalConflict(facts,beats);
  }

  advancePoliticalConflict(facts, beats) {
    const {entry,details,type} = facts;
    const now = timeOf(entry);
    const accession = details.eventId === 'succession';
    const final = details.eventId === 'realm-fallen' && details.countryId === facts.id || type === 'victory';
    const publish = (arc,stage,passage) => {
      (facts.courtScenes ??= []).push({reign:arc.reign,opened:arc.opened,title:arc.title,stage});
      beats.push(passage);
    };
    const show = arc => {
      const stage = courtConflictStages[arc.stage];
      const cast = {...facts,...arc.cast};
      const passage = arc.path ? renderStoryText(this.story,`${arc.path}.${stage}`,cast) :
        ({
          opening:`${cast.chancellor} challenged ${cast.marshal} over control of the ${arc.subject}. Each had brought people who would leave the court poorer if the other won.`,
          pressure:`The next request for the ${arc.subject} came from a household ${cast.marshal} owed a favor. “Explain the price to them yourself,” said ${cast.chancellor}.`,
          decision:`${facts.ruler} let ${cast.chancellor} set the price of the ${arc.subject}. ${cast.marshal} kept the right to decide which districts were heard first.`,
          aftermath:`Several households came back to ask ${cast.marshal} what they owed for being heard first. By then ${cast.chancellor} had posted the answer at the gate.`,
        })[stage];
      publish(arc,stage,passage);
      arc.next = now + [5,10,arc.aftermathAfter,0][arc.stage++];
      if (arc.stage === courtConflictStages.length) {
        this.politicalConflict = null;
        this.nextPoliticalConflict = now + 8 * 12;
      }
    };
    const start = pool => {
      const slot = facts.nextVariant(pool);
      const definition = storyPath(this.story,pool)[slot];
      if (!definition && !accession) {
        this.nextPoliticalConflict = Infinity;
        return;
      }
      const subject = ['payment chest','road patrol','river toll','reserve horses','market guard'][facts.reign % 5];
      const arc = {
        title:definition?.title ?? `Custody of the ${subject}`, subject,
        path:definition && `${pool}.${slot}`, stage:0, next:now, opened:entry.id, reign:facts.reign,
        aftermathAfter:definition?.aftermathAfter ?? 15,
        cast:{chancellor:facts.chancellor,marshal:facts.marshal,keeper:facts.keeper,rival:facts.rival},
      };
      if (!accession) this.aftershockSeeded = true;
      this.politicalConflict = arc;
      show(arc);
    };
    if (accession || final) {
      const old = this.politicalConflict;
      if (old) {
        const claim = old.title.toLowerCase();
        const ending = final ? `With the court dispersed, ${old.cast.chancellor} could find no one to hear the case over ${claim}.` :
          `${old.cast.chancellor} brought the papers on ${claim} to the new audience. ${facts.ruler} made room for the petitioners in the new hearing.`;
        publish(old,'interrupted',ending);
        this.politicalConflict = null;
      }
      if (accession) start('book.courtConflicts');
      return;
    }
    // Mundane dates remain available for the court, but a notice that was already
    // given in the truce should not become a new printed date just to host a scene.
    if (details.eventId === 'truce-expired' || facts.reign === 1) return;
    if (this.politicalConflict && now >= this.politicalConflict.next) {
      show(this.politicalConflict);
    } else if (!this.politicalConflict && !this.aftershockSeeded && now >= this.nextPoliticalConflict) {
      start('book.courtAftershocks');
    }
  }

  addScene(snapshot) {
    const {entry, reign, ruler} = snapshot;
    const {details, type, year} = entry;
    const story = this.story;
    const era = storyEraAt(year,story);
    const otherId = details.rivalId && details.rivalId !== this.archive.id ? details.rivalId :
      details.realmIds?.find(id => id !== this.archive.id);
    const formerReign = this.reign;
    const formerMood = this.mood;
    const formerKeeper = this.cast.keeper;
    const location = narrativeLocation(story,snapshot);
    const cast = this.roles(reign,otherId,snapshot,storyPlaceName(location.aliases,snapshot.otherCapital));
    const selections = new Map();
    let authored = false;
    const markAuthored = () => { authored = true; };
    const fresh = key => {
      if (this.usedBeats.has(key)) return false;
      this.usedBeats.add(key);
      return true;
    };
    const nextVariant = path => {
      if (!selections.has(path)) {
        const index = this.rotations.get(path) ?? 0;
        selections.set(path,index);
        this.rotations.set(path,index + 1);
      }
      return selections.get(path);
    };
    const facts = {...snapshot,...cast,...location,type,era,id:this.archive.id,family:this.family,nextVariant,fresh,markAuthored};
    const cultureFor = name => story.factions?.[name]?.culture;
    this.realmCulture ??= cultureFor(snapshot.realm);
    facts.ruler = this.leaderName(facts.ruler,storyPlaceName(location.aliases,snapshot.rulerPlace),this.realmCulture);
    facts.otherRuler = this.leaderName(facts.otherRuler,storyPlaceName(location.aliases,snapshot.otherRulerPlace),cultureFor(snapshot.other));
    const nameRealm = name => factionName(story,name,this.polityLabel(name));
    const realmAliases = new Map();
    for (const name of [...(snapshot.names ?? []),snapshot.realm,snapshot.other,details.previousName,details.newName,
      details.allianceTarget,...(details.sides ?? []).map(side => side.name)].filter(Boolean)) {
      const label = this.polityLabel(name,name === snapshot.other ? facts.otherSeat : name === snapshot.realm ? facts.capital : undefined);
      if (label !== name) realmAliases.set(name,label);
    }
    facts.narrativeEntry = replaceStoryNames(facts.narrativeEntry,Object.fromEntries(realmAliases));
    this.recordCourt(facts,otherId,formerReign);
    facts.realm = nameRealm(facts.realm);
    facts.other = nameRealm(facts.other);
    for (const key of ['previousName','newName','allianceTarget']) {
      if (facts.details[key]) facts.details[key] = nameRealm(facts.details[key]);
    }
    for (const key of ['previousLeader','leader']) {
      if (facts.details[key]) facts.details[key] = this.leaderName(facts.details[key]);
    }
    if (details.leaders) facts.details.leaders = details.leaders.map(name => this.leaderName(name));
    if (details.sides) facts.details.sides = details.sides.map(side => ({...side,name:nameRealm(side.name),ruler:this.leaderName(side.ruler)}));
    this.updateMood(facts);
    facts.mood = this.mood;
    const last = this.scenes.at(-1);
    const season = storySeason(entry.month,snapshot.latitude);
    if (type === 'battle' || details.eventId === 'front-moved') facts.fieldCommander = this.fieldCommander(facts);
    const record = type === 'battle' ? battleRecord(facts) : null;
    facts.ownCapitalFell = !!(record && details.territoryChanges?.some((move,index) =>
      move.from === facts.id && facts.details.territoryChanges[index].name === facts.capital));
    const war = this.trackWar(facts,record);
    if (type === 'truce' && details.sides) facts.truce = truceReport(story,facts,war);
    if (details.eventId === 'succession') facts.formerKeeper = formerKeeper ?? 'The former keeper';
    const subject = storySubject(facts);
    const direction = details.eventId === 'war-declared' ? details.attacker === facts.id ? 'outgoing' : 'incoming' : '';
    if (direction) {
      facts.warSpark = nextVariant(`war spark.${direction}`);
    }
    const page = this.chapterPage(facts,last,war);
    const bridge = storyBridge(story,facts,last);
    const beats = this.advancePlots(facts,otherId);
    const politicalOpening = facts.courtScenes?.find(beat => beat.stage === 'opening');
    if (politicalOpening && page.part === 1 && page.scenes.length === 0 && page.reason !== 'capital') {
      const title = chapterTitleCase(politicalOpening.title);
      if (!this.chapterTitles.has(title)) {
        this.chapterTitles.add(title);
        page.title = title;
        page.titleEvent = entry.id;
      }
    }
    const now = timeOf(entry);
    this.campaignStarted ??= now;
    if (record && !record.unopposed && now - this.campaignStarted >= 25 * 12 && !facts.ownCapitalFell &&
      now - this.lastBattleEpisode >= 17 * 12) {
      const slot = nextVariant('book.later.battles');
      if (slot < story.book.later.battles.length) {
        facts.battleEpisode = takeStoryLine(story,'book.later.battles',facts,slot);
        this.lastBattleEpisode = now;
      }
    }
    const resettlement = details.field === 'farming' && now - this.courtRelocatedAt <= 15 * 12;
    const researchDue = this.reign === 1 ? details.level === 5 : resettlement || now - this.lastResearchEpisode >= 21 * 12;
    if (type === 'research' && researchDue && Object.hasOwn(story.book.later.research,details.field)) {
      facts.researchEpisode = spareStoryLine(story,`book.later.research.${details.field}`,facts);
      if (facts.researchEpisode) this.lastResearchEpisode = now;
    }
    const {spotlight,routine,paragraphs} = this.scenePacing(facts,beats,war,record,otherId,direction);
    if (paragraphs.length) {
      if (record && !record.unopposed && paragraphs.length > 1 && fresh(`weather.${season}`)) {
        paragraphs[0] += ' ' + renderStoryText(story,`book.weather.${season}`,facts);
      }
      if (direction && paragraphs.length > 1) {
        const speech = spareStoryLine(story,`scenes.war-declared.rulerMoods.${facts.mood}`,facts);
        if (speech) paragraphs.splice(2,0,`Later, in ${era.room}, ${speech}`);
      }
      const family = this.familyBeat(facts);
      if (family) {
        markAuthored();
        paragraphs[paragraphs.length - 1] += ' ' + family;
      }
    }
    const epitaphFacts = {...facts,previousRuler:facts.details.previousLeader};
    const epitaph = details.eventId === 'succession' ? (reign <= 3 ? [
      spareStoryLine(story,'book.epitaph.public',epitaphFacts),
      fresh(`epitaph.${formerMood}`) ? renderStoryText(story,`book.epitaph.streets.${formerMood ?? 'pragmatic'}`,epitaphFacts) : '',
    ].filter(Boolean) : [
      spareStoryLine(story,'book.later.epitaphs',epitaphFacts) || `${epitaphFacts.previousRuler} was commemorated at ${facts.capital} under the new seal of ${facts.ruler}.`,
    ]) : [];
    const interlude = this.foreignLetter(facts,direction);
    const moves = details.territoryChanges ?? [];
    const movement = moves.length ? moves[0].from === facts.id ? 'territory lost' : 'territory gained' : '';
    const advance = record && moves.length === 1 && paragraphs.length === 1 && !authored && !bridge &&
      !facts.capitalFell && !record.unopposed ? {...record,theater:facts.theater?.front} : null;
    const scene = {entry, reign, ruler:facts.ruler, backdrop:era.name, bridge, paragraphs, ...cast, mood:this.mood, era, subject,
      place:facts.place, previousTheater:facts.previousTheater, strategicCrossing:facts.strategicCrossing, fieldCommander:facts.fieldCommander,
      marshalAuthority:facts.marshalAuthority,courtScenes:facts.courtScenes,
      voices:storyVoices(story,facts,subject), index:this.scenes.length,
      spotlight,routine:authored || bridge ? null : routine,authored,epitaph:epitaph.length ? epitaph : null, interlude, season, truce:facts.truce,narrativeEntry:facts.narrativeEntry,
      expiryAlreadyTold:facts.expiryAlreadyTold,supplyCovered:facts.supplyCovered,advance,
      pageIndex:this.pages.length - 1, searchText:[entry.text, facts.narrativeEntry, type, subject, details.warId && 'war', details.eventId?.replaceAll('-',' '), movement,
        snapshot.place, ruler, snapshot.otherRuler, entry.year, page.title, ...domesticRoles.map(role => cast[role]),cast.foreignEnvoy,
        this.family, ...(snapshot.names ?? []), ...moves.map(move => move.name)].join(' ').toLowerCase()};
    page.scenes.push(scene);
    this.scenes.push(scene);
    if (details.eventId === 'realm-fallen' && details.countryId === this.archive.id) {
      for (const person of this.activePeople.values()) person.status = 'Court dissolved';
    }
  }
}
