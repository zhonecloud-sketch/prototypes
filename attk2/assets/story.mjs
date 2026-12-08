import {seededRandom} from './geography.mjs';
import {monthNames} from './simulation.mjs';

const storyEraFields = ['name','room','light','message','records','news','soldiers','travel','atmosphere','gathering','venue'];
const domesticRoles = ['keeper','envoy','marshal','chancellor','rival'];
const startingMoods = ['ambitious','cautious','proud','pragmatic'];
const rulerMoods = [...startingMoods,'suspicious','ruthless'];
const storySeasons = ['winter','spring','summer','autumn','tropical','unknown'];
const storyPlaceholder = /\{\{([a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)*)\}\}/g;
const storyPlaceholders = new Set([
  'realm','ruler','other','otherRuler','capital','place','keeper','envoy','formerKeeper','affectedRuler',
  'entry.text', ...storyEraFields.map(key => `era.${key}`),
  'details.previousLeader','details.previousName','details.newName','details.originName','details.leader',
  'details.field','details.eventTitle','details.joined','details.left','details.allianceTarget','details.battles','details.months',
  'side.ruler','side.name','side.otherWars','attacker.ruler','defender.ruler','proposingRuler','acceptingRuler',
  'adversary','declaration','reflection','shift','fallen','ending','outcome','army','tally','losses','decision',
  'allianceTarget','casualties','released','releaseList','provinceNames','reasons','aftermath','rebelTroops','rising',
  'lostTroops','change','question','eventTitle','stabilityChange','defeat','opening','dispatch','count','priorCount',
  'repetition','stamp','official','personal','truce.decision','truce.reasons',
  ...domesticRoles,'foreignEnvoy','provocation','rulerVoice','battleAftermath','stakes','fallout',
  'formerMarshal','newMarshal','formerChancellor','grudgePlace','elapsedTime','formerEra',
  'family','trade','weather','ground','season','previousRuler','oldMarshal','foreignCourt',
  'front','frontRoad','otherSeat','chapterTopic','researchWork',
]);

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
      return offset === 0 && prose.startsWith('the ') ? 'The ' + prose.slice(4) : prose;
    }).replace(/ {2,}/g,' ').trim();
  };
  return render(storyPath(story,path),path);
}

const storySubjects = ['founding','succession','territory','war','battle','truce','diplomacy','revolt',
  'illness','prosperity','knowledge','court','ending'];
const worldEffects = ['death','maimed','charm','epidemic','technology','revolt','stability','tide','happiness','treasury'];
const storyTemplateLists = [
  'scenes.realm-fallen.player','scenes.victory.player',
  'scenes.victory.otherWinner','scenes.recurring.openings','scenes.recurring.replies','styles.court.openings','styles.witness.openings',
  'scenes.battle.recurring.openings','scenes.battle.recurring.clashes','scenes.battle.recurring.replies',
  'scenes.war-declared.sparks.outgoing','scenes.war-declared.sparks.incoming',
  'book.epitaph.public','book.interludes.incoming','book.interludes.outgoing','book.montage.battle','book.montage.civil',
  'book.montage.diplomacy','book.montage.revolt',
];
const storyVariantGroups = ['campaign-start','war-declared','front-moved','war-ended-fall','battle','diplomacy',
  'war-ended','truce-expired','revolt','civil'];
const storyPhraseGroups = {
  'war-declared.phrases': ['adversary','outgoing','incoming','oathBroken'],
  'front-moved.phrases': ['shift'],
  'war-ended-fall.phrases': ['ending'],
  'battle.outcomes': ['capture','hold','repelled','defeat'],
  'battle.phrases': ['army','casualties','noCasualties','dispatch'],
  'diplomacy.decisions': ['swearAllegiance','receiveAllegiance','vassalage-refused','tributeEnds','tributeStops',
    'peaceRejectedByOther','peaceRejectedByRuler','allianceAgainstRealm','joinAlliance','alliance-dissolved','alliance-changed','joined','left'],
  'war-ended.decisions': ['negotiated','alliance','frontier','shortage','battles'],
  'war-ended.phrases': ['losses','released','redeployment','frontNumbers','addressRevolt','reinforce','noTransfer','transfers','rolls','duration','breathingSpace'],
  'revolt.outcomes': ['revolt-started','revolt-displaced','revolt-dispersed','contained','rebelVictory','independence','secession','moreTerritory'],
  'civil.changes': ['rename','capital-moved','settle','supply-loss'],
  'world-event.phrases': ['stabilityFell','stabilityRose'],
  'realm-fallen.phrases': ['conquered','lostLastProvince'],
  'recurring.phrases': ['dispatch'],
  'continuity.phrases': ['succession','keepSecret'],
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
  'recurring.phrases': ['repeatTally','newTally'],
  'continuity.bridges': ['time','era','reign','war'],
  'continuity.plots': ['expiredPeace','renewedWar'],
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
  for (const key of ['firstNames','familyNames','envoyNames']) list(story.cast?.[key],`cast.${key}`,plain);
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
  alternatives(story.book?.epigraphs,'book.epigraphs');
  alternatives(story.book?.epigraphSources,'book.epigraphSources');
  if (story.book.epigraphs.length !== story.book.epigraphSources.length) storyError('book.epigraphSources','Pair each epigraph with a source.');
  for (const [key,value] of Object.entries(story.places?.aliases ?? {})) plain(value,`places.aliases.${key}`);
  for (const [key,value] of Object.entries(story.factions ?? {})) {
    if (typeof value?.needs_the !== 'boolean') storyError(`factions.${key}`,'Set needs_the to true or false.');
  }
  for (const [index,theater] of (story.places?.theaters ?? []).entries()) {
    plain(theater.front,`places.theaters[${index + 1}].front`);
    plain(theater.road,`places.theaters[${index + 1}].road`);
    if (!Array.isArray(theater.bounds) || theater.bounds.length !== 4 || !theater.bounds.every(Number.isFinite)) {
      storyError('places.theaters','Expected four coordinate bounds.');
    }
  }
  for (const key of ['reign','era','truce','decade','reprise','repriseWar','repriseTruce']) alternatives(story.book?.titles?.[key],`book.titles.${key}`);
  alternatives(story.book?.interludes?.oath,'book.interludes.oath');
  for (const key of ['followups','postscripts']) alternatives(story.book?.interludes?.[key],`book.interludes.${key}`);
  for (const direction of ['incoming','outgoing']) {
    const path = `book.titles.war.${direction}`;
    const titles = storyPath(story,path);
    templates(titles,path);
    if (titles.length !== story.scenes['war-declared'].sparks[direction].length) {
      storyError(path,'Each declaration spark needs a chapter title.');
    }
  }
  for (const [group,keys] of Object.entries({
    titles:['opening'],
    'epitaph.streets':rulerMoods,
    bonds:['marshal','censure','restored','dismissed','family','descendants','familyLoss','familyCredit','familyPaid','familyReceipt',
      'creditOffered','creditExposed','creditSettled','marshalChallenged','marshalWitness','marshalAnswer',
      'marshalPledge','marshalInquiry','marshalLimit'],
    interludes:['heading'],
    weather:storySeasons,
    terrain:['crossing','shore','inland','unknown'],
  })) {
    for (const key of keys) template(storyPath(story,`book.${group}.${key}`),`book.${group}.${key}`);
  }
  for (const path of ['scenes.civil.research','scenes.realm-fallen.opponent','scenes.world-event.fallback',
    ...worldEffects.map(effect => `scenes.world-event.effects.${effect}`)]) {
    alternatives(storyPath(story,path),path,templates);
  }
  for (const style of ['court','witness']) {
    for (const key of ['heading','reflection']) template(story.styles?.[style]?.[key],`styles.${style}.${key}`);
    for (const subject of storySubjects) alternatives(story.styles?.subjects?.[subject]?.[style],`styles.subjects.${subject}.${style}`);
  }
  template(story.styles?.truce,'styles.truce');
  alternatives(story.styles?.repeated,'styles.repeated');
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

function storyName(seed, {firstNames,familyNames}, givenNames, surnames) {
  const random = seededRandom(`novel:${seed}`);
  const offset = Math.floor(random() * firstNames.length * familyNames.length);
  const given = availableName(firstNames,offset % firstNames.length,givenNames);
  const family = availableName(familyNames,Math.floor(offset / firstNames.length),surnames);
  if (!given || !family) storyError('cast','No distinct court name is available.');
  givenNames.add(nameKey(given));
  surnames.add(nameKey(family));
  return `${given} ${family}`;
}

function storyCast(seed, reign, names, givenNames = new Set(), surnames = new Set()) {
  const cast = {};
  for (const role of domesticRoles) cast[role] = storyName(`${seed}:${reign}:${role}`,names,givenNames,surnames);
  return cast;
}

function factionName(story, name) {
  if (!name || /^the\s/i.test(name)) return name;
  const needsArticle = story.factions?.[name]?.needs_the ??
    /^(?:Kingdom|Duchy|County|Principality|Sultanate|Khanate|Republic|Emirate) of | (?:Empire|Caliphate|Khanate|Sultanate|Dynasty|Republic|Confederation|Kingdom|Emirate)$/u.test(name);
  return needsArticle ? 'the ' + name : name;
}

function storyPlaceName(aliases, name) {
  return Object.hasOwn(aliases,name) ? aliases[name] : name;
}

function narrativeLocation(story, snapshot) {
  const {entry,longitude,theaterLatitude} = snapshot;
  const aliases = entry.year < 1850 ? story.places?.aliases ?? {} : {};
  const useName = name => storyPlaceName(aliases,name);
  const applyAliases = text => Object.entries(aliases).reduce((prose,[from,to]) => prose.replaceAll(from,to),text);
  const {details} = entry;
  const storyDetails = {...details};
  if (details.originName) storyDetails.originName = useName(details.originName);
  if (details.territoryTaken) storyDetails.territoryTaken = details.territoryTaken.map(useName);
  if (details.territoryChanges) storyDetails.territoryChanges = details.territoryChanges.map(move => ({...move,name:useName(move.name)}));
  const place = useName(snapshot.place), capital = useName(snapshot.capital);
  const theater = story.places?.theaters?.find(({bounds:[west,south,east,north]}) =>
    longitude >= west && longitude < east && theaterLatitude >= south && theaterLatitude < north);
  const front = theater?.front ?? place ?? 'the frontier';
  const frontRoad = theater?.road ?? (place ? `the road to ${place}` : 'the frontier road');
  return {aliases,details:storyDetails,place,capital,front,frontRoad,narrativeEntry:applyAliases(entry.text),
    otherSeat:useName(snapshot.otherCapital) ?? front};
}

function successionScenes(story, facts) {
  const keys = [facts.details.sudden ? 'suddenDeath' : 'death',facts.details.defending ? 'defending' : 'petitions','handover'];
  const passages = keys.map(key => renderStoryText(story,`scenes.succession.phrases.${key}`,facts));
  return Array.from({length:Math.max(...passages.map(pool => pool.length))},(_,index) =>
    passages.map(pool => pool[index % pool.length]));
}

function warScenes(story, facts) {
  const {id, other, otherRuler, details} = facts;
  const words = (key, values = facts) => renderStoryText(story,`scenes.war-declared.phrases.${key}`,values);
  const adversary = otherRuler ? words('adversary') : other;
  const direction = details.attacker === id ? 'outgoing' : 'incoming';
  const declaration = words(direction,{...facts,adversary}) + (details.brokenOath ? ' ' + words('oathBroken') : '');
  const reflection = rotateStoryLine(story,`scenes.war-declared.phrases.${details.brokenOath ? 'oathRecalled' : 'tiesAcrossBorder'}`,facts);
  const provocation = takeStoryLine(story,`scenes.war-declared.sparks.${direction}`,facts,facts.warSpark);
  return renderStoryText(story,'scenes.war-declared.variants',{...facts,declaration,reflection,provocation});
}

function battleOutcome(story, facts) {
  const {id, details} = facts;
  const key = details.winner === id ? details.attacker === id ? 'capture' : 'hold'
    : details.attacker === id ? 'repelled' : 'defeat';
  return renderStoryText(story,`scenes.battle.outcomes.${key}`,facts);
}

function battleContext(story, facts) {
  const {id, details} = facts;
  const losses = details.winner === id ? details.winnerCasualties : details.loserCasualties;
  const army = renderStoryText(story,'scenes.battle.phrases.army',facts);
  const tally = renderStoryText(story,`scenes.battle.phrases.${losses > 0 ? 'casualties' : 'noCasualties'}`,{
    ...facts,losses:losses?.toLocaleString('en-US'),
  });
  const outcome = battleOutcome(story,facts);
  return {...facts,army,tally,outcome};
}

function battleAftermath(story, facts) {
  const side = facts.details.winner === facts.id ? 'win' : 'loss';
  return spareStoryLine(story,`scenes.battle.aftermath.${side}`,facts,32);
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
  const stakes = rotateStoryLine(story,`scenes.diplomacy.pressure.${issue}`,facts);
  const fallout = rotateStoryLine(story,`scenes.diplomacy.fallout.${issue}`,facts);
  facts.montage = {decision};
  return renderStoryText(story,'scenes.diplomacy.variants',{...facts,decision,stakes,fallout});
}

function peaceMotive(side, opponent, gained) {
  if (side.revolt) return 'revolt';
  if (side.otherWars) return side.otherWars === 1 ? 'otherWar' : 'otherWars';
  const material = side.losses > opponent.losses * 1.25 ? -1 : opponent.losses > side.losses * 1.25 ? 1 : 0;
  if (gained && material && Math.sign(gained) !== material) return gained > 0 ? 'groundAtCost' : 'fewerLossesLessLand';
  if (gained) return gained > 0 ? 'territoryAhead' : 'territoryBehind';
  if (material) return material > 0 ? 'costAhead' : 'costBehind';
  if (side.balance < 0) return 'disadvantage';
  if (side.balance > 0) return 'advantage';
  return 'stalemate';
}

function truceReport(story, facts) {
  const {details} = facts;
  const [attacker, defender] = details.sides;
  const proposer = details.sides.find(side => side.id === details.proposer);
  const accepter = details.sides.find(side => side !== proposer);
  const decision = renderStoryText(story,`scenes.war-ended.decisions.${details.reason}`,{
    ...facts,attacker,defender,proposingRuler:proposer?.ruler,acceptingRuler:accepter?.ruler,
  });
  const words = (key, vars = {}) => renderStoryText(story,`scenes.war-ended.phrases.${key}`,{...facts,...vars});
  const list = new Intl.ListFormat('en-US');
  const motive = index => peaceMotive(details.sides[index],details.sides[1-index],
    details.sides[index].territoryDelta ?? (index ? -1 : 1) * details.territoryTaken.length);
  const firstMotive = motive(0);
  const reasons = details.sides.map((side,index) => {
    const key = motive(index);
    const path = `scenes.war-ended.motives.${key}`;
    return takeStoryLine(story,path,{...facts,side},facts.nextVariant(path) + (key === firstMotive ? index : 0));
  });
  const casualties = details.sides.filter(side => side.losses > 0)
    .map(side => words('losses',{side,losses:side.losses.toLocaleString('en-US')}));
  if (casualties.length) reasons.push(words('rolls',{casualties:list.format(casualties)}));
  const released = details.sides.filter(side => side.released > 0)
    .map(side => words('released',{side,released:side.released.toLocaleString('en-US')}));
  const aftermath = [];
  if (released.length) aftermath.push(words('redeployment',{releaseList:list.format(released)}));
  const [smaller,larger] = [...details.sides].sort((first,second) => first.released - second.released);
  if (larger.released >= 4 * Math.max(smaller.released,1) && (smaller.territoryDelta > 0 || smaller.otherWars)) {
    aftermath.push(words('frontNumbers'));
  }
  for (const side of details.sides) {
    if (side.revolt) aftermath.push(words('addressRevolt',{side}));
    else if (side.otherWars) aftermath.push(words('reinforce',{side}));
  }
  aftermath.push(words('noTransfer'));
  if (details.territoryTaken.length) aftermath.push(words('transfers',{provinceNames:list.format(details.territoryTaken)}));
  const withdrew = details.reason === 'frontier' || details.reason === 'shortage';
  aftermath.push(words(withdrew ? 'breathingSpace' : 'duration'));
  return {decision,reasons:reasons.join(' '),aftermath:aftermath.join(' ')};
}

function revoltScenes(story, facts) {
  const {id, details, place} = facts;
  let key = details.eventId;
  if (key === 'revolt-battle') key = details.contained ? 'contained' : 'rebelVictory';
  else if (key === 'revolt-independence') key = details.countryId === id ? 'independence' : 'secession';
  const words = (name, vars = {}) => renderStoryText(story,`scenes.revolt.outcomes.${name}`,{...facts,...vars});
  if (!Object.hasOwn(story.scenes.revolt.outcomes,key)) return null;
  let rising = words(key,{rebelTroops:details.defenseSize?.toLocaleString('en-US')});
  if (details.territoryChanges?.length > 1) {
    const provinceNames = details.territoryChanges.map(change => change.name).filter(name => name !== place).join(', ');
    rising += ' ' + words('moreTerritory',{provinceNames});
  }
  const fallout = rotateStoryLine(story,`scenes.revolt.fallout.${key}`,facts);
  facts.montage = {rising};
  return renderStoryText(story,'scenes.revolt.variants',{...facts,rising,fallout});
}

function civilScenes(story, facts) {
  const {type, details} = facts;
  const key = details.eventId ?? type;
  if (key === 'research') {
    const researchWork = story.scenes.civil.fields?.[details.field] ?? details.field;
    return renderStoryText(story,'scenes.civil.research',{...facts,researchWork});
  }
  if (!Object.hasOwn(story.scenes.civil.changes,key)) return null;
  const change = renderStoryText(story,`scenes.civil.changes.${key}`,{...facts,lostTroops:details.lost?.toLocaleString('en-US')});
  const question = rotateStoryLine(story,`scenes.civil.questions.${key}`,facts);
  facts.montage = {change,question};
  return renderStoryText(story,'scenes.civil.variants',{...facts,change,question});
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
  return renderStoryText(story,`scenes.world-event.${effect}`,context);
}

function storyVariants(story, facts) {
  const {details, type, id, realm, other} = facts;
  const words = (key, values = {}) => renderStoryText(story,`scenes.${key}`,{...facts,...values});
  switch (details.eventId) {
    case 'campaign-start': return words('campaign-start.variants',{
      rulerVoice:words(`campaign-start.rulerMoods.${facts.mood}`),
    });
    case 'succession': return successionScenes(story,facts);
    case 'realm-fallen': {
      if (details.countryId !== id) return words('realm-fallen.opponent');
      const defeat = words(other ? 'realm-fallen.phrases.conquered' : 'realm-fallen.phrases.lostLastProvince');
      return [words('realm-fallen.player',{defeat})];
    }
    case 'war-declared': return warScenes(story,facts);
    case 'front-moved': return words('front-moved.variants',{shift:words('front-moved.phrases.shift')});
    case 'war-ended-fall': {
      const ending = words('war-ended-fall.phrases.ending',{fallen:details.countryId === id ? realm : other});
      return words('war-ended-fall.variants',{ending});
    }
    case 'truce-expired': return words('truce-expired.variants');
  }
  switch (type) {
    case 'victory': return [words(details.countryId === id ? 'victory.player' : 'victory.otherWinner')];
    case 'battle': return words('battle.variants',{...battleContext(story,facts),battleAftermath:battleAftermath(story,facts)});
    case 'revolt': return revoltScenes(story,facts);
    case 'truce': return facts.truce ? words('war-ended.variants',facts.truce) : null;
    case 'court': return diplomacyScenes(story,facts);
    case 'event':
    case 'history': return worldEventScenes(story,facts);
    default: return civilScenes(story,facts);
  }
}

function continuingScenes(story, facts, variants, count, repetition, variantIndex) {
  const {type} = facts;
  const offset = count - (variants?.length ?? 0) - 1;
  const words = (key, vars = {}) => renderStoryText(story,`scenes.recurring.${key}`,{...facts,...vars});
  const path = `scenes.recurring.phrases.${repetition > 1 ? 'repeatTally' : 'newTally'}`;
  if (type === 'battle') {
    const context = battleContext(story,facts);
    const dispatch = renderStoryText(story,'scenes.battle.phrases.dispatch',context);
    const color = key => spareStoryLine(story,`scenes.battle.recurring.${key}`,{...context,dispatch},36);
    const clash = `${dispatch} ${context.tally} ${color('clashes')}`.trim();
    const closing = `${color('replies')} ${battleAftermath(story,facts)}`.trim();
    return [color('openings'),clash,closing].filter(Boolean);
  }
  const recurrence = takeStoryLine(story,path,facts,Math.floor(variantIndex / (variants?.length ?? 2)) + variantIndex);
  if (variants?.length) {
    const paragraphs = [...variants[variantIndex % variants.length]];
    paragraphs[paragraphs.length - 1] += ' ' + recurrence;
    return paragraphs;
  }
  const dispatch = facts.narrativeEntry;
  const openings = words('openings'), replies = words('replies');
  const opening = openings[offset % openings.length];
  const reply = replies[Math.floor(offset / openings.length) % replies.length];
  return [words('phrases.dispatch',{opening,dispatch,tally:recurrence}),reply];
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
  const months = (entry.year - previous.entry.year) * 12 + entry.month - previous.entry.month;
  const words = (key, extra) => rotateStoryLine(story,`scenes.continuity.bridges.${key}`,{...facts,...extra});
  if (era !== previous.era) return words('era',{formerEra:previous.era.name});
  if (months >= 24) {
    const number = new Intl.NumberFormat('en-US');
    const years = Math.floor(months / 12), remainder = months % 12;
    const elapsedTime = `${number.format(years)} years${remainder ? ` and ${remainder} month${remainder === 1 ? '' : 's'}` : ''}`;
    return words('time',{elapsedTime});
  }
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

function chapterReason(facts, previous) {
  if (!previous) return 'opening';
  if (facts.reign !== previous.reign) return 'reign';
  if (facts.era !== previous.era) return 'era';
  const event = facts.entry.details.eventId;
  if (event === 'war-declared') return 'war';
  if (event === 'war-ended') return 'truce';
  if (Math.floor(previous.entry.year / 10) !== Math.floor(facts.entry.year / 10)) return 'decade';
  return null;
}

function takeStoryLine(story, path, facts, offset) {
  const lines = storyPath(story,path);
  return renderStoryText(story,`${path}.${offset % lines.length}`,facts);
}

function rotateStoryLine(story, path, facts) {
  return takeStoryLine(story,path,facts,facts.nextVariant(path));
}

function spareStoryLine(story, path, facts, gap) {
  const length = storyPath(story,path).length;
  const start = facts.nextVariant(path);
  return facts.spare(path,() => {
    for (let step = 0; step < length; step++) {
      const index = (start + step) % length;
      if (facts.fresh(`${path}.${index}`,gap)) return takeStoryLine(story,path,facts,index);
    }
    return '';
  });
}

function returnNumber(number) {
  return ['First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth'][number - 1] ??
    `${number}${{one:'st',two:'nd',few:'rd'}[new Intl.PluralRules('en',{type:'ordinal'}).select(number)] ?? 'th'}`;
}

export function readStoryScene(scene, style, story) {
  if (style !== 'court' && style !== 'witness') return scene.paragraphs;
  const {subject, subjectIndex, index, repetition, truce} = scene;
  const phrase = takeStoryLine(story,`styles.subjects.${subject}.${style}`,scene,subjectIndex);
  const stamp = repetition > 1 ? takeStoryLine(story,'styles.repeated',scene,Math.floor(subjectIndex / 3)) + ' ' : '';
  const facts = {...scene,entry:{...scene.entry,text:scene.narrativeEntry},stamp,official:phrase,personal:phrase};
  const openings = renderStoryText(story,`styles.${style}.openings`,facts);
  return [renderStoryText(story,`styles.${style}.heading`,facts),openings[(index + Math.floor(index / 9)) % openings.length],
    ...(truce ? [renderStoryText(story,'styles.truce',facts),truce.aftermath] : []),
    renderStoryText(story,`styles.${style}.reflection`,facts)];
}

export function exportStoryText(novel, style = 'novel') {
  novel.update();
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
  let previousDate;
  for (const page of novel.pages) {
    if (page.part === 1) {
      heading(`Chapter ${page.chapter} ${page.title}`);
      paragraph(page.epigraph);
      paragraph(page.attribution);
      previousDate = undefined;
    }
    for (const scene of page.scenes) {
      const {year,month} = scene.entry;
      const date = `${monthNames[month]} ${year > 0 ? `${year} CE` : `${1 - year} BCE`}`;
      if (date !== previousDate) heading(date);
      previousDate = date;
      if (scene.bridge) paragraph(scene.bridge);
      const prose = readStoryScene(scene,style,novel.story);
      if (style === 'court' || style === 'witness') {
        heading(prose[0]);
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
    this.counts = new Map();
    this.repetitions = new Map();
    this.rotations = new Map();
    this.reign = null;
    this.cast = {};
    this.foreignEnvoys = new Map();
    this.foreignHouses = new Map();
    this.usedForeignHouses = new Set();
    this.leaderNames = new Map();
    this.grudges = new Map();
    this.provisioning = new Map();
    this.truces = new Map();
    this.courtSecret = null;
    this.chapter = 0;
    this.chapterTitles = new Set();
    this.titleReturns = new Map();
    this.epigraphs = new Set();
    this.epigraphSources = new Map();
    this.beatHistory = new Map();
    this.foughtWars = new Set();
    this.foreignLetters = new Set();
    this.letterTexts = new Set();
    this.people = [];
    this.activePeople = new Map();
    const surnames = story.cast.familyNames;
    this.family = surnames[Math.floor(seededRandom(`${this.seed}:family`)() * surnames.length)];
    this.pageIndex = 0;
  }

  update() {
    while (this.length < this.archive.events.length) {
      this.addScene(this.archive.events[this.length]);
      this.length++;
    }
  }

  roles(reign, otherId, snapshot, otherSeat) {
    const {other,ruler,otherRuler} = snapshot;
    if (this.reign !== reign) {
      this.reign = reign;
      this.givenNames = new Set([nameKey(ruler.split(' ')[0])]);
      this.surnames = new Set([nameKey(this.family)]);
      this.cast = storyCast(this.seed,reign,this.story.cast,this.givenNames,this.surnames);
      this.replacementMarshal = storyName(`${this.seed}:${reign}:relief`,this.story.cast,this.givenNames,this.surnames);
      this.foreignEnvoys.clear();
      this.censure = null;
      this.battleLosses = 0;
      this.mood = startingMoods[Math.floor(seededRandom(`${this.seed}:${reign}:ruler`)() * startingMoods.length)];
      this.marshalBond = false;
      this.commandChallenge = null;
      this.creditCrisis = null;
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
      const {firstNames,envoyNames} = this.story.cast;
      const salt = `${this.seed}:${reign}:foreign:${otherId}`;
      const start = Math.floor(seededRandom(`novel:${salt}`)() * firstNames.length);
      const given = availableName(envoyNames,start,this.givenNames) ?? availableName(firstNames,start,this.givenNames) ??
        availableName(firstNames.flatMap(first => firstNames.map(second => `${first}-${second}`)),start,this.givenNames);
      if (!given) storyError('cast','No distinct envoy name is available.');
      this.givenNames.add(nameKey(given));
      foreignEnvoy = `${given} ${house}`;
      this.foreignEnvoys.set(otherId,foreignEnvoy);
    }
    return {...this.cast,foreignEnvoy,mood:this.mood};
  }

  recordPerson(role, name, entry, realm) {
    const former = this.activePeople.get(role);
    if (former?.name === name) return former;
    const person = {role:role.startsWith('foreign:') ? 'foreignEnvoy' : role, name, realm, first:entry, last:entry};
    this.people.push(person);
    this.activePeople.set(role,person);
    return person;
  }

  leaderName(name, place) {
    if (name && place && !this.leaderNames.has(name)) this.leaderNames.set(name,`${name.split(' of ')[0]} of ${place}`);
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
    if (this.familyEra === era || !['realm','war','court','settle','event','history','research','rename'].includes(entry.type)) return null;
    const descendants = this.familyYear != null && entry.year - this.familyYear >= 25;
    this.familyHome ??= capital;
    this.familyYear = entry.year;
    this.familyEra = era;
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
      if (!facts.fresh(`${path}.${index}`,Infinity)) continue;
      const text = variants[index];
      const body = text.replace(salutation,'').trim();
      if (this.letterTexts.has(body)) continue;
      this.letterTexts.add(body);
      return {heading,text};
    }
    const followups = renderStoryText(this.story,'book.interludes.followups',context);
    const postscripts = renderStoryText(this.story,'book.interludes.postscripts',context);
    for (let step = 0; step < followups.length * postscripts.length; step++) {
      const report = followups[(step + start) % followups.length];
      const closing = postscripts[(Math.floor(step / followups.length) + start) % postscripts.length];
      const dispatch = `${details.brokenOath ? 'The oath is broken. ' : ''}${report} ${closing}`;
      if (this.letterTexts.has(dispatch)) continue;
      this.letterTexts.add(dispatch);
      return {heading,text:`${salutation} ${dispatch}`};
    }
    return null;
  }

  chapterTitle(facts, reason, direction, topic) {
    const path = `book.titles.${reason}`;
    const primary = reason === 'war' ? takeStoryLine(this.story,`${path}.${direction}`,facts,facts.warSpark) :
      reason === 'opening' ? renderStoryText(this.story,path,facts) : rotateStoryLine(this.story,path,facts);
    if (!this.chapterTitles.has(primary)) return primary;
    const reprise = reason === 'war' ? 'repriseWar' : reason === 'truce' ? 'repriseTruce' : 'reprise';
    const context = {...facts,chapterTopic:topic};
    const titles = renderStoryText(this.story,`book.titles.${reprise}`,context);
    const start = facts.nextVariant(`book.titles.${reprise}`);
    for (let offset = 0; offset < titles.length; offset++) {
      const title = titles[(start + offset) % titles.length];
      if (!this.chapterTitles.has(title)) return title;
    }
    const next = (this.titleReturns.get(topic) ?? 1) + 1;
    this.titleReturns.set(topic,next);
    return `The ${returnNumber(next)} Account from ${topic}`;
  }

  chapterPage(facts, previous, direction) {
    const reason = chapterReason(facts,previous);
    const last = this.pages.at(-1);
    if (reason) {
      const topic = facts.place ?? facts.details.territoryTaken?.at(-1) ?? (facts.other ? facts.otherSeat : facts.capital);
      const title = this.chapterTitle(facts,reason,direction,topic);
      this.chapterTitles.add(title);
      const eraPath = `eras.${this.story.eras.indexOf(facts.era)}`;
      let epigraph = renderStoryText(this.story,`${eraPath}.epigraph`,facts);
      let attribution = renderStoryText(this.story,`${eraPath}.epigraphSource`,facts);
      if (this.epigraphs.has(epigraph)) {
        epigraph = attribution = '';
        const context = {...facts,chapterTopic:topic};
        const options = renderStoryText(this.story,'book.epigraphs',context);
        const start = Math.floor(seededRandom(`${this.seed}:chapter:${facts.entry.id}`)() * options.length);
        for (let offset = 0; offset < options.length; offset++) {
          const index = (start + offset) % options.length;
          if (this.epigraphs.has(options[index]) || this.chapter - (this.epigraphSources.get(index) ?? -Infinity) < 4) continue;
          epigraph = options[index];
          attribution = takeStoryLine(this.story,'book.epigraphSources',context,index);
          this.epigraphSources.set(index,this.chapter);
          break;
        }
      }
      if (epigraph) this.epigraphs.add(epigraph);
      this.pages.push({ruler:facts.ruler,reign:facts.reign,chapter:++this.chapter,part:1,title,epigraph,attribution,scenes:[]});
    } else if (last.scenes.length >= scenesPerPage) {
      this.pages.push({...last,part:last.part + 1,scenes:[]});
    }
    return this.pages.at(-1);
  }

  scenePacing(facts, draft, beats, otherId, count, streak) {
    const {details,type} = facts;
    let spotlight = !!beats.length || facts.capitalFell || details.eliminated != null ||
      ['succession','realm-fallen','revolt-independence','revolt-battle'].includes(details.eventId) || type === 'victory';
    if (type === 'battle') {
      const war = details.warId ?? `opponent:${otherId}`;
      spotlight ||= !this.foughtWars.has(war) || !!details.territoryChanges?.length ||
        (details.winnerCasualties ?? 0) + (details.loserCasualties ?? 0) >= 2500;
      this.foughtWars.add(war);
      if (!spotlight) {
        const field = battleContext(this.story,facts);
        const dispatch = renderStoryText(this.story,'scenes.battle.phrases.dispatch',field);
        const color = spareStoryLine(this.story,'book.montage.battle',{...field,dispatch},12);
        return {spotlight:false,paragraphs:[`${dispatch} ${field.tally} ${color}`.trim()]};
      }
    }
    const paragraphs = draft();
    const civil = ['rename','settle'].includes(type) || details.eventId === 'supply-loss';
    const refusal = ['peace-rejected','vassalage-refused'].includes(details.eventId);
    const unrest = ['revolt-started','revolt-dispersed','revolt-displaced'].includes(details.eventId);
    const montage = civil && count > 1 ? 'civil' : streak && refusal ? 'diplomacy' : streak && unrest ? 'revolt' : null;
    if (montage && facts.montage && !spotlight) {
      const path = `book.montage.${montage}`;
      const paragraph = rotateStoryLine(this.story,path,{...facts,...facts.montage});
      const poolSize = storyPath(this.story,path).length;
      const close = count > poolSize ? ' ' + takeStoryLine(this.story,'scenes.recurring.phrases.repeatTally',facts,
        Math.floor((count - 1) / poolSize) - 1) : '';
      return {spotlight:false,paragraphs:[paragraph + close]};
    }
    return {spotlight,paragraphs:[...paragraphs,...beats]};
  }

  advancePlots(facts, otherId, count) {
    const {type, details, id} = facts;
    const {eventId, warId} = details;
    const beats = [];
    const beat = (key, extra) => beats.push(renderStoryText(this.story,`scenes.continuity.plots.${key}`,{...facts,...extra}));

    if (this.courtSecret && (type === 'truce' || type === 'war' || type === 'revolt' || eventId === 'succession')) {
      const path = eventId === 'succession' ? 'succession' : 'keepSecret';
      beats.push(renderStoryText(this.story,`scenes.continuity.phrases.${path}`,{...facts,...this.courtSecret}));
      this.courtSecret = null;
    }
    if (details.effect === 'charm' && count === 1) {
      this.courtSecret = {keeper:facts.keeper,envoy:facts.envoy,rival:facts.rival};
    }

    if (type === 'battle') {
      const bond = (key, extra) => beats.push(renderStoryText(this.story,`book.bonds.${key}`,{...facts,...extra}));
      if (!this.marshalBond) {
        this.marshalBond = true;
        bond('marshal');
      }
      const won = details.winner === id;
      if (!won && this.censure === null) {
        this.censure = 2;
        beat('censure');
        bond('censure');
      } else if (this.censure > 0 && --this.censure === 0) {
        if (won) {
          beat('restored');
          bond('restored');
        }
        else {
          const formerMarshal = this.cast.marshal;
          const newMarshal = this.replacementMarshal;
          beat('dismissed',{formerMarshal,newMarshal});
          bond('dismissed',{oldMarshal:formerMarshal,newMarshal});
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
      if (lost && otherId && !this.grudges.has(otherId)) {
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
    if (eventId === 'war-ended' && otherId) this.truces.set(otherId,false);
    if (eventId === 'truce-expired' && this.truces.has(otherId)) {
      const line = spareStoryLine(this.story,'scenes.continuity.plots.expiredPeace',facts,48);
      if (line) beats.push(line);
      this.truces.set(otherId,true);
    }
    if (eventId === 'war-declared' && this.truces.get(otherId)) {
      const line = spareStoryLine(this.story,'scenes.continuity.plots.renewedWar',facts,48);
      if (line) beats.push(line);
      this.truces.delete(otherId);
    }
    this.advanceCourtArcs(facts,beats);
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
    const optional = new Map();
    const index = this.scenes.length;
    const spare = (path,generate) => {
      if (!optional.has(path)) optional.set(path,generate());
      return optional.get(path);
    };
    const fresh = (key,gap) => {
      if (index - (this.beatHistory.get(key) ?? -Infinity) < gap) return false;
      this.beatHistory.set(key,index);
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
    const facts = {...snapshot,...cast,...location,type,era,id:this.archive.id,family:this.family,nextVariant,spare,fresh};
    facts.ruler = this.leaderName(facts.ruler,storyPlaceName(location.aliases,snapshot.rulerPlace));
    facts.otherRuler = this.leaderName(facts.otherRuler,storyPlaceName(location.aliases,snapshot.otherRulerPlace));
    this.recordCourt(facts,otherId,formerReign);
    facts.realm = factionName(story,facts.realm);
    facts.other = factionName(story,facts.other);
    for (const key of ['previousName','newName','allianceTarget']) {
      if (facts.details[key]) facts.details[key] = factionName(story,facts.details[key]);
    }
    for (const key of ['previousLeader','leader']) {
      if (facts.details[key]) facts.details[key] = this.leaderName(facts.details[key]);
    }
    if (details.leaders) facts.details.leaders = details.leaders.map(name => this.leaderName(name));
    if (details.sides) facts.details.sides = details.sides.map(side => ({...side,name:factionName(story,side.name),ruler:this.leaderName(side.ruler)}));
    this.updateMood(facts);
    facts.mood = this.mood;
    const last = this.scenes.at(-1);
    const season = storySeason(entry.month,snapshot.latitude);
    facts.weather = '';
    facts.ground = '';
    const weather = type === 'battle' || details.eventId === 'front-moved';
    if (weather && index - (this.lastSensory ?? -Infinity) >= 5) {
      facts.weather = renderStoryText(story,`book.weather.${season}`,facts);
      facts.ground = renderStoryText(story,`book.terrain.${snapshot.terrain ?? 'unknown'}`,facts);
      this.lastSensory = index;
    }
    if (type === 'truce' && details.sides) facts.truce = truceReport(story,facts);
    if (details.eventId === 'succession') facts.formerKeeper = formerKeeper ?? storyCast(this.seed,reign - 1,story.cast).keeper;
    const subject = storySubject(facts);
    const focus = otherId && (type === 'war' || type === 'battle' || type === 'truce') ? otherId : '';
    const direction = details.eventId === 'war-declared' ? details.attacker === facts.id ? 'outgoing' : 'incoming' : '';
    const kind = `${type}:${type === 'event' || type === 'history' ? details.effect : details.eventId ?? ''}:${focus}:${direction}`;
    const count = (this.counts.get(kind) ?? 0) + 1;
    const match = `${kind}:${entry.text}`;
    const repetition = (this.repetitions.get(match) ?? 0) + 1;
    this.counts.set(kind,count);
    this.repetitions.set(match,repetition);
    const group = type === 'event' || type === 'history' ? `world:${details.effect}` : `${details.eventId ?? type}:${direction}`;
    const variantIndex = nextVariant(`scene:${group}`);
    if (direction) {
      const declaration = story.scenes['war-declared'];
      const cycle = Math.floor(variantIndex / declaration.variants.length);
      facts.warSpark = variantIndex + (declaration.sparks[direction].length > 2 ? cycle : 0);
    }
    const page = this.chapterPage(facts,last,direction);
    const draft = () => {
      if (type === 'battle' && variantIndex >= story.scenes.battle.variants.length) {
        return continuingScenes(story,facts,null,count,repetition,variantIndex);
      }
      const variants = storyVariants(story,facts);
      return count <= (variants?.length ?? 0) ? [...variants[variantIndex % variants.length]] :
        continuingScenes(story,facts,variants,count,repetition,variantIndex);
    };
    const bridge = storyBridge(story,facts,last);
    const beats = this.advancePlots(facts,otherId,count);
    const {spotlight,paragraphs} = this.scenePacing(facts,draft,beats,otherId,count,last?.match === match);
    if (paragraphs.length) {
      if (facts.weather && (type === 'battle' && spotlight || details.eventId === 'front-moved')) {
        paragraphs[0] += ` ${facts.weather} ${facts.ground}`;
      }
      if (direction && fresh('court-speech',12)) {
        const speech = spareStoryLine(story,`scenes.war-declared.rulerMoods.${facts.mood}`,facts,40);
        if (speech) paragraphs.splice(2,0,`Later, in ${era.room}, ${speech}`);
      }
      const family = this.familyBeat(facts);
      if (family) paragraphs[paragraphs.length - 1] += ' ' + family;
    }
    const epitaphFacts = {...facts,previousRuler:facts.details.previousLeader};
    const epitaph = details.eventId === 'succession' ? [
      takeStoryLine(story,'book.epitaph.public',epitaphFacts,reign - 1),
      renderStoryText(story,`book.epitaph.streets.${formerMood ?? 'pragmatic'}`,epitaphFacts),
    ] : null;
    const interlude = this.foreignLetter(facts,direction);
    const moves = details.territoryChanges ?? [];
    const movement = moves.length ? moves[0].from === facts.id ? 'territory lost' : 'territory gained' : '';
    const scene = {entry, reign, backdrop:era.name, bridge, paragraphs, ...cast, mood:this.mood, era, subject, count, repetition, match,
      subjectIndex:nextVariant(`style:${subject}`), index:this.scenes.length,
      spotlight, epitaph, interlude, season, truce:facts.truce,narrativeEntry:facts.narrativeEntry,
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
