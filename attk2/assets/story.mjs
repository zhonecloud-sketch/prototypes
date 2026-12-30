import {seededRandom} from './geography.mjs';
import {isProceduralRealm,monthNames} from './simulation.mjs';

const storyEraFields = ['name','room','light','message','records','news','soldiers','travel','atmosphere','gathering','venue'];
const domesticRoles = ['keeper','envoy','marshal','chancellor','rival'];
const startingMoods = ['ambitious','cautious','proud','pragmatic'];
const rulerMoods = [...startingMoods,'suspicious','ruthless'];
const storySeasons = ['winter','spring','summer','autumn','tropical','unknown'];
const courtConflictStages = ['opening','pressure','decision','aftermath'];
const storyPlaceholder = /\{\{([a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)*)\}\}/g;
const storySentenceEnd = /[.!?][”’"'\])]*$/u;
const passageParts = new Set([
  'declaration','reflection','shift','ending','decision','reasons','aftermath','rising','change','question','stoodDown',
  'defeat','dispatch','official','personal','provocation','rulerVoice','battleAftermath','stakes','fallout',
]);
const storyPlaceholders = new Set([
  'realm','ruler','heir','other','otherRuler','capital','place','keeper','envoy','formerKeeper','affectedRuler',
  ...storyEraFields.map(key => `era.${key}`),
  'details.previousLeader','details.previousName','details.newName','details.originName','details.leader',
  'details.field','details.eventTitle','details.joined','details.left','details.allianceTarget','battleCount','details.months','shortageWait','salernoCourt',
  'attacker.name','defender.name','side.ruler','side.name','side.otherWars','attacker.ruler','defender.ruler','proposingRuler','acceptingRuler',
  'declaration','reflection','shift','fallen','ending','decision',
  'allianceTarget','provinceNames','reasons','aftermath','rebelTroops','rising',
  'lostTroops','change','question','eventTitle','stabilityChange','defeat','dispatch','official','personal',
  ...domesticRoles,'foreignEnvoy','provocation','rulerVoice','battleAftermath','stakes','fallout',
  'formerMarshal','newMarshal','formerChancellor','grudgePlace','formerEra',
  'family','trade','previousRuler','oldMarshal','foreignCourt','formerPolity','artisan','artisanName','firstArtisan','homeFront',
  'front','frontRoad','otherSeat','chapterTopic','researchWork',
  'fieldCommander','formerForeignRuler','newRoleHolder','expiry','oldCapital','supplyLosses','supplyLimit',
  'supplyPeriod','supplyBreakdown','attackStrength','defenseStrength','reviewPlace',
  'forces','amounts','waiting','repulses','withdrawals','losses','stoodDown','elapsed','attacking','defending',
  'ordinal','total','commander','chair','month','fact','again','route','opponent','warYear','previousTheater','origin','recurrence','oath','when','subject','ratio','where','hardestHit','reviewOrigin','term','attacker','defender','rest','places','date',
]);

const narrativeNumber = new Intl.NumberFormat('en-US');
const narrativeList = new Intl.ListFormat('en-US');
const countText = value => narrativeNumber.format(value);
const timeOf = ({year,month}) => year * 12 + month;
const storyDateInProse = (story,time,previous) => {
  const months = time - previous;
  if (months < story.rules.reading.bridgeMonths || !Number.isFinite(months)) return '';
  const years = Math.floor(months / 12), remainder = months % 12;
  const elapsed = countText(years) + ' years' + (remainder ? ' and ' + remainder + (remainder === 1 ? ' month' : ' months') : '');
  return renderStoryText(story,'narration.reports.bridge',{elapsed,date:dateOf(previous)});
};
function dateOf(time) {
  const year = Math.floor(time / 12);
  return `${monthNames[time - year * 12]} ${year > 0 ? `${year} CE` : `${1 - year} BCE`}`;
}
const capitalize = text => text ? text[0].toUpperCase() + text.slice(1) : '';
const placePrepositions = new Map([
  ['the zeta valley','in'], ['central greece','in'], ['the northern aegean','in'],
  ['the lower volga steppe','on'], ['the upper terek valley','in'], ['the judaean hills','in'],
  ['the asian shore of the dardanelles','on'],
]);
const knownPlace = new RegExp(`\\b(at|in|on) (${[...placePrepositions.keys()].join('|')})\\b`,'gi');
const storyTypography = value => value.normalize('NFC').replace(/(\p{L})['\x60]/gu,'$1’')
  .replace(/\x60/g,'').replace(/\b(the) the\b/gi,'$1')
  .replace(knownPlace,(_,before,place) => {
    const prep = placePrepositions.get(place.toLowerCase());
    return `${before[0] === before[0].toUpperCase() ? capitalize(prep) : prep} ${place}`;
  });
const inPlace = place => `${placePrepositions.get(place.toLowerCase()) ?? 'at'} ${place}`;
const minorTitleWords = new Set(['a','an','and','as','at','by','for','from','in','of','on','or','the','to','under','with']);
function chapterTitleCase(title) {
  return storyTypography(title).replace(/\p{L}+[\p{L}\p{M}’-]*/gu,(word,offset) =>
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
    return storyTypography(template.replace(storyPlaceholder,(_,key,offset) => {
      const value = storyPath(facts,key);
      if (value == null) storyError(location,`Missing event value for {{${key}}}.`);
      const prose = String(value);
      const startsSentence = offset === 0 || /[.!?][”’"]?\s+[“"]?$/.test(template.slice(0,offset));
      return startsSentence && prose.startsWith('the ') ? capitalize(prose) : prose;
    }).replace(/ {2,}/g,' ').trim());
  };
  return render(storyPath(story,path),path);
}

const phrase = (story,key,values) => renderStoryText(story,'narration.phrases.' + key,values);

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
  const fragment = (value,path) => {
    plain(value,path);
    const unmatched = value.replace(storyPlaceholder,(_,key) => {
      if (!storyPlaceholders.has(key)) storyError(path,`Unknown placeholder {{${key}}}.`);
      return '';
    });
    if (unmatched.includes('{{') || unmatched.includes('}}')) storyError(path,'Malformed placeholder.');
  };
  const template = (value,path) => {
    fragment(value,path);
    const composed = value.replace(storyPlaceholder,(token,key) => passageParts.has(key) ? '.' : token);
    if (!storySentenceEnd.test(composed.trimEnd())) storyError(path,'Incomplete passage. Expected a sentence ending.');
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

  // Validate selectable conditions before planning any scene. Delays can
  // be zero for immediate actions. Verdicts still need a later month.
  const numbers = {
    command:'cooldownMonths settleAfterMonths replacementGraceMonths lossesBeforeReview battlesBeforeVerdict graveCasualties maximumReviews',
    reading:'pauseAfterYears volumeAfterYears minChapterDates keepChapterWords quietMonths quietWords maxReports marchMonths introduceAgainMonths chapterMonths openingChapterMonths bridgeMonths pageScenes',
    pacing:'earlyReigns firstResearchLevel householdYears householdSpanYears generationYears revoltGenerationYears fieldCommandYears battleStartYears battleYears researchYears letterYears newCorrespondentYears courtRestYears courtStoriesPerReign pressureMonths decisionMonths aftermathMonths',
    turningPoints:'reversalYears reversalStartYears reversalWindowMonths oddsAbove oddsIntervalYears casualtyRatioAbove heavyLosses casualtyIntervalYears',
    reports:'rollupMonths showRouteMonths attritionLosses supplyDisaster supplySpanMonths supplyGapMonths lowSupplyLimit lowSupplyLosses firstHeavyLoss majorDefeat strengthRatio notableCasualties notableRatio heavyRepulse repulseRatio overwhelmingRatio largeAttack tinyGarrison musterRatio materialLossRatio sweepBattles closedFrontBattle truceBattles decadeMonths periodYears',
    plots:'scandalMonths verdictMonths retirementMonths olderCourtYears resettlementYears evacuationClaimsMonths suspicionLosses levyBattle returningRevolt',
  };
  for (const [section,fields] of Object.entries(numbers)) {
    for (const key of fields.split(' ')) {
      const path = 'rules.' + section + '.' + key;
      const value = storyPath(story,path);
      const ratio = /Ratio|Above/.test(key);
      const minimum = ratio || ['settleAfterMonths','periodYears','pageScenes','maxReports'].includes(key) ? 1 : 0;
      if (!Number.isFinite(value) || value < minimum || !ratio && !Number.isInteger(value)) {
        storyError(path,minimum ? 'Expected a positive value.' : 'Expected a nonnegative integer.');
      }
    }
  }
  for (const key of ['reading.lowercaseAfterMonth','reading.quietEvents','reading.quietTypes','reading.keepDeclarationsFor','reading.breakAt',
    'plots.familyEvents','turningPoints.cities','names.genericTitles',
    'names.articleBefore','names.articleAfter','names.feminineRulers','names.otherTitles']) {
    const path = 'rules.' + key;
    list(storyPath(story,path),path,plain);
  }
  for (const key of ['steppe','road.region','road.exceptTerrain','overseasCourt.polity','overseasCourt.place','overseasCourt.source']) {
    const path = 'rules.plots.' + key;
    plain(storyPath(story,path),path);
  }
  const naming = story.rules.names;
  if (!Number.isInteger(naming.aliasesBefore)) storyError('rules.names.aliasesBefore','Expected a calendar year.');
  if (typeof naming.historicalPolities !== 'boolean') storyError('rules.names.historicalPolities','Expected a boolean.');
  for (const key of ['rulerTitles','feminineTitles']) {
    if (!naming[key] || Array.isArray(naming[key]) || typeof naming[key] !== 'object') storyError('rules.names.' + key,'Expected a title map.');
    for (const [title,label] of Object.entries(naming[key])) plain(label,'rules.names.' + key + '.' + title);
  }
  for (const [seat,name] of Object.entries(naming.shortSeats ?? {})) plain(name,'rules.names.shortSeats.' + seat);
  for (const [label,name] of Object.entries(naming.shortForms ?? {})) plain(name,'rules.names.shortForms.' + label);
  for (const [culture,titles] of Object.entries(naming.seatTitles ?? {})) {
    if (!story.cast?.cultures?.[culture]) storyError('rules.names.seatTitles.' + culture,'Unknown culture.');
    list(titles,'rules.names.seatTitles.' + culture,plain);
  }
  list(story.rules.turningPoints.oddsResults,'rules.turningPoints.oddsResults',(result,path) => {
    if (!['hold','repelled','capture','defeat'].includes(result)) storyError(path,'Unknown battle result.');
  });
  list(story.rules.turningPoints.priority,'rules.turningPoints.priority',(kind,path) => {
    if (!['homecoming','city','outnumbered','casualties'].includes(kind)) storyError(path,'Unknown scene condition.');
  });
  for (const key of ['commandChallenge','creditCrisis']) {
    list(story.rules.arcs?.[key],'rules.arcs.' + key,(step,path) => {
      if (!Number.isInteger(step?.after) || step.after < 0) storyError(path + '.after','Expected a nonnegative number of months.');
      if (step.on != null) list(step.on,path + '.on',plain);
      if (step.linksHearing != null && typeof step.linksHearing !== 'boolean') storyError(path + '.linksHearing','Expected a boolean.');
      list(step.passages,path + '.passages',(name,location) => template(story.book?.bonds?.[name],location));
    });
  }
  for (const key of ['chairMissing','chairPresent']) fragment(story.book?.bonds?.[key],'book.bonds.' + key);
  const narration = story.narration;
  for (const key of ['pause.volume','marches.overrun','fallback.seatFallen','homecoming.key','homecoming.recovered','odds.held','odds.taken','odds.reactions','casualties',
    'reversals','appointments','command.suspended','command.restored','truces.battles','truces.shortage','truces.frontier',
    'declaration.first','recoverySeat']) {
    list(storyPath(narration,key),'narration.' + key,template);
  }
  for (const key of ['city','otherReturns']) list(narration[key],'narration.' + key,templates);
  for (const key of ['quiet.months','odds.ratioWords','dispute.subjects']) list(storyPath(narration,key),'narration.' + key,plain);
  if (narration.quiet.months.length !== 12) storyError('narration.quiet.months','Provide twelve months.');
  list(narration.epigraphs,'narration.epigraphs',(pair,path) => {
    template(pair?.[0],path + '.words');
    fragment(pair?.[1],path + '.source');
  });
  fragment(narration.lastGate?.source,'narration.lastGate.source');
  for (const key of ['lastGate.words','pause.battle','pause.truce','pause.quiet','rename','victory','homecoming.elsewhere','homecoming.present','command.dismissed','declaration.again','declaration.seat','declaration.town']) {
    template(storyPath(narration,key),'narration.' + key);
  }
  for (const [group,fields] of Object.entries({
    phrases:'frontier frontierRoad road route intoRegion outOfRegion opponent brokenOath again repeat occasion bothLosses attackingLosses defendingLosses forces sideLoss sideRecall zero unrecorded oneBattle battles waiting lastBattle stalled signed until inMonth byMonth monthlyLoss fieldOfficer unnamedOfficer formerKeeper rival petitions disputeTitle',
    battle:'captured seatTaken seatHeld townTaken townHeld townReturned defended ousted repelled entered returned unopposed smallColumn repulse garrison held assault comparison',
    rising:'revolt-started revolt-displaced revolt-dispersed contained rebelVictory secession',
    supply:'rolls capacity monthly summary explanation',
    terms:'negotiated alliance frontier shortage wait battles deadline repulses uneven muster failed dispersed sweep defense ground reserves withdrew losses',
    reports:'bridge supply hold attacks losses tally advance',
    correspondence:'salutation oath',
    marches:'advance stopped resisted after lost held capture repulse',
    routes:'direct campaign changed return newFront newRoute',
    fallback:'death office epitaph fallen shift replaced succeeded renamed expiration',
    dispute:'opening pressure decision aftermath victory closed handover',
    quiet:'first later last follow',
  })) {
    for (const key of fields.split(' ')) {
      const path = 'narration.' + group + '.' + key;
      (group === 'quiet' || group === 'phrases' ? fragment : template)(storyPath(story,path),path);
    }
  }

  let previousYear = -Infinity;
  list(story.eras,'eras',(era,path) => {
    const year = era?.fromYear;
    if (path === 'eras[1]' ? year !== null : !Number.isInteger(year) || year <= previousYear) {
      storyError(path,'Use a null starting boundary, then strictly increasing start years.');
    }
    previousYear = year ?? -Infinity;
    for (const key of storyEraFields) plain(era[key],`${path}.${key}`);
    template(era.epigraph,`${path}.epigraph`);
    for (const key of ['epigraphSource','trade']) fragment(era[key],`${path}.${key}`);
  });
  for (const key of ['firstNames','familyNames','envoyNames']) list(story.cast?.[key],`cast.${key}`,plain);
  const assignedRealms = new Set(), assignedSeats = new Set();
  for (const [culture,cast] of Object.entries(story.cast.cultures ?? {})) {
    for (const key of ['rulers','envoys','familyNames']) list(cast[key],`cast.cultures.${culture}.${key}`,plain);
    for (const [key,names] of [['realms',assignedRealms],['seats',assignedSeats]]) {
      if (cast[key] == null) continue;
      list(cast[key],`cast.cultures.${culture}.${key}`,(name,path) => {
        plain(name,path);
        if (names.has(name)) storyError(path,`Duplicate ${key} entry for ${name}.`);
        names.add(name);
      });
    }
    for (const key of ['firstNames','fieldNames']) {
      if (cast[key] != null) list(cast[key],`cast.cultures.${culture}.${key}`,plain);
    }
    if (cast.familyFirst != null && typeof cast.familyFirst !== 'boolean') storyError(`cast.cultures.${culture}.familyFirst`,'Expected a boolean.');
    if (cast.rulerTitle != null) plain(cast.rulerTitle,`cast.cultures.${culture}.rulerTitle`);
    if ([cast.firstNames ?? cast.envoys,cast.familyNames].some(names => new Set(names.map(nameKey)).size < domesticRoles.length + 2)) {
      storyError(`cast.cultures.${culture}`,'Provide distinct court and household names.');
    }
    if (cast.openingCourt) {
      for (const key of ['firstNames','familyNames']) {
        list(cast.openingCourt[key],`cast.cultures.${culture}.openingCourt.${key}`,plain);
        if (new Set(cast.openingCourt[key].map(nameKey)).size < domesticRoles.length + 2) {
          storyError(`cast.cultures.${culture}.openingCourt.${key}`,'Provide distinct names for the court and household.');
        }
      }
    }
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
      (group === 'world-event.phrases' ? fragment : template)(storyPath(story,path),path);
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
  template(story.book?.disasters?.repulseMath,'book.disasters.repulseMath');
  alternatives(story.book?.disasters?.attrition,'book.disasters.attrition');
  template(story.book?.bonds?.overseasCourt,'book.bonds.overseasCourt');
  for (const [name,passage] of Object.entries(story.book?.bonds?.polityChanges ?? {})) {
    template(passage,`book.bonds.polityChanges.${name}`);
  }
  for (const action of ['suspended','restored','dismissed']) {
    alternatives(story.book?.commandReviews?.[action],`book.commandReviews.${action}`);
  }
  for (const key of ['letters','epitaphs','accessions','offices']) alternatives(story.book?.later?.[key],`book.later.${key}`);
  for (const key of ['courtConflicts','courtAftershocks','courtLateConflicts']) {
    list(story.book[key],`book.${key}`,(arc,path) => {
      plain(arc.title,`${path}.title`);
      for (const stage of courtConflictStages) template(arc[stage],`${path}.${stage}`);
      if (arc.subject != null) plain(arc.subject,`${path}.subject`);
      if (arc.handover != null) template(arc.handover,`${path}.handover`);
      for (const key of ['pressureAfter','decisionAfter','aftermathAfter']) {
        if (arc[key] != null && (!Number.isInteger(arc[key]) || arc[key] < 0)) {
          storyError(`${path}.${key}`,'Expected a nonnegative number of months.');
        }
      }
    });
  }
  for (const group of ['battles','epigraphs']) {
    alternatives(story.book?.later?.[group],`book.later.${group}`,(pair,path) => {
      if (!Array.isArray(pair) || pair.length !== 2) storyError(path,'Provide a pair of passages or an epigraph and attribution.');
      template(pair[0],`${path}[1]`);
      (group === 'epigraphs' ? fragment : template)(pair[1],`${path}[2]`);
    });
  }
  for (const key of ['military','farming','economy']) {
    alternatives(story.book?.later?.research?.[key],`book.later.research.${key}`);
  }
  alternatives(story.book?.epigraphs,'book.epigraphs');
  alternatives(story.book?.epigraphSources,'book.epigraphSources',fragment);
  alternatives(story.book?.truceDeadlines,'book.truceDeadlines');
  alternatives(story.book?.closedFrontEpigraphs,'book.closedFrontEpigraphs',(epigraph,path) => {
    fragment(epigraph?.title,`${path}.title`);
    template(epigraph?.words,`${path}.words`);
    fragment(epigraph?.source,`${path}.source`);
  });
  if (story.book.epigraphs.length !== story.book.epigraphSources.length) storyError('book.epigraphSources','Pair each epigraph with a source.');
  for (const [key,value] of Object.entries(story.places?.subregions ?? {})) plain(value,'places.subregions.' + key);
  for (const [key,value] of Object.entries(story.places?.aliases ?? {})) plain(value,`places.aliases.${key}`);
  for (const [key,value] of Object.entries(story.places?.spellings ?? {})) plain(value,`places.spellings.${key}`);
  for (const [key,value] of Object.entries(story.factions ?? {})) {
    if (typeof value?.needs_the !== 'boolean') storyError(`factions.${key}`,'Set needs_the to true or false.');
    if (value.display != null) plain(value.display,`factions.${key}.display`);
    if (value.rulerTitle != null) plain(value.rulerTitle,`factions.${key}.rulerTitle`);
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
  list(story.book?.household,'book.household',(arc,path) => {
    for (const stage of ['departure','news','return','quietReturn']) template(arc[stage],`${path}.${stage}`);
  });
  for (const [group,keys] of Object.entries({
    titles:['opening','capital','war','truce','reign','era','decade','homecoming'],
    'epitaph.streets':rulerMoods,
    bonds:['marshal','censure','restored','dismissed','family','descendants','familyLoss','familyCredit','familyPaid','familyReceipt',
      'creditOffered','creditExposed','creditSettled','marshalChallenged','marshalWitness','marshalAnswer',
      'marshalPledge','marshalInquiry','marshalLimit','marshalAudit','marshalNewOrder','marshalResolves','olderCourt',
      'retirement','retirementFollowup','evacuationClaims','familyEnding','familyEscape','lastStand'],
    interludes:['heading','homeHeading','origin'],
    weather:storySeasons,
  })) {
    for (const key of keys) {
      const path = `book.${group}.${key}`;
      (group === 'titles' || group === 'interludes' ? fragment : template)(storyPath(story,path),path);
    }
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
    fragment(story.styles?.[style]?.heading,`styles.${style}.heading`);
    template(story.styles?.[style]?.reflection,`styles.${style}.reflection`);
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
  if (number >= 4000) return String(number);
  const numerals = [['M',1000],['CM',900],['D',500],['CD',400],['C',100],['XC',90],['L',50],['XL',40],
    ['X',10],['IX',9],['V',5],['IV',4],['I',1]];
  let text = '';
  for (const [letter,value] of numerals) {
    text += letter.repeat(Math.floor(number / value));
    number %= value;
  }
  return text;
}

function fullStoryName(given,house,familyFirst) {
  return familyFirst ? `${house} ${given}` : `${given} ${house}`;
}

// Keep the number separate from nameKey's spelling normalization (II and III
// are distinct even though double letters in a given name can be variants).
function numberedName(base,usedNames) {
  let generation = 2;
  const key = nameKey(base);
  while (usedNames.has(key + ' ' + generation)) generation++;
  usedNames.add(key + ' ' + generation);
  return base + ' ' + regnalNumber(generation);
}

function storyName(seed, {firstNames,familyNames,familyFirst}, givenNames, surnames, usedNames, earlierGiven) {
  const random = seededRandom(`novel:${seed}`);
  const offset = Math.floor(random() * firstNames.length * familyNames.length);
  // Exhaust real combinations before reusing a given name in the same
  // generation. Long wars can need more replacements than there are houses.
  for (const avoid of [earlierGiven,givenNames,null]) {
    for (let i = 0; i < familyNames.length; i++) {
      const family = familyNames[(Math.floor(offset / firstNames.length) + i) % familyNames.length];
      if (avoid && surnames.has(nameKey(family))) continue;
      for (let j = 0; j < firstNames.length; j++) {
        const given = firstNames[(offset + j) % firstNames.length];
        const key = nameKey(given);
        if (avoid && (givenNames.has(key) || avoid.has(key))) continue;
        const name = fullStoryName(given,family,familyFirst);
        if (usedNames.has(nameKey(name))) continue;
        givenNames.add(key);
        earlierGiven.add(key);
        surnames.add(nameKey(family));
        usedNames.add(nameKey(name));
        return name;
      }
    }
  }
  // A very long campaign can eventually use every pair.
  const base = fullStoryName(firstNames[offset % firstNames.length],familyNames[Math.floor(offset / firstNames.length)],familyFirst);
  return numberedName(base,usedNames);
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
  const {articleBefore,articleAfter} = story.rules.names;
  const needsArticle = story.factions?.[name]?.needs_the ?? (
    alias !== name && alias.includes(' of ') ||
    articleBefore.some(title => alias.startsWith(title + ' of ')) ||
    articleAfter.some(title => alias.endsWith(' ' + title)));
  return needsArticle ? 'the ' + alias : alias;
}

function rulerTitle(titles,polity) {
  for (const part of polity?.toLowerCase().split(' ') ?? []) {
    if (Object.hasOwn(titles,part)) return titles[part];
  }
}

function storyPlaceName(aliases, name) {
  return name == null ? name : storyTypography(Object.hasOwn(aliases,name) ? aliases[name] : name);
}

function replaceStoryNames(text, names) {
  const keys = Object.keys(names).sort((a,b) => b.length - a.length);
  if (!keys.length) return text;
  const patterns = keys.map(key => key.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'));
  return text.replace(new RegExp('(?<![\\p{L}\\p{N}])(?:' + patterns.join('|') + ')(?![\\p{L}\\p{N}])','gu'),name => names[name]);
}

function narrativeLocation(story, snapshot) {
  const {entry,longitude,theaterLatitude} = snapshot;
  const aliases = {...story.places?.spellings,...(entry.year < story.rules.names.aliasesBefore ? story.places?.aliases : {})};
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
  const front = theater?.front ?? place ?? phrase(story,'frontier');
  const frontRoad = theater?.road ?? (place ? phrase(story,'road',{place}) : phrase(story,'frontierRoad'));
  return {aliases,details:storyDetails,place,capital,front,frontRoad,theater,strategicCrossing,narrativeEntry:replaceStoryNames(entry.text,aliases),
    otherSeat:useName(snapshot.otherCapital) ?? front};
}

function successionScenes(story, facts) {
  const keys = [facts.details.sudden ? 'suddenDeath' : 'death',facts.details.defending ? 'defending' : 'petitions','handover'];
  const opening = spareStoryLine(story,`scenes.succession.phrases.${keys[0]}`,facts) ||
    renderStoryText(story,'narration.fallback.death',facts);
  const early = facts.reign <= story.rules.pacing.earlyReigns;
  const handover = early
    ? keys.slice(1).map(key => spareStoryLine(story,`scenes.succession.phrases.${key}`,facts))
    : [spareStoryLine(story,'book.later.accessions',facts)];
  const offices = !early ? [spareStoryLine(story,'narration.appointments',facts)] : [];
  const office = spareStoryLine(story,'book.later.offices',facts) ||
    renderStoryText(story,'narration.fallback.office',facts);
  return [opening,...handover,office,...offices].filter(Boolean);
}

function warDeclaration(story,facts) {
  const {id, realm, other, details, place} = facts;
  const [attacker,defender] = details.attacker === id ? [realm,other] : [other,realm];
  const turn = facts.nextVariant('declaration.' + [attacker,defender,place].join(':'));
  const recurrence = turn > 1 ? recurrenceText(story,turn+1) : '';
  const oath = details.brokenOath ? ', ' + phrase(story,'brokenOath') : '';
  const context = {attacker,defender,place:place ?? facts.front,where:inPlace(place ?? facts.front),oath,recurrence};
  if (defender?.endsWith(' of ' + place)) {
    const key = namedSeat(facts,defender) ? 'seat' : 'town';
    return renderStoryText(story,'narration.declaration.' + key,context);
  }
  return turn ? renderStoryText(story,'narration.declaration.again',context) :
    takeStoryLine(story,'narration.declaration.first',context,facts.nextVariant('narration.declaration.first'));
}

function ordinalEnding(number) {
  if (number % 100 >= 11 && number % 100 <= 13) return 'th';
  return ({1:'st',2:'nd',3:'rd'})[number % 10] ?? 'th';
}

function recurrenceText(story,number,key = 'repeat') {
  return ' ' + phrase(story,key,{ordinal:countText(number) + ordinalEnding(number)});
}

function warScenes(story, facts, index) {
  const {id, details} = facts;
  const direction = details.attacker === id ? 'outgoing' : 'incoming';
  const declaration = warDeclaration(story,facts);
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

function namedSeat(facts,defender) {
  const seat = facts.details.attacker === facts.id ? facts.otherCapital && facts.otherSeat : facts.capital;
  return facts.place && seat === facts.place && defender?.endsWith(' of ' + seat);
}

function battleKind(facts) {
  const {id, details} = facts;
  return details.winner === id ? details.attacker === id ? 'capture' : 'hold'
    : details.attacker === id ? 'repelled' : 'defeat';
}

function battleReport(story, {kind,place,attacker,defender,attackLoss,defenseLoss,unopposed,unopposedNote}, facts) {
  const attack = Number.isFinite(attackLoss), defense = Number.isFinite(defenseLoss);
  const tally = attack && defense ? 'bothLosses' : attack ? 'attackingLosses' : defense ? 'defendingLosses' : null;
  const losses = tally ? ' (' + phrase(story,tally,{attacking:countText(attackLoss),defending:countText(defenseLoss)}) + ')' : '';
  const tookGround = kind === 'capture' || kind === 'defeat';
  const words = (key,recurrence = '') => renderStoryText(story,'narration.battle.' + key,{attacker,defender,place,recurrence});
  let key = tookGround ? 'captured' : 'defended';
  if (namedSeat(facts,defender)) key = tookGround ? 'seatTaken' : 'seatHeld';
  else if (defender?.endsWith(' of ' + place)) key = tookGround ? 'townTaken' : 'townHeld';
  else if (facts.homecoming && attacker?.endsWith(' of ' + place)) key = 'townReturned';
  const outcome = words(key);
  const occurrence = facts.nextVariant(`battle fact.${outcome}:${attackLoss}:${defenseLoss}`) + 1;
  const recurrence = occurrence > 1 ? recurrenceText(story,occurrence,'occasion') : '';
  if (tookGround && unopposed) {
    const repeat = facts.nextVariant(`unopposed.${attacker}:${place}`);
    const count = repeat > 1 ? recurrenceText(story,repeat+1) : '';
    facts.outcome = words(repeat ? 'returned' : 'entered',count);
    return facts.outcome + (unopposedNote ? ' ' + words('unopposed') : '');
  }
  facts.outcome = recurrence || !facts.fresh('battle wording.' + outcome)
    ? words(tookGround ? 'ousted' : 'repelled',recurrence) : outcome;
  return facts.outcome.slice(0,-1) + losses + '.';
}

function battleRecord(story,facts) {
  const {id,place,realm,other,details} = facts;
  const anAttack = details.attacker === id;
  const attackerWon = details.attacker === details.winner;
  return {
    kind:battleKind(facts), place:place ?? phrase(story,'frontier'),
    attacker:anAttack ? realm : other, defender:anAttack ? other : realm,
    namedSeat:namedSeat(facts,anAttack ? other : realm),
    attackLoss:attackerWon ? details.winnerCasualties : details.loserCasualties,
    defenseLoss:attackerWon ? details.loserCasualties : details.winnerCasualties,
    unopposed:details.defenseSize === 0,
  };
}

function battleScene(story, facts, record, spotlight) {
  const dispatch = facts.dispatch = battleReport(story,record,facts);
  if (facts.ownLastStand) return [renderStoryText(story,'book.bonds.lastStand',facts),dispatch];
  if (facts.ownCapitalFell) return [...(facts.evacuation ?? []),dispatch];
  if (facts.turningPoint) return [dispatch,...facts.turningPoint];
  if (facts.battleEpisode) return [...facts.battleEpisode,dispatch];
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
  const limits = story.rules.reports;
  const {attackLoss,defenseLoss,place} = record;
  const attackStrength = countText(attackSize), defenseStrength = countText(defenseSize);
  const words = key => renderStoryText(story,'narration.battle.' + key,
    {place,where:inPlace(place),attackStrength,defenseStrength,forces:phrase(story,'forces',{attackStrength,defenseStrength})});
  if (attackSize > 0 && defenseSize >= limits.strengthRatio * attackSize &&
    facts.fresh(`small assault column.${winner === attacker ? 'capture' : 'repulse'}`)) {
    return words(winner === attacker ? 'smallColumn' : 'repulse');
  }
  if (defenseSize > 0 && attackSize >= limits.strengthRatio * defenseSize &&
    (!Number.isFinite(attackLoss) || attackLoss < limits.notableCasualties || attackLoss < limits.notableRatio * Math.max(1,defenseLoss)) &&
    facts.fresh(`small garrison muster.${winner === attacker ? 'capture' : 'repulse'}`)) {
    return words('garrison');
  }
  if (!defenseSize || !Number.isFinite(attackLoss) ||
    !Number.isFinite(defenseLoss) || attackLoss < limits.notableCasualties || attackLoss < limits.notableRatio * Math.max(1,defenseLoss)) return null;
  if (winner !== attacker) {
    if (attackLoss < limits.heavyRepulse || attackLoss < limits.repulseRatio * Math.max(1,defenseLoss) || !facts.fresh(`lopsided repulse.${place}`)) return null;
    return facts.fresh('first lopsided repulse')
      ? renderStoryText(story,'book.disasters.repulseMath',{...facts,attackStrength,defenseStrength})
      : words('held');
  }
  const overwhelmingNumbers = attackSize >= limits.overwhelmingRatio * defenseSize;
  if (overwhelmingNumbers && facts.fresh('battle muster explanation')) {
    return renderStoryText(story,'book.disasters.battleMath',{...facts,attackStrength,defenseStrength});
  }
  if (attackSize >= limits.largeAttack && defenseSize <= limits.tinyGarrison && facts.fresh('assault on a very small garrison')) {
    return words('assault');
  }
  if (overwhelmingNumbers && attackLoss / attackSize < defenseLoss / defenseSize &&
    facts.fresh(`column and garrison comparison.${place}`)) {
    return words('comparison');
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

function peaceMotive(side, opponent, gained, credibility, battles, limits) {
  if (side.released !== 0 && side.revolt) return 'revolt';
  if (side.released !== 0 && side.otherWars) return side.otherWars === 1 ? 'otherWar' : 'otherWars';
  const material = side.losses > opponent.losses * limits.materialLossRatio ? -1 : opponent.losses > side.losses * limits.materialLossRatio ? 1 : 0;
  if (gained && material && Math.sign(gained) !== material) return gained > 0 ? 'groundAtCost' : 'fewerLossesLessLand';
  if (gained) return gained > 0 ? 'territoryAhead' : 'territoryBehind';
  if (battles < limits.sweepBattles) return null;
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
  const battles = details.battles ?? war?.battles ?? 0;
  const lastBattle = war?.lastBattle;
  const wait = timeOf(entry) - lastBattle?.time;
  const smallNumbers = story.narration.odds.ratioWords;
  const waiting = wait > 0 ? `${smallNumbers[wait] ?? countText(wait)} ${wait === 1 ? 'month' : 'months'}` : '';
  const shortageWait = phrase(story,waiting ? 'waiting' : wait === 0 ? 'lastBattle' : 'stalled',{waiting});
  const decision = renderStoryText(story,`scenes.war-ended.decisions.${details.reason}`,{
    ...facts,attacker,defender,proposingRuler:proposer?.ruler,acceptingRuler:accepter?.ruler,
    shortageWait,battleCount:phrase(story,battles === 1 ? 'oneBattle' : 'battles',{battleCount:countText(battles)}),
  });
  const transfers = [...new Set(details.territoryTaken ?? [])];
  const limits = story.rules.reports;
  const opposingSizes = war?.attackMax != null && war.minRatio >= limits.musterRatio;
  const losses = details.sides.map(side => phrase(story,'sideLoss',{total:countText(side.losses ?? 0),side})).join(', ');
  const reserves = details.sides.map((side,index) => lastBattle?.time === timeOf(entry) &&
    Number.isFinite(side.released) && Number.isFinite(lastBattle.strength[index]) &&
    side.released > lastBattle.strength[index] - (lastBattle.loss[index] ?? 0));
  const withdrawals = details.sides.map(side => {
    const total = Number.isFinite(side.released) ? (side.released ? countText(side.released) : phrase(story,'zero')) : phrase(story,'unrecorded');
    return phrase(story,'sideRecall',{total,side});
  }).join(', ');
  const words = (key,extra) => renderStoryText(story,'narration.terms.' + key,
    {...facts,attacker,defender,battleCount:battles,warYear:war?.year,where:front ? ' ' + inPlace(front) : '',...extra});
  const reasons = [];
  if (opposingSizes && attacker.losses < defender.losses / limits.musterRatio && war.attackerWins && facts.fresh('gains amid repulses')) {
    const repulses = war.battles - war.attackerWins;
    if (repulses) {
      reasons.push(words('repulses',{repulses}));
    }
  }
  if (opposingSizes && attacker.losses < defender.losses / limits.musterRatio && facts.fresh('uneven battle rolls')) {
    reasons.push(words('uneven'));
  }
  if (opposingSizes && war.attackMax != null) {
    const troopRange = (low,high) => low === high ? countText(high) : `${countText(low)}–${countText(high)}`;
    reasons.push(words('muster',{attackStrength:troopRange(war.attackMin,war.attackMax),
      defenseStrength:troopRange(war.defenseMin,war.defenseMax)}));
  }
  if (opposingSizes && war.attackerWins === 0 && attacker.losses < defender.losses / limits.musterRatio &&
    facts.fresh('uneven losses in a failed offensive')) {
    reasons.push(words('failed'));
  }
  if (opposingSizes && war.attackerWins > 0 && transfers.length > 0 && facts.fresh('dispersed frontier levies')) {
    reasons.push(words('dispersed'));
  }
  const recordedSweep = battles >= limits.sweepBattles && war?.battles === battles;
  for (const [index,side] of details.sides.entries()) {
    const gained = side.territoryDelta ?? (index ? -1 : 1) * transfers.length;
    const key = peaceMotive(side,details.sides[1-index],gained,opposingSizes,battles,limits);
    if (!key) continue;
    const recall = ['revolt','otherWar','otherWars'].includes(key);
    const wins = index === 0 ? war?.attackerWins : battles - war?.attackerWins;
    if (!recall && recordedSweep && wins === 0 && gained <= 0) {
      reasons.push(words('sweep',{side}));
      if (key === 'disadvantage') continue;
    }
    if (!recall && recordedSweep && index === 1 && wins === battles && gained === 0) {
      reasons.push(words('defense',{side}));
      if (key === 'advantage') continue;
    }
    const motive = spareStoryLine(story,`scenes.war-ended.motives.${key}`,{...facts,side});
    if (motive) reasons.push(motive);
  }
  const showLosses = battles > 0 || reserves.some(Boolean) || details.sides.some(side => side.losses > 0 || side.released === 0);
  const ground = transfers.length && !defender.released ? words('ground',{places:narrativeList.format(transfers)}) : '';
  const stoodDown = words(reserves.some(Boolean) ? 'reserves' : 'withdrew',{withdrawals});
  const factsLine = showLosses ? words('losses',{losses,stoodDown}) : '';
  const first = facts.fresh('truce decision.' + details.reason);
  const term = expiry ? ' ' + phrase(story,'until',{expiry}) : '';
  let shortDecision = words(details.reason,{acceptingRuler:accepter?.ruler,proposingRuler:proposer?.ruler,
    other:other || defender.name,where:front ? ' at ' + front : '',term});
  if (details.reason === 'shortage' && waiting) shortDecision += ' ' + words('wait',{waiting});
  const variation = first && expiry && (spareStoryLine(story,'book.truceDeadlines',{...facts,expiry}) || words('deadline',{expiry}));
  const longDecision = first ? [decision,variation].filter(Boolean).join(' ') : shortDecision;
  return {decision:longDecision,reasons:reasons.join(' '),aftermath:[ground,factsLine].filter(Boolean).join(' '),
    expiry,showLosses,agreement:decision,front};
}

function revoltScenes(story, facts) {
  const {id, details, place} = facts;
  let key = details.eventId;
  if (key === 'revolt-battle') key = details.contained ? 'contained' : 'rebelVictory';
  else if (key === 'revolt-independence') key = details.countryId === id ? 'independence' : 'secession';
  const words = (name, vars = {}) => renderStoryText(story,`scenes.revolt.outcomes.${name}`,{...facts,...vars});
  if (!Object.hasOwn(story.scenes.revolt.outcomes,key)) return null;
  const turn = facts.nextVariant(`rising.${key}:${place}`);
  const returnCount = turn > 1 ? recurrenceText(story,turn+1) : turn === 1 ? ' ' + phrase(story,'again') : '';
  const path = 'narration.rising.' + key;
  const rebelTroops = details.defenseSize?.toLocaleString('en-US') ?? '0';
  let rising = facts.fresh('revolt wording.' + key) || !storyPath(story,path)
    ? words(key,{rebelTroops}) : renderStoryText(story,path,{...facts,rebelTroops,recurrence:returnCount});
  facts.rising = rising;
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
  if (key === 'supply-loss' && facts.supplyStart != null) return [];
  if (key === 'supply-loss' && facts.repeatSupply &&
    facts.nextVariant('scenes.civil.variants') >= story.scenes.civil.variants.length) {
    const key = facts.nextVariant('routine supply wording') % 2 ? 'rolls' : 'capacity';
    return [renderStoryText(story,'narration.supply.' + key,{where:inPlace(facts.place),lostTroops:countText(details.lost)})];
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
      if (details.countryId !== id) {
        const lostSeat = other?.endsWith(' of ' + facts.place) && facts.place === facts.otherSeat;
        const fall = uniqueScene(story,'scenes.realm-fallen.opponent',facts,null);
        if (fall) return fall;
        const scene = lostSeat && spareStoryLine(story,'narration.fallback.seatFallen',facts);
        return [scene || renderStoryText(story,'narration.fallback.fallen',facts)];
      }
      const defeat = words(other ? 'realm-fallen.phrases.conquered' : 'realm-fallen.phrases.lostLastProvince');
      return words('realm-fallen.player',{defeat});
    }
    case 'war-declared': return warScenes(story,facts,facts.warSpark);
    case 'front-moved': {
      const origin = details.originName;
      const routeKey = `${origin}:${facts.place}`;
      const repeat = facts.nextVariant(`front route.${details.warId ?? other}:${routeKey}`);
      const previousWars = facts.nextVariant(`reported route.${other}:${routeKey}`);
      const familiarRoute = !facts.fresh(`geographic route.${routeKey}`);
      const opponent = other ? ' ' + phrase(story,'opponent',{other}) : '';
      const transition = facts.previousTheater;
      const regions = story.places.subregions;
      const path = regions?.[origin] === facts.place ? 'intoRegion' :
        regions?.[facts.place] === origin ? 'outOfRegion' : 'route';
      const route = phrase(story,path,{origin,place:facts.place});
      const key = transition
        ? !facts.originOnPreviousFront
          ? facts.fresh('theater shift.' + transition + '.' + facts.front) ? 'newFront' : 'newRoute'
          : familiarRoute ? 'return' : 'changed'
        : previousWars > 0 && !repeat ? 'campaign' : 'direct';
      const shift = renderStoryText(story,'narration.routes.' + key,
        {...facts,route,origin,opponent,again:repeat ? ' ' + phrase(story,'again') : ''});
      return uniqueScene(story,'scenes.front-moved.variants',{...facts,shift},[shift]);
    }
    case 'war-ended-fall': {
      const ending = words('war-ended-fall.phrases.ending',{fallen:details.countryId === id ? realm : other});
      return uniqueScene(story,'scenes.war-ended-fall.variants',{...facts,ending},[ending]);
    }
    case 'truce-expired': {
      const when = facts.treaty?.signed ? ' ' + phrase(story,'signed',{date:facts.treaty.signed}) : '';
      const expired = renderStoryText(story,'narration.fallback.expiration',{...facts,when});
      return uniqueScene(story,'scenes.truce-expired.variants',facts,[expired]);
    }
  }
  switch (type) {
    case 'victory': return words(details.countryId === id ? 'victory.player' : 'victory.otherWinner');
    case 'battle': return battleScene(story,facts,record,spotlight);
    case 'revolt': return revoltScenes(story,facts);
    case 'truce': {
      if (!facts.truce) return null;
      const path = 'scenes.war-ended.variants';
      const slot = facts.nextVariant(path);
      // Use the same scene in both editions. In the novel the negotiators
      // speak for themselves, without a table of musters between their lines.
      if (slot < story.scenes['war-ended'].variants.length) {
        facts.negotiations = takeStoryLine(story,path,{...facts,decision:facts.truce.agreement,reasons:'',aftermath:''},slot);
      }
      return uniqueScene(story,path,{...facts,...facts.truce},
        [facts.truce.decision,facts.truce.reasons,facts.truce.aftermath].filter(Boolean));
    }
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
  // The new court cannot receive visitors until the death has been announced.
  if (entry.details.eventId === 'succession') return null;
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

function spareStoryLine(story, path, facts, accept) {
  const lines = storyPath(story,path);
  for (let index = 0; index < lines.length; index++) {
    const key = `${path}.${index}`;
    if (facts.hasUsed?.(key)) continue;
    const line = takeStoryLine(story,path,facts,index);
    if ((!accept || accept(line)) && facts.fresh(key)) return line;
  }
  return '';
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

export function readStoryScene(scene, style, story, paragraphs = style === 'novel' ? scene.reading : scene.paragraphs) {
  if (style !== 'court' && style !== 'witness') return paragraphs;
  const {opening,reflection} = scene.voices[style];
  return [renderStoryText(story,`styles.${style}.heading`,scene),opening,...paragraphs,reflection].filter(Boolean);
}

// Choose what the reader follows while the original facts, participants and
// selected templates are still available. The detailed edition keeps the rolls.
function novelPassage(story, facts, paragraphs, record, war, authored, opening, household) {
  const {details,type,place,entry} = facts;
  const {eventId} = details;
  const lines = facts.muster ? paragraphs.filter(line => line !== storyTypography(facts.muster)) : paragraphs;
  if (record) {
    if (facts.ownLastStand) return lines.slice(0,1);
    const {attacker,defender,kind} = record;
    const taken = kind === 'defeat' || kind === 'capture';
    const repeated = war?.lastResult === kind && war?.lastSite === place;
    if (war) {
      war.lastResult = kind;
      war.lastSite = place;
    }
    if (repeated && !taken && lines.length === 1 && !opening && !household) return [];
    const outcome = facts.outcome;
    const occurrence = facts.nextVariant(`novel.${kind}.${attacker}.${defender}.${place}`);
    const result = occurrence < 2 || record.unopposed ? outcome :
      renderStoryText(story,'narration.marches.' + (taken ? 'capture' : 'repulse'),{attacker,defender,place,where:inPlace(place)});
    const dispatch = storyTypography(facts.dispatch);
    return lines.map(line => line.replace(dispatch,result));
  }
  if (facts.truce) {
    const reactions = lines.slice(facts.negotiations?.length ?? [facts.truce.decision,facts.truce.reasons,facts.truce.aftermath].filter(Boolean).length);
    if (facts.negotiations) return [...facts.negotiations,...reactions];
    if (!opening && !household && !reactions.length && !war?.featured) return [];
    const front = facts.truce.front ?? war?.firstPlace ?? facts.front;
    const path = 'narration.truces.' + details.reason;
    const term = facts.truce.expiry ? ' ' + phrase(story,'until',{expiry:facts.truce.expiry}) : '';
    const [attacker,defender] = details.sides;
    const agreement = storyPath(story,path) && term ? takeStoryLine(story,path,
      {...facts,place:front,where:inPlace(front),term,attacker,defender},facts.nextVariant(path)) : facts.truce.agreement;
    return [agreement,...reactions];
  }
  if (eventId === 'front-moved' && !authored && lines.length === 1 && !facts.strategicCrossing) return [];
  if (eventId === 'truce-expired' && !authored && lines.length === 1) return [];
  if (eventId === 'supply-loss' && !authored && !facts.supplyCovered && lines.length === 1) return [];
  if (type === 'revolt' && !authored && lines.length === 1 && !opening) {
    return eventId === 'revolt-independence' ? [facts.rising] : [];
  }
  if (eventId === 'war-declared') {
    if (war) war.featured = opening || !!household || lines.length > 1 || !!facts.letter;
    if (!opening && !household && !facts.letter && lines.length === 1) return [];
  }
  return lines;
}

// Follow an advance as far as the next setback. A glimpse of an unrelated
// front, a letter or a court decision always breaks the sequence.
function marchParagraph(story,group,nextOverrun) {
  const first = group[0], last = group.at(-1);
  const {attacker,defender} = first.battle;
  const held = group.filter(scene => scene.battle.kind === 'hold' || scene.battle.kind === 'repelled');
  const captured = group.filter(scene => !held.includes(scene));
  if (!captured.length) return first.draft[0];
  const places = items => narrativeList.format(items.map(scene => scene.place));
  const when = (scene,span = false) => {
    const {year,month} = scene.entry;
    if (timeOf(scene.entry) === timeOf(first.entry)) return '';
    const name = story.narration.quiet.months[month];
    const date = first.entry.year === year ? name : name + dateOf(timeOf(scene.entry)).slice(3);
    return ' ' + phrase(story,span ? 'byMonth' : 'inMonth',{date});
  };
  const words = (key,extra) => renderStoryText(story,'narration.marches.' + key,
    {attacker,defender,when:when(last,group.length > 2),...extra});
  if (!held.length) return words('advance',{place:captured[0].place,rest:places(captured.slice(1))});
  const stand = held[0];
  if (stand === last) return words('stopped',{place:stand.place,places:places(captured),when:when(stand)});
  const start = captured.filter(scene => scene.index < stand.index);
  const end = captured.filter(scene => scene.index > stand.index);
  if (end.length === 1 && stand === first && stand.place === last.place) {
    return takeStoryLine(story,'narration.marches.overrun',
      {attacker,defender,place:stand.place,where:inPlace(stand.place),when:when(last)},nextOverrun());
  }
  const before = words(start.length ? 'after' : 'resisted',
    {places:places(start),where:inPlace(stand.place),when:when(stand)});
  return before + ' ' + words(end[0].place === stand.place ? 'lost' : 'held',{rest:places(end)});
}

// Group short, consecutive reports only inside one calendar year. Never
// bridge an audience, a change of office, a major battle or a chapter break.
function quietMonths(scenes,story) {
  const rules = story.rules.reading;
  let group = [];
  const finish = () => {
    if (group.length > 1) {
      const lines = group.map((scene,index) => {
        const {month} = scene.entry;
        const fact = scene.reading[0];
        scene.reading = [];
        if (index === 0 || month === group[index-1].entry.month) return fact;
        const name = story.narration.quiet.months[month];
        const previous = group[index-1];
        if (scene.battle && scene.entry.details.warId === previous.entry.details.warId &&
            ['capture','defeat'].includes(previous.battle?.kind) && scene.battle.attacker === previous.battle.attacker &&
            !scene.battle.unopposed && !scene.battle.namedSeat && ['capture','defeat'].includes(scene.battle.kind)) {
          const {defender} = scene.battle;
          return renderStoryText(story,'narration.quiet.follow',{month:name,...scene.battle,
            defender:scene.familiarPolity && defender === scene.polity ? scene.shortPolity : defender});
        }
        const key = index === 1 ? 'first' : index === group.length-1 ? 'last' : 'later';
        const start = fact.split(' ',1)[0];
        const clause = rules.lowercaseAfterMonth.includes(start) ? start.toLowerCase() + fact.slice(start.length) : fact;
        return renderStoryText(story,'narration.quiet.' + key,{month:name,fact:clause});
      });
      group[0].reading = [lines.join(' ')];
    }
    group = [];
  };
  for (const scene of scenes) {
    const {entry} = scene;
    const quiet = !scene.transition && !scene.combined && !scene.marshalAuthority && !scene.authored && !scene.interlude &&
      !scene.epitaph && !scene.bridge && !scene.domesticParagraphs.length && !scene.courtScenes &&
      scene.reading.length === 1 && !/^(?:In|By) \w+ \d+ (?:BCE|CE)/.test(scene.reading[0]) && scene.reading[0].split(/\s+/).length <= rules.quietWords &&
      (rules.quietTypes.includes(entry.type) || rules.quietEvents.includes(entry.details.eventId));
    if (!quiet || group.length && (group[0].entry.year !== entry.year ||
        timeOf(entry) - timeOf(group[0].entry) >= rules.quietMonths || group.length >= rules.maxReports)) finish();
    if (quiet) group.push(scene);
  }
  finish();
}

function resolvedChapterTitle(page,scenes,first = scenes[0]) {
  const resolved = page.politicalArcId != null && scenes.some(scene =>
    scene.courtScenes?.some(beat => beat.opened === page.politicalArcId && ['aftermath','closed'].includes(beat.stage)));
  const title = resolved ? page.title : page.fallbackTitle ?? page.title;
  // A report that opened the source chapter can disappear in a shorter edition.
  if (!first || timeOf(first.entry) === page.opened) return title;
  const source = dateOf(page.opened), printed = dateOf(timeOf(first.entry));
  for (const offset of [0,4]) {
    if (title.endsWith(' in ' + source.slice(offset))) return title.slice(0,offset - source.length) + printed.slice(offset);
  }
  return title;
}

// Introduce each courtier by full name again after a long gap. A shared
// given name stays qualified to avoid confusing two people in the same scene.
function familiarNames(scenes,story) {
  const known = new Map();
  for (const scene of scenes) {
    const now = timeOf(scene.entry);
    const edit = line => {
      for (const role of domesticRoles) {
        const full = scene[role];
        if (!line.includes(full)) continue;
        const given = full.split(' ').at(scene.familyFirst ? -1 : 0);
        line = line.replaceAll(full,() => {
          const previous = known.get(given);
          known.set(given,{full,time:now});
          return previous?.full === full && now - previous.time < story.rules.reading.introduceAgainMonths ? given : full;
        });
      }
      return line;
    };
    scene.reading = scene.reading.map(edit);
    scene.postscript = scene.postscript.map(edit);
  }
}

// Only a name that survived condensation can introduce a state. The map
// may have mentioned its capital centuries before that state was founded.
function introducePolities(scenes,reports) {
  const known = new Set();
  for (const scene of scenes) {
    const {polity,shortPolity:short} = scene;
    if (!reports) scene.familiarPolity = false;
    if (!short || !polity) continue;
    const lines = reports ? reports.get(scene) ?? scene.eventParagraphs : scene.reading;
    const title = capitalize(polity);
    const mentioned = line => line.includes(polity) || line.includes(title);
    if (!known.has(polity)) {
      if (lines.some(mentioned) || (scene.interlude && mentioned(scene.interlude.heading)) ||
          (reports ? scene.domesticParagraphs : scene.postscript).some(mentioned)) known.add(polity);
      continue;
    }
    if (scene.formal || short === scene.place || short === scene.origin || scene.battle?.namedSeat) continue;
    const abbreviate = line => line.replaceAll(title,capitalize(short)).replaceAll(polity,short);
    if (reports) reports.set(scene,lines.map(abbreviate));
    else {
      scene.familiarPolity = true;
      scene.reading = lines.map(abbreviate);
      scene.postscript = scene.postscript.map(abbreviate);
    }
  }
}

function arrangeNovel(pages,story) {
  const rules = story.rules.reading;
  // Prominent movements must retain their immediate cause, including when
  // the declaration and the preceding front were left in the detailed edition.
  const captures = new Map(), declarations = new Map(), restore = new Set();
  let latest;
  for (const {scenes} of pages) for (const scene of scenes) {
    if (scene.draft.length || scene.domesticParagraphs.length || scene.interlude || scene.epitaph) latest = scene;
    const {warId,eventId} = scene.entry.details;
    if (eventId === 'war-declared') declarations.set(warId,scene);
    if (rules.keepDeclarationsFor.includes(eventId) && declarations.has(warId)) restore.add(declarations.get(warId));
    if (scene.battle && ['capture','defeat'].includes(scene.battle.kind)) captures.set(warId,scene);
    if (eventId === 'front-moved') {
      if (scene.draft.length && captures.has(warId)) captures.get(warId).needed = true;
      captures.delete(warId);
    }
  }
  let pending = [], audienceMonth, overruns = 0;
  const finish = () => {
    if (pending.length === 1 && pending[0].featured === false && !pending[0].needed) {
      pending[0].reading = [];
    } else if (pending.length > 1) {
      const first = pending[0];
      for (const scene of pending) scene.reading = [];
      first.combined = true;
      first.reading = [marchParagraph(story,pending,() => overruns++)];
    }
    pending = [];
  };
  for (const page of pages) {
    if (page.part === 1) finish();
    for (const scene of page.scenes) {
      // Give the last visible action its own date before the closing scene.
      scene.combined = restore.has(scene) || scene === latest;
      scene.reading = restore.has(scene) && !scene.draft.length ? [...scene.eventParagraphs] : [...scene.draft];
      // An audience printed after this month's dispatches cannot follow a
      // summary that has already taken us into the following month.
      if (scene.domesticParagraphs.length) audienceMonth = timeOf(scene.entry);
      if (scene.brief && !scene.combined && scene.reading.length && timeOf(scene.entry) !== audienceMonth) {
        const first = pending[0];
        const held = battle => ['hold','repelled'].includes(battle.kind);
        if (first && (first.entry.details.warId !== scene.entry.details.warId ||
          first.battle.attacker !== scene.battle.attacker || first.battle.defender !== scene.battle.defender ||
          timeOf(scene.entry) - timeOf(first.entry) > rules.marchMonths || pending.length >= rules.maxReports ||
          held(scene.battle) && pending.some(s => held(s.battle)))) finish();
        pending.push(scene);
      } else if (scene.reading.length || scene.domesticParagraphs.length || scene.transition || scene.bridge || scene.interlude) finish();
    }
  }
  finish();

  // Keep each audience after this month's dispatches, but before the next
  // officeholder or court takes over. A letter is an inset within the scene.
  const readingPages = [];
  let audience = [], last, time;
  const close = () => {
    if (!audience.length) return;
    if (last.interlude) last.postscript = audience;
    else last.reading.push(...audience);
    audience = [];
  };
  for (const page of pages) {
    if (page.part === 1) close();
    for (const scene of page.scenes) {
      if (scene.transition || scene.changesOffice || time !== timeOf(scene.entry)) close();
      time = timeOf(scene.entry);
      scene.postscript = [];
      if (scene.domesticParagraphs.length || scene.reading.length || scene.interlude || scene.epitaph || scene.bridge) last = scene;
      audience.push(...scene.domesticParagraphs);
    }
  }
  close();
  introducePolities(pages.flatMap(page => page.scenes));
  const chapters = [];
  const visible = scene => scene.reading.length || scene.bridge || scene.interlude || scene.epitaph;
  for (const page of pages) {
    if (page.part === 1) chapters.push({page,scenes:[]});
    chapters.at(-1).scenes.push(...page.scenes.filter(visible));
  }
  const published = [];
  for (const {page,scenes} of chapters) {
    quietMonths(scenes,story);
    const body = scenes.filter(visible);
    if (!body.length) continue;
    const dates = new Set(body.map(scene => timeOf(scene.entry)));
    const brief = dates.size < rules.minChapterDates &&
      body.flatMap(scene => scene.reading).join(' ').split(/\s+/).length < rules.keepChapterWords;
    if (brief && published.length && !body.at(-1).final) published.at(-1).scenes.push(...body);
    else published.push({page,scenes:body});
  }
  for (const [index,{page,scenes}] of published.entries()) {
    const title = resolvedChapterTitle(page,scenes);
    familiarNames(scenes,story);
    for (let i = 0; i < scenes.length; i += rules.pageScenes) {
      readingPages.push({...page,chapter:index+1,title,part:1 + i / rules.pageScenes,
        scenes:scenes.slice(i,i + rules.pageScenes)});
    }
  }
  return readingPages;
}

export const storyFinished = archive => archive.ended || archive.events.at(-1)?.entry.type === 'victory';

function routineSummary(story,group, includeLosses = true) {
  const {entry:first,routine} = group[0];
  const {entry:last} = group.at(-1);
  const date = dateSpan(first,last);
  const sum = field => group.every(scene => Number.isFinite(scene.routine[field]))
    ? group.reduce((total,scene) => total + scene.routine[field],0) : undefined;
  const words = (key,extra) => renderStoryText(story,'narration.reports.' + key,{...routine,date,battleCount:group.length,...extra});
  if (routine.type === 'supply') return words('supply',{lostTroops:countText(sum('lost'))});
  const attackLoss = sum('attackLoss'), defenseLoss = sum('defenseLoss');
  const action = words(routine.kind === 'hold' ? 'hold' : 'attacks');
  return !includeLosses || attackLoss == null || defenseLoss == null ? action :
    action + ' ' + words('losses',{attacking:countText(attackLoss),defending:countText(defenseLoss)});
}

function dateSpan(first,last) {
  return timeOf(first) === timeOf(last) ? dateOf(timeOf(first)) :
    `${dateOf(timeOf(first))}–${dateOf(timeOf(last))}`;
}

function rememberStorySpan(starts, scene, first) {
  const date = timeOf(scene.entry);
  starts.set(date,Math.min(starts.get(date) ?? date,first));
}

function advanceSummaries(story,scenes, prose, visibleFronts, starts) {
  const marching = new Map();
  function collect(captures) {
    if (!captures || captures.length < 2) return;
    const {attacker,defender} = captures[0].advance;
    const places = narrativeList.format([...new Set(captures.map(scene => scene.advance.place))]);
    const last = captures.at(-1);
    const period = dateSpan(captures[0].entry,last.entry);
    const loss = field => {
      const values = captures.map(scene => scene.advance[field]);
      return values.every(Number.isFinite) ? countText(values.reduce((sum,value) => sum + value,0)) : null;
    };
    const attacking = loss('attackLoss'), defending = loss('defenseLoss');
    const tally = attacking != null && defending != null ? renderStoryText(story,'narration.reports.tally',{attacking,defending}) : '';
    for (const capture of captures) prose.set(capture,[]);
    prose.set(last,[renderStoryText(story,'narration.reports.advance',{attacker,defender,places,date:period}),tally].filter(Boolean));
    rememberStorySpan(starts,last,timeOf(captures[0].entry));
  }
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    if (scene.transition) {
      for (const group of marching.values()) collect(group);
      marching.clear();
    }
    if (details.warId == null) continue;
    const group = marching.get(details.warId);
    if (scene.advance) {
      const first = group?.[0];
      if (first && first.advance.attacker === scene.advance.attacker && first.advance.theater === scene.advance.theater &&
        timeOf(scene.entry) - timeOf(first.entry) <= story.rules.reports.rollupMonths) group.push(scene);
      else {
        collect(group);
        marching.set(details.warId,[scene]);
      }
    } else if (group && (type === 'battle' || type === 'truce' ||
      details.eventId === 'front-moved' && visibleFronts.has(scene))) {
      // A published redeployment needs its cause in the account before it.
      collect(group);
      marching.delete(details.warId);
    }
  }
  for (const group of marching.values()) collect(group);
}

function warSummaries(story,scenes, starts) {
  const groups = new Map(), prose = new Map();
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    if (scene.transition) groups.clear();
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
        prose.set(scene,[routineSummary(story,group,!scene.truce?.showLosses),...scene.eventParagraphs]);
        rememberStorySpan(starts,scene,timeOf(group[0].entry));
      }
      groups.delete(details.warId);
    }
  }
  return prose;
}

function chapterReports(story,scenes, prose, visibleFronts, starts, supplyAftermath) {
  const pending = new Map();
  const collect = scope => {
    const group = pending.get(scope);
    pending.delete(scope);
    if (!group || group.length < 2) return;
    for (const scene of group) prose.set(scene,[]);
    const last = group.at(-1);
    const passage = group[0].routine.type === 'supply' && supplyAftermath(group);
    prose.set(last,[routineSummary(story,group),passage].filter(Boolean));
    rememberStorySpan(starts,last,timeOf(group[0].entry));
  };
  for (const scene of scenes) {
    const {details,type} = scene.entry;
    if (scene.transition) for (const key of pending.keys()) collect(key);
    for (const move of details.territoryChanges ?? []) collect(`supply:${move.provinceId ?? move.name}`);
    const scope = type === 'battle' ? `battle:${details.warId ?? scene.place}` :
      details.eventId === 'supply-loss' ? `supply:${details.provinceId ?? scene.place}` : null;
    if (scene.routine && !prose.has(scene)) {
      const group = pending.get(scope);
      if (group && group[0].routine.key === scene.routine.key &&
        timeOf(scene.entry) - timeOf(group[0].entry) <= story.rules.reports.rollupMonths) group.push(scene);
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
    if (scene.expiryAlreadyTold && !scene.authored && scene.eventParagraphs.length === 1 && !scene.bridge) {
      prose.set(scene,[]);
    }
  }
  for (const scope of pending.keys()) collect(scope);
}

function chronicleReports(novel,chapters,starts) {
  const reports = warSummaries(novel.story,novel.scenes,starts);
  const subsumed = new Set(novel.scenes.flatMap(scene => scene.supplyCovered ?? []));
  const frontMonths = new Map(), visibleFronts = new Set();
  for (const scene of novel.scenes) {
    if (scene.routine?.type === 'supply' && subsumed.has(scene.entry.id)) reports.set(scene,[]);
    if (scene.supplyStart != null) rememberStorySpan(starts,scene,scene.supplyStart);
    if (scene.entry.details.eventId !== 'front-moved') continue;
    const time = timeOf(scene.entry);
    const simultaneous = frontMonths.get(time) ?? [];
    simultaneous.push(scene);
    frontMonths.set(time,simultaneous);
    if (scene.authored || scene.spotlight || scene.previousTheater || scene.strategicCrossing || scene.frontGap >= novel.story.rules.reports.showRouteMonths) visibleFronts.add(scene);
  }
  for (const simultaneous of frontMonths.values()) {
    if (new Set(simultaneous.map(scene => scene.entry.details.warId)).size > 1) {
      for (const scene of simultaneous) visibleFronts.add(scene);
    }
  }
  let attritionScenes = 0;
  const supplyAftermath = group => {
    const total = group.reduce((sum,scene) => sum + scene.routine.lost,0);
    if (total < novel.story.rules.reports.attritionLosses || attritionScenes >= novel.story.book.disasters.attrition.length) return '';
    const {place} = group[0].routine;
    return takeStoryLine(novel.story,'book.disasters.attrition',{place,supplyLosses:countText(total)},attritionScenes++);
  };
  for (const scenes of chapters.values()) {
    advanceSummaries(novel.story,scenes,reports,visibleFronts,starts);
    chapterReports(novel.story,scenes,reports,visibleFronts,starts,supplyAftermath);
  }
  introducePolities(novel.scenes,reports);
  return reports;
}

export function exportStoryText(novel, style = 'novel') {
  novel.update();
  const voiced = style === 'court' || style === 'witness';
  const {events} = novel.archive;
  const opening = events.find(({entry}) => entry.details.eventId === 'campaign-start');
  const realm = (opening?.realm ?? events[0]?.realm ?? '').normalize('NFC').replace(/[\r\n\t*<>]/g,' ').replace(/\s+/g,' ').trim() || 'Realm';
  const blocks = [];
  const heading = value => blocks.push(`**${storyTypography(value).replace(/[\r\n*]+/g,' ').trim()}**`);
  const paragraph = value => {
    const prose = storyTypography(value).trim();
    if (prose) blocks.push(prose);
  };
  heading(realm.toUpperCase());
  let chapterNumber = 0, previousTime, previousVoice, lastPrintedTime;
  const starts = new Map();
  const literary = style === 'novel';
  const pages = literary ? novel.readingPages : novel.pages;
  const chapters = new Map();
  for (const page of pages) {
    if (!chapters.has(page.chapter)) chapters.set(page.chapter,[]);
    chapters.get(page.chapter).push(...page.scenes);
  }
  const reports = literary ? null : chronicleReports(novel,chapters,starts);
  const bodyOf = scene => literary ? scene.reading : reports.get(scene) ?? scene.eventParagraphs;
  const readable = scene => {
    const voice = voiced && scene.voices[style];
    return bodyOf(scene).length > 0 || !literary && scene.domesticParagraphs.length > 0 ||
      !!(scene.bridge || scene.interlude || scene.epitaph || voice?.opening || voice?.reflection);
  };
  const monthCommanders = new Map();
  for (const scene of novel.scenes) {
    const commander = scene.fieldCommander;
    if (!commander || !commander.includes(' of ')) continue;
    const time = timeOf(scene.entry);
    const names = monthCommanders.get(time) ?? new Map();
    names.set(commander,commander.slice(0,commander.indexOf(' of ')));
    monthCommanders.set(time,names);
  }
  const seenCommanders = new Set();
  const print = (line,time) => {
    const names = monthCommanders.get(time);
    for (const [full,short] of names ?? []) {
      if (!line.includes(full)) continue;
      const occurrences = line.split(full);
      line = seenCommanders.has(full) ? occurrences.join(short) : occurrences[0] + full + occurrences.slice(1).join(short);
      seenCommanders.add(full);
    }
    paragraph(line);
  };
  const printDate = time => {
    if (time === previousTime) return;
    if (time !== lastPrintedTime) seenCommanders.clear();
    heading(dateOf(time));
    if (!literary) paragraph(storyDateInProse(novel.story,starts.get(time) ?? time,lastPrintedTime));
    previousTime = lastPrintedTime = time;
  };
  const printMonth = (scenes,time) => {
    const domestic = [];
    const finishAudience = () => {
      if (!domestic.length) return;
      printDate(time);
      domestic.splice(0).forEach(line => print(line,time));
    };
    // The simulation logs immediate consequences in order, even when another
    // war, a flight or a change of government intervenes in the same month.
    for (const scene of scenes) {
      if (scene.transition || scene.changesOffice) finishAudience();
      const body = bodyOf(scene);
      const voice = voiced && scene.voices[style];
      if (!literary) domestic.push(...scene.domesticParagraphs);
      if (!(body.length || scene.bridge || scene.interlude || scene.epitaph || voice?.opening || voice?.reflection)) continue;
      printDate(time);
      if (scene.bridge) print(scene.bridge,time);
      const prose = readStoryScene(scene,style,novel.story,body);
      if (voice) {
        if (previousVoice !== prose[0]) heading(prose[0]);
        previousVoice = prose[0];
        prose.slice(1).forEach(line => print(line,time));
      } else prose.forEach(line => print(line,time));
      if (scene.interlude) {
        heading(scene.interlude.heading);
        print(scene.interlude.text,time);
        if (literary) scene.postscript.forEach(line => print(line,time));
      }
      if (scene.epitaph) {
        heading('Reign epitaph');
        scene.epitaph.forEach(paragraph);
        blocks.push('---');
        previousTime = previousVoice = undefined;
      }
    }
    finishAudience();
  };
  for (const page of pages) {
    if (page.part !== 1) continue;
    const scenes = chapters.get(page.chapter).filter(readable);
    if (!scenes.length) continue;
    const title = literary ? page.title : resolvedChapterTitle(page,chapters.get(page.chapter),scenes[0]);
    heading('Chapter ' + (++chapterNumber) + ' ' + title);
    paragraph(page.epigraph);
    paragraph(page.attribution);
    previousVoice = undefined;
    let pending = [], time;
    for (const scene of scenes) {
      const nextTime = timeOf(scene.entry);
      if (nextTime !== time || scene.epitaph) {
        printMonth(pending,time);
        pending = [];
        time = nextTime;
      }
      pending.push(scene);
      if (scene.epitaph) {
        printMonth(pending,time);
        pending = [];
      }
    }
    printMonth(pending,time);
  }
  if (novel.scenes.at(-1)?.final || storyFinished(novel.archive)) heading('End of chronicle');
  const stem = realm.replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'') || 'Realm';
  return {filename:`${stem}_story.txt`,text:blocks.join('\n\n') + '\n'};
}

export class RealmNovel {
  constructor(archive, seed, story) {
    this.story = story;
    this.rules = story.rules;
    this.lostSeats = new Set();
    this.archive = archive;
    this.seed = `${seed}:${archive.id}`;
    this.pages = [];
    this.readingPages = [];
    this.scenes = [];
    this.length = 0;
    this.rotations = new Map();
    this.reign = null;
    this.cast = {};
    this.foreignEnvoys = new Map();
    this.leaderNames = new Map();
    this.rulers = new Map();
    const {rulerTitles,feminineTitles,feminineRulers,otherTitles} = this.rules.names;
    this.feminineNames = new Set(feminineRulers.map(nameKey));
    const styles = [...Object.values(story.cast.cultures),...Object.values(story.factions)];
    const titles = [...Object.values(rulerTitles),...Object.values(feminineTitles),...otherTitles,
      ...styles.map(style => style.rulerTitle).filter(Boolean)];
    this.knownTitles = [...new Set(titles.map(title => title.toLowerCase() + ' '))];
    this.cultures = new Map();
    this.cultureByRealm = new Map();
    this.cultureBySeat = new Map();
    for (const [key,pool] of Object.entries(story.cast.cultures)) {
      for (const realm of pool.realms ?? []) this.cultureByRealm.set(realm,key);
      for (const seat of pool.seats ?? []) this.cultureBySeat.set(seat,key);
    }
    this.leaderGivens = new Set();
    this.leaderLabels = new Set();
    this.regnalCounts = new Map();
    this.envoyGivens = new Set();
    this.courtGivens = new Set();
    this.courtNames = new Set();
    this.polityLabels = new Map();
    this.shortLabels = new Map();
    this.historical = archive.events[0]?.historical;
    this.usedPolityLabels = new Set(Object.values(story.factions).map(v => v.display).filter(Boolean));
    this.grudges = new Map();
    this.provisioning = new Map();
    this.truces = new Map();
    this.wars = new Map();
    this.courtSecret = null;
    this.chapter = 0;
    this.chapterTitles = new Set();
    this.foreignLetters = new Set();
    this.letterPolities = new Set();
    this.foreignSeatOwners = new Map();
    this.foreignRulers = new Map();
    this.foreignPolities = new Map();
    this.regionalCommanders = new Map();
    this.usedBeats = new Set();
    this.lostProvinces = new Set();
    this.placesInRevolt = new Map();
    this.supplyByPlace = new Map();
    this.supplyIncidents = new Map();
    this.lastLetter = -Infinity;
    this.lastBattleEpisode = -Infinity;
    this.lastResearchEpisode = -Infinity;
    this.people = [];
    this.activePeople = new Map();
    this.pageIndex = 0;
  }

  update() {
    const {events} = this.archive;
    const previous = this.length;
    while (this.length < events.length && !this.scenes.at(-1)?.final) {
      this.addScene(events[this.length]);
      this.length++;
    }
    if (this.length === previous && this.ended === this.archive.ended) return;
    this.ended = this.archive.ended;
    this.readingPages = arrangeNovel(this.pages,this.story);
    // A temporary stopping point belongs to this reading only. A later
    // update rebuilds it from the original drafts, never from printed prose.
    const last = this.readingPages.at(-1)?.scenes.at(-1);
    if (!last || last.final || storyFinished(this.archive) || last.epitaph ||
        timeOf(last.entry) - this.campaignStarted < this.rules.reading.pauseAfterYears * 12) return;
    const volume = timeOf(last.entry) - this.campaignStarted >= this.rules.reading.volumeAfterYears * 12;
    const key = last.battle ? 'battle' : last.truce ? 'truce' : volume ? 'volume' : 'quiet';
    const closing = renderStoryText(this.story,'narration.pause.' + key,{
      family:this.family,artisan:last.artisan,firstArtisan:this.scenes[0].artisan,
      artisanName:fullStoryName(last.artisan,this.family,last.familyFirst),
    });
    (last.interlude ? last.postscript : last.reading).push(...(Array.isArray(closing) ? closing : [closing]));
  }

  cultureFor(id, realm, capital) {
    if (id == null) return;
    // A later move or change of state name does not replace the population.
    if (!this.cultures.has(id)) {
      this.cultures.set(id,this.story.factions?.[realm]?.culture ?? this.cultureByRealm.get(realm) ?? this.cultureBySeat.get(capital));
    }
    return this.cultures.get(id);
  }

  roles(reign, otherId, snapshot, otherSeat) {
    const {ruler,otherRuler} = snapshot;
    if (this.reign !== reign) {
      this.reign = reign;
      this.givenNames = new Set([nameKey(ruler.split(' ')[0])]);
      const local = this.story.cast.cultures[this.realmCulture];
      const court = local ? {...local,firstNames:local.firstNames ?? local.envoys} : this.story.cast;
      const openingCourt = local?.openingCourt ? {...court,...local.openingCourt} : court;
      const surnames = openingCourt.familyNames;
      this.family ??= surnames[Math.floor(seededRandom(`${this.seed}:family`)() * surnames.length)];
      this.surnames = new Set([nameKey(this.family)]);
      this.namesForReign = reign === 1 ? openingCourt : court;
      this.cast = storyCast(this.seed,reign,this.namesForReign,this.givenNames,this.surnames,this.courtNames,this.courtGivens);
      this.replacementMarshal = this.newCourtier('relief');
      this.artisanNames ??= new Set();
      const names = this.namesForReign.firstNames;
      const start = Math.floor(seededRandom(`${this.seed}:household:${reign}`)() * names.length);
      this.artisan = availableName(names,start,new Set([...this.givenNames,...this.artisanNames])) ?? names[start];
      this.artisanNames.add(nameKey(this.artisan));
      this.foreignEnvoys.clear();
      this.censure = null;
      this.reviewCount = 0;
      this.marshalLossesSinceReview = 0;
      this.marshalReviewCooldownUntil = -Infinity;
      this.replacementCount = 0;
      this.chairRemoved = false;
      this.introducedCourtiers = new Set();
      this.battleLosses = 0;
      this.mood = startingMoods[Math.floor(seededRandom(`${this.seed}:${reign}:ruler`)() * startingMoods.length)];
      this.marshalBond = false;
      this.commandChallenge = null;
      this.creditCrisis = null;
      this.chancellorRetirement = null;
      this.politicalConflictsStarted = 0;
      this.nextPoliticalConflict = Infinity;
      this.reignStarted = timeOf(snapshot.entry);
    }
    let foreignEnvoy = this.foreignEnvoys.get(otherId);
    if (otherId && !foreignEnvoy) {
      // Two envoys can come from the same city, even under different rulers.
      // Their given names are distinct. A polity title is never a birthplace.
      if (otherRuler) this.givenNames.add(nameKey(otherRuler.split(' ')[0]));
      const {envoyNames,firstNames,cultures} = this.story.cast;
      const local = cultures[this.cultures.get(otherId)];
      const pool = local?.envoys ?? envoyNames;
      const salt = `${this.seed}:${reign}:foreign:${otherId}`;
      const start = Math.floor(seededRandom(`novel:${salt}`)() * pool.length);
      const unavailable = new Set([...this.givenNames,...this.envoyGivens,...this.courtGivens]);
      const reserve = local?.firstNames ?? local?.rulers ?? firstNames;
      const given = availableName(pool,start,unavailable) ?? availableName(reserve,start,unavailable) ??
        this.newEnvoyName(local ?? this.story.cast,pool,start);
      this.givenNames.add(nameKey(given));
      this.envoyGivens.add(nameKey(given));
      foreignEnvoy = otherSeat ? renderStoryText(this.story,'book.interludes.origin',
        {foreignEnvoy:given,otherSeat}) : given;
      this.foreignEnvoys.set(otherId,foreignEnvoy);
    }
    return {...this.cast,foreignEnvoy,mood:this.mood};
  }

  newEnvoyName(local,pool,start) {
    const full = pool.flatMap(first => local.familyNames.map(house => fullStoryName(first,house,local.familyFirst)));
    return availableName(full,start,this.envoyGivens) ?? numberedName(full[start % full.length],this.envoyGivens);
  }

  newCourtier(role) {
    return storyName(`${this.seed}:${this.reign}:${role}`,this.namesForReign,this.givenNames,this.surnames,this.courtNames,this.courtGivens);
  }

  polityLabel(name, seat, culture, generated) {
    if (!name) return name;
    const configured = this.story.factions?.[name]?.display;
    if (configured) return configured;
    if (this.polityLabels.has(name)) return this.polityLabels.get(name);
    const rules = this.story.rules.names;
    if (!seat || !rules.historicalPolities || !this.historical || !(generated ?? isProceduralRealm(name))) return name;
    seat = rules.shortSeats?.[seat] ?? seat;
    const titles = [...(rules.seatTitles?.[culture] ?? []),...rules.genericTitles];
    const title = titles.find(title => !this.usedPolityLabels.has(title + ' of ' + seat)) ?? titles[0];
    let label = title + ' of ' + seat;
    for (let i = 2; this.usedPolityLabels.has(label); i++) label = title + ' of ' + seat + ' ' + regnalNumber(i);
    if (![...this.shortLabels.values()].includes(seat)) this.shortLabels.set(name,seat);
    this.polityLabels.set(name,label);
    this.usedPolityLabels.add(label);
    return label;
  }

  fieldCommander(facts) {
    const label = facts.theater?.front ?? facts.place ?? facts.capital;
    const now = timeOf(facts.entry);
    let assignment = this.regionalCommanders.get(label);
    if (!assignment || assignment.reign !== facts.reign || now - assignment.first >= this.rules.pacing.fieldCommandYears * 12) {
      const key = `${this.seed}:field:${facts.reign}:${label}:${now}`;
      const local = this.story.cast.cultures[this.realmCulture];
      const {firstNames,familyNames,familyFirst} = this.namesForReign;
      const fields = local?.fieldNames ?? firstNames;
      const houses = local?.familyNames ?? familyNames;
      const start = Math.floor(seededRandom(key)() * fields.length * houses.length);
      const names = fields.flatMap(given => houses.map(house => fullStoryName(given,house,familyFirst)));
      const name = availableName(names,start,this.courtNames);
      const display = phrase(this.story,name ? 'fieldOfficer' : 'unnamedOfficer',{commander:name,place:label});
      if (name) this.courtNames.add(nameKey(name));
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

  titledRuler(title,name) {
    if (!title || this.knownTitles.some(prefix => name.toLowerCase().startsWith(prefix))) return name;
    const given = nameKey(name.split(' ')[0]);
    if (this.feminineNames.has(given)) title = this.rules.names.feminineTitles[title] ?? title;
    return title + ' ' + name;
  }

  leaderName(name, {id,reign,culture,title,generated}) {
    if (!name) return name;
    const key = JSON.stringify([id,reign,name]);
    if (this.rulers.has(key)) return this.rulers.get(key);
    const names = this.story.cast.cultures[culture];
    const [given] = name.split(' of ');
    let label = this.titledRuler(title,name);
    if (generated) {
      const pool = names?.rulers ?? this.story.cast.firstNames;
      const start = Math.floor(seededRandom(`${this.seed}:leader:${name}`)() * pool.length);
      const distinct = names || this.leaderGivens.has(nameKey(given))
        ? availableName(pool,start,this.leaderGivens) ?? pool[start] : given;
      this.leaderGivens.add(nameKey(distinct));
      const base = this.titledRuler(title,distinct);
      const countKey = `${id}:${distinct}`;
      let count = (this.regnalCounts.get(countKey) ?? names?.regnal?.[distinct] ?? 0) + 1;
      label = count === 1 && !names?.regnal ? base : `${base} ${regnalNumber(count)}`;
      while (this.leaderLabels.has(label)) label = `${base} ${regnalNumber(++count)}`;
      this.regnalCounts.set(countKey,count);
    } else {
      this.leaderGivens.add(nameKey(name.split(' ')[0]));
    }
    this.rulers.set(key,label);
    this.leaderLabels.add(label);
    this.leaderNames.set(name,label);
    return label;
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
    if (type === 'battle' && details.winner !== id && ++this.battleLosses >= this.rules.plots.suspicionLosses && this.mood !== 'ruthless') {
      this.mood = 'suspicious';
    }
    if (details.countryId === id && details.eventId === 'revolt-battle' && details.contained) this.mood = 'ruthless';
  }

  familyBeat(facts) {
    const {entry,era,capital,id} = facts;
    const words = key => renderStoryText(this.story,`book.bonds.${key}`,{...facts,trade:era.trade});
    if (facts.ownLastStand) return null;
    if (facts.type === 'victory') return renderStoryText(this.story,'narration.victory',facts);
    if (!this.familyLoss && facts.details.territoryChanges?.some(move => move.from === id && move.name === this.familyHome)) {
      this.familyLoss = true;
      this.familyRecord.status = 'Displaced from ' + this.familyHome;
      return words('familyLoss');
    }
    if (entry.details.eventId === 'realm-fallen' && entry.details.countryId === id && this.familyYear != null) {
      return words(entry.year - this.familyFounded >= this.rules.pacing.generationYears ? 'familyEnding' : 'familyEscape');
    }
    if (this.familyEra === era || !this.rules.plots.familyEvents.includes(entry.type)) return null;
    const descendants = this.familyYear != null && entry.year - this.familyYear >= this.rules.pacing.generationYears;
    this.familyHome ??= capital;
    this.familyFounded ??= entry.year;
    this.familyYear = entry.year;
    this.familyEra = era;
    if (descendants && !facts.fresh('family descendants')) return null;
    return words(descendants ? 'descendants' : 'family');
  }

  foreignLetter(facts, direction, otherId) {
    const {entry,details} = facts;
    if (details.eventId !== 'war-declared' || !facts.foreignEnvoy) return null;
    const key = details.warId ?? entry.id;
    if (this.foreignLetters.has(key)) return null;
    this.foreignLetters.add(key);
    const context = {...facts,foreignCourt:facts.otherRuler ?? facts.other};
    const path = `book.interludes.${details.brokenOath ? 'oath' : direction}`;
    const variants = renderStoryText(this.story,path,context);
    const start = facts.nextVariant(path);
    const dry = /\b(?:passes|hills|steppe|mountains|highlands|desert|uplands)\b/i.test(`${facts.front} ${facts.place ?? ''}`);
    const suitable = line => !dry || !/\b(?:boatmen|boats?|riverboats?|landing|ferry|barge|wharf|quay|docks?)\b/i.test(line);
    const salutation = renderStoryText(this.story,'narration.correspondence.salutation',context);
    const sameSeat = facts.otherCapital && facts.other?.endsWith(' of ' + facts.otherSeat);
    const heading = renderStoryText(this.story,sameSeat ? 'book.interludes.homeHeading' : 'book.interludes.heading',context);
    const now = timeOf(entry);
    const send = text => {
      this.lastLetter = now;
      if (otherId != null) this.letterPolities.add(otherId);
      return {heading,text};
    };
    for (let step = 0; step < variants.length; step++) {
      const index = (step + start) % variants.length;
      if (suitable(variants[index]) && facts.fresh(`${path}.${index}`)) return send(variants[index]);
    }
    const report = spareStoryLine(this.story,'book.interludes.followups',context,suitable);
    const firstForPolity = otherId != null && !this.letterPolities.has(otherId);
    if (!report && now - this.lastLetter < (firstForPolity ? this.rules.pacing.newCorrespondentYears : this.rules.pacing.letterYears) * 12) return null;
    const body = report ? [report,spareStoryLine(this.story,'book.interludes.postscripts',context,suitable)] :
      [now - (this.lastLongLetter ?? -Infinity) >= this.rules.pacing.letterYears * 12 ? spareStoryLine(this.story,'book.later.letters',context,suitable) : ''];
    if (body[0]) this.lastLongLetter = now;
    if (!body[0]) return null;
    const address = body[0].startsWith('To ') ? '' : salutation;
    return send([address,details.brokenOath ? renderStoryText(this.story,'narration.correspondence.oath',context) : '',...body].filter(Boolean).join(' '));
  }

  chapterTitle(facts, reason, topic) {
    // Each candidate refers to the recorded event that opened the chapter.
    const candidate = renderStoryText(this.story,'book.titles.' + reason,{...facts,chapterTopic:topic});
    const title = chapterTitleCase(candidate);
    if (!this.chapterTitles.has(title)) return title;
    const dated = `${title} in ${dateOf(timeOf(facts.entry)).slice(4)}`;
    return this.chapterTitles.has(dated) ? `${title} in ${dateOf(timeOf(facts.entry))}` : dated;
  }

  chapterLead(facts, previous, war) {
    if (!previous) return {reason:'opening'};
    const event = facts.details.eventId;
    if (event === 'succession') this.chapterAccession = facts;
    if (timeOf(previous.entry) === timeOf(facts.entry) && !(previous.epitaph && facts.type === 'battle')) return null;
    if (this.chapterAccession || facts.reign !== previous.reign) {
      const accession = this.chapterAccession;
      this.chapterAccession = null;
      return {reason:'reign',accession};
    }
    if (facts.era !== previous.era) return {reason:'era'};
    if (facts.ownCapitalFell) return {reason:'capital'};
    if (facts.homecoming) return {reason:'homecoming'};
    const limits = this.rules.reports;
    const closedFront = facts.type === 'battle' && this.reign === 1 && war?.battles === limits.closedFrontBattle &&
      war.attackerWins === 0 && war.minRatio >= limits.musterRatio;
    if (closedFront) return {reason:'truce',closedFront:true};
    const span = timeOf(facts.entry) - this.pages.at(-1).opened;
    if (span < (this.reign === 1 ? this.rules.reading.openingChapterMonths : this.rules.reading.chapterMonths)) return null;
    if (event === 'war-ended' && (facts.details.battles ?? war?.battles ?? 0) >= limits.truceBattles) return {reason:'truce'};
    if (event === 'war-declared') return {reason:'war'};
    if (span >= limits.decadeMonths && Math.floor(previous.entry.year / limits.periodYears) !== Math.floor(facts.entry.year / limits.periodYears)) return {reason:'decade'};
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
        : ['war','capital','decade','homecoming'].includes(reason) ? context.place : context.capital) ?? context.capital;
      const epigraphFacts = {...facts,chapterTopic:topic};
      const closure = lead.closedFront ? facts.nextVariant('closed front epigraph') : Infinity;
      const closedFrontPath = closure < this.story.book.closedFrontEpigraphs.length ? `book.closedFrontEpigraphs.${closure}` : '';
      const title = closedFrontPath ? chapterTitleCase(renderStoryText(this.story,`${closedFrontPath}.title`,epigraphFacts)) :
        this.chapterTitle(context,reason,topic);
      this.chapterTitles.add(title);
      const eraPath = `eras.${this.story.eras.indexOf(facts.era)}`;
      let epigraph = '', attribution = '';
      if (facts.ownLastStand) {
        epigraph = renderStoryText(this.story,'narration.lastGate.words',epigraphFacts);
        attribution = renderStoryText(this.story,'narration.lastGate.source',epigraphFacts);
      } else if (closedFrontPath) {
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
        } else {
          const later = facts.nextVariant('book.later.epigraphs');
          if (later < this.story.book.later.epigraphs.length) {
            [epigraph,attribution] = takeStoryLine(this.story,'book.later.epigraphs',epigraphFacts,later);
          }
        }
      }
      if (!epigraph || /\b(?:steppe|plain|plains|coast|shore|sea|aegean|adriatic|delta)\b/i.test(topic) &&
        /\b(?:hills?|ridge|mountains?|cliff)\b/i.test(epigraph)) {
        [epigraph,attribution] = takeStoryLine(this.story,'narration.epigraphs',epigraphFacts,facts.nextVariant('narration.epigraphs'));
      }
      if (lead.closedFront && last.reason === 'truce') {
        for (const page of this.pages.slice().reverse()) {
          if (page.chapter !== last.chapter) break;
          Object.assign(page,{title,epigraph,attribution,fallbackTitle:undefined,politicalArcId:undefined,titleEvent:undefined});
        }
        if (last.scenes.length >= this.rules.reading.pageScenes) this.pages.push({...last,part:last.part + 1,scenes:[]});
        return this.pages.at(-1);
      }
      this.pages.push({ruler:context.ruler,reign:context.reign,chapter:++this.chapter,part:1,opened:now,title,epigraph,attribution,topic,reason,scenes:[]});
    } else if (last.scenes.length >= this.rules.reading.pageScenes) {
      this.pages.push({...last,part:last.part + 1,scenes:[]});
    }
    return this.pages.at(-1);
  }

  trackWar(facts, record) {
    const {details,place} = facts;
    const now = timeOf(facts.entry);
    if (details.warId == null) return null;
    let war = this.wars.get(details.warId);
    if (!war) {
      war = {firstPlace:place,year:facts.entry.year,battles:0,attackerWins:0,minRatio:Infinity,frontChanges:0,
        lastAction:now,theater:facts.theater,position:place};
      this.wars.set(details.warId,war);
    }
    facts.warYear = war.year;
    if (details.eventId === 'front-moved') {
      facts.frontGap = now - war.lastAction;
      war.lastAction = now;
      war.frontChanges++;
      if (war.theater && facts.theater && war.theater !== facts.theater) {
        facts.previousTheater = war.theater.front;
        facts.originOnPreviousFront = war.position === details.originName;
      }
      if (facts.theater) war.theater = facts.theater;
      war.position = place;
    }
    if (record) {
      if (war.theater && facts.theater && war.theater !== facts.theater) facts.previousTheater = war.theater.front;
      war.lastAction = now;
      war.battles++;
      const post = details.destination ?? place;
      if (record.kind === 'hold') {
        war.held ??= new Map();
        war.held.set(post,now);
      } else if (record.kind === 'defeat' && war.held?.has(post)) {
        const rules = this.rules.turningPoints;
        if (now - war.held.get(post) <= rules.reversalWindowMonths &&
            now - this.campaignStarted >= rules.reversalStartYears * 12 &&
            now - (this.lastReversal ?? -Infinity) >= rules.reversalYears * 12 &&
            !facts.ownCapitalFell && !facts.turningPoint) {
          const reaction = spareStoryLine(this.story,'narration.reversals',facts);
          if (reaction) {
            facts.turningPoint = [reaction];
            this.lastReversal = now;
          }
        }
        war.held.delete(post);
      }
      war.attackerWins += Number(details.winner === details.attacker);
      war.lastPlace = place;
      war.position = place;
      if (facts.theater) war.theater = facts.theater;
      const {attackSize,defenseSize} = details;
      war.lastBattle = {time:timeOf(facts.entry),strength:[attackSize,defenseSize],loss:[record.attackLoss,record.defenseLoss]};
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

  turningPoint(facts, record) {
    if (facts.ownLastStand) return;
    const rules = this.rules.turningPoints;
    const {details,place,entry,id} = facts;
    const {attackSize,defenseSize,winner,attacker,winnerCasualties,loserCasualties} = details;
    const now = timeOf(entry);
    const lost = details.territoryChanges?.find(move => move.from === id && move.name === facts.capital);
    if (lost) this.lostSeats.add(lost.provinceId ?? lost.name);
    if (facts.ownCapitalFell) return;
    const taken = details.territoryChanges?.find(move => move.to === id);
    const recovered = taken && this.lostSeats.delete(taken.provinceId ?? taken.name);
    const ratio = winner === attacker ? defenseSize / attackSize : attackSize / defenseSize;
    const high = Math.max(winnerCasualties,loserCasualties), low = Math.min(winnerCasualties,loserCasualties);
    const triggers = {
      homecoming:recovered,
      city:taken && rules.cities.includes(taken.name),
      outnumbered:rules.oddsResults.includes(record.kind) && attackSize > 0 && defenseSize > 0 &&
        ratio > rules.oddsAbove && now - (this.lastOddsScene ?? -Infinity) >= rules.oddsIntervalYears * 12,
      casualties:high >= rules.heavyLosses && high > rules.casualtyRatioAbove * low &&
        now - (this.lastCasualtyScene ?? -Infinity) >= rules.casualtyIntervalYears * 12,
    };
    const kind = rules.priority.find(key => triggers[key]);
    if (!kind) return;
    const context = {...facts,where:inPlace(place ?? record.place)};
    const words = path => renderStoryText(this.story,'narration.' + path,context);
    const freshText = path => spareStoryLine(this.story,'narration.' + path,context);
    if (kind === 'homecoming') {
      facts.homecoming = true;
      const key = this.familyLoss && this.familyHome === taken.name && facts.fresh('workshop key');
      if (key) this.familyRecord.status = 'Returned to ' + taken.name;
      if (key) return [...words('homecoming.key'),words(facts.capital === taken.name ? 'homecoming.present' : 'homecoming.elsewhere')];
      const scene = freshText('otherReturns') ?? (facts.fresh('old seat') ? words('homecoming.recovered') : freshText('city'));
      const court = facts.capital !== taken.name && freshText('recoverySeat');
      if (scene) return [...scene,...(court ? [court] : [])];
      return;
    }
    if (kind === 'city') return freshText('city');
    if (kind === 'outnumbered') {
      this.lastOddsScene = now;
      facts.oddsScene = true;
      context.ratio = this.story.narration.odds.ratioWords[Math.floor(ratio)] ?? countText(Math.floor(ratio));
      const path = winner === attacker ? 'narration.odds.taken' : 'narration.odds.held';
      return [takeStoryLine(this.story,path,context,facts.nextVariant(path)),freshText('odds.reactions')].filter(Boolean);
    }
    const attackingSide = (winner === attacker) === (high === winnerCasualties);
    context.hardestHit = attackingSide ? record.attacker : record.defender;
    this.lastCasualtyScene = now;
    const loss = freshText('casualties');
    if (loss) return [loss];
  }

  scenePacing(facts, beats, hasCourtScene, war, record, otherId, direction) {
    const {details,type} = facts;
    let spotlight = !!facts.turningPoint || !!beats.length || hasCourtScene || !!facts.battleEpisode || facts.capitalFell || details.eliminated != null ||
      ['succession','realm-fallen','revolt-independence','revolt-battle'].includes(details.eventId) || type === 'victory';
    let routine;
    const muster = record && !facts.ownLastStand && casualtyContext(this.story,facts,record);
    if (record) {
      const capture = record.kind === 'capture' || record.kind === 'defeat';
      if (record.unopposed) record.unopposedNote = facts.fresh('unopposed occupation');
      const ownLoss = details.winner === facts.id ? details.winnerCasualties : details.loserCasualties;
      const firstHeavyAction = war?.battles === 1 && ownLoss >= this.rules.reports.firstHeavyLoss;
      spotlight ||= capture || firstHeavyAction;
      if (!spotlight) routine = {...record,type:'battle',
        key:`battle:${details.warId ?? otherId}:${war?.frontChanges}:${record.place}:${record.kind}`};
    } else if (details.eventId === 'supply-loss' && !spotlight && facts.place != null) {
      routine = {type:'supply',place:facts.place,lost:details.lost,key:`supply:${facts.place}`};
    }
    const paragraphs = storyDraft(this.story,facts,direction,record,spotlight) ?? [facts.narrativeEntry];
    if (details.eventId === 'succession') {
      const audience = spareStoryLine(this.story,'scenes.continuity.bridges.reign',facts);
      if (audience) paragraphs.splice(1,0,audience);
    }
    if (facts.turningPoint) facts.markAuthored();
    if (record && facts.previousTheater && facts.fresh(`unreported theater.${details.warId}.${facts.previousTheater}.${facts.front}`)) {
      paragraphs.unshift(renderStoryText(this.story,'narration.fallback.shift',{...facts,where:inPlace(facts.previousTheater)}));
      facts.markAuthored();
    }
    if (muster) {
      facts.muster = muster;
      paragraphs.push(muster);
      facts.markAuthored();
    }
    if (routine && paragraphs.length > 1) routine = null;
    return {spotlight,routine,paragraphs:[...paragraphs,...beats]};
  }

  advancePlots(facts, otherId) {
    const {type, details, id} = facts;
    const {eventId, warId} = details;
    const {plots,reports} = this.rules;
    const now = timeOf(facts.entry);
    const beats = [], domesticBeats = [];
    const beat = (key, extra, target = beats) => {
      if (facts.fresh(`plot.${key}`)) target.push(renderStoryText(this.story,`scenes.continuity.plots.${key}`,{...facts,...extra}));
    };

    const {place,front} = facts;
    if (facts.transition) this.supplyIncidents.clear();
    for (const change of details.territoryChanges ?? []) {
      this.supplyIncidents.delete(change.provinceId ?? change.name);
    }
    // The transfer of the last province is conclusive. The subsequent fall
    // record can close existing stories, but there is no court left to govern.
    if (facts.ownLastStand || facts.final) {
      if (facts.final) {
        if (this.courtSecret && eventId === 'realm-fallen') beat('scandalFall',this.courtSecret);
        this.advancePoliticalConflict(facts,domesticBeats,beats);
      }
      return {beats,domesticBeats};
    }
    if (eventId === 'front-moved') {
      if (front === plots.road.region && facts.terrain !== plots.road.exceptTerrain) beat('italianRoad');
      if (place === plots.steppe || details.originName === plots.steppe) beat('steppe');
    }
    if (eventId === 'capital-moved') {
      if (this.lastLostSeat) this.courtRelocatedAt = now;
      if (this.lastLostSeat && facts.fresh('evacuation hearing')) {
        beats.push(...renderStoryText(this.story,'book.disasters.relief',{...facts,oldCapital:this.lastLostSeat}));
        this.evacuationLedger = {oldCapital:this.lastLostSeat,at:now,capital:facts.capital};
      }
      this.lastLostSeat = null;
      if (this.familyHome && this.familyHome !== facts.capital) beat('newCapital');
    }
    if (this.evacuationLedger?.capital === facts.capital && now >= this.evacuationLedger.at + plots.evacuationClaimsMonths &&
      (eventId === 'war-ended' || type === 'research')) {
      beats.push(renderStoryText(this.story,'book.bonds.evacuationClaims',{...facts,oldCapital:this.evacuationLedger.oldCapital}));
      this.evacuationLedger = null;
    }
    // A historian’s period label does not mean that the court issued a new seal.
    if (type === 'rename' && eventId !== 'court-shift') {
      if (this.polityLabels.has(facts.entry.details.newName)) beats.push(renderStoryText(this.story,'narration.rename',facts));
      beat('newName');
    }
    if (eventId === 'revolt-started') {
      const prior = this.placesInRevolt.get(place) ?? {first:now,count:0};
      this.placesInRevolt.set(place,prior);
      if (++prior.count === plots.returningRevolt && now - prior.first >= this.rules.pacing.revoltGenerationYears * 12) beat('revoltReturns');
    }
    if (eventId === 'supply-loss' && place && details.lost > 0) {
      const lost = (this.supplyByPlace.get(place) ?? 0) + details.lost;
      this.supplyByPlace.set(place,lost);
      if (details.limit < reports.lowSupplyLimit && lost > reports.lowSupplyLosses) beat('lastSupply');
      const post = details.provinceId ?? place;
      const incident = this.supplyIncidents.get(post);
      const report = incident && now - incident.last <= reports.supplyGapMonths && now - incident.first < reports.supplySpanMonths
        ? incident : {first:now,ids:[],byMonth:new Map(),losses:0,described:false};
      facts.repeatSupply = report === incident;
      report.last = now;
      report.ids.push(facts.entry.id);
      report.byMonth.set(now,(report.byMonth.get(now) ?? 0) + details.lost);
      report.losses += details.lost;
      this.supplyIncidents.set(post,report);
      if (report.losses >= reports.supplyDisaster && !report.described) {
        report.described = true;
        facts.supplyStart = report.first;
        facts.supplyCovered = report.ids.slice(0,-1);
        const supplyLosses = countText(report.losses), supplyLimit = countText(details.limit);
        const supplyPeriod = report.first === now ? dateOf(now) : `${dateOf(report.first)}–${dateOf(now)}`;
        const amounts = narrativeList.format([...report.byMonth].map(([time,loss]) =>
          phrase(this.story,'monthlyLoss',{total:countText(loss),month:monthNames[((time % 12) + 12) % 12]})));
        const supplyBreakdown = report.byMonth.size > 1 ? renderStoryText(this.story,'narration.supply.monthly',{amounts}) : '';
        const context = {...facts,where:inPlace(place),supplyLosses,supplyLimit,supplyPeriod,supplyBreakdown};
        if (facts.fresh('major supply disaster')) {
          beats.push(...renderStoryText(this.story,'book.disasters.supply',context));
        } else if (facts.fresh('second supply disaster')) {
          beats.push(...renderStoryText(this.story,'book.disasters.supplyLater',context));
        } else beats.push(renderStoryText(this.story,'narration.supply.summary',context));
        if (facts.fresh('supply ceiling explanation')) {
          beats[beats.length - 1] += ' ' + renderStoryText(this.story,'narration.supply.explanation',context);
        }
      }
    }

    if (otherId && facts.other) {
      const seat = facts.otherCapital && facts.otherSeat;
      const earlierOwner = this.foreignSeatOwners.get(seat);
      const lastPolity = this.foreignPolities.get(otherId);
      const formerPolity = lastPolity && lastPolity !== facts.polity ? lastPolity :
        earlierOwner && earlierOwner.id !== otherId ? earlierOwner.polity : null;
      if (details.eventId === 'war-declared' && facts.polity === plots.overseasCourt.polity &&
        place === plots.overseasCourt.place && lastPolity && facts.fresh('Cosenza overseas')) {
        const salernoCourt = /\bNaples\b/i.test(lastPolity) ? lastPolity : plots.overseasCourt.source;
        beats.push(renderStoryText(this.story,'book.bonds.overseasCourt',{...facts,formerPolity:lastPolity,salernoCourt}));
      } else if (formerPolity && formerPolity !== facts.polity) {
        const path = 'book.bonds.polityChanges.' + facts.rawOther;
        const fallback = earlierOwner && earlierOwner.id !== otherId
          ? facts.polity.endsWith(' of ' + seat) ? 'succeeded' : 'replaced' : 'renamed';
        beats.push(renderStoryText(this.story,storyPath(this.story,path) ? path : 'narration.fallback.' + fallback,
          {...facts,other:facts.polity,formerPolity,where:inPlace(facts.otherSeat)}));
      }
      this.foreignPolities.set(otherId,facts.polity);
      if (seat) this.foreignSeatOwners.set(seat,{id:otherId,polity:facts.polity});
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
    const accession = eventId === 'succession';
    if (details.effect === 'charm' && facts.fresh('court scandal arc')) {
      this.courtSecret = {keeper:facts.keeper,envoy:facts.envoy,rival:facts.rival,chancellor:facts.chancellor,
        marshal:facts.marshal,stage:1,next:now + plots.scandalMonths,linked:this.commandChallenge?.linksHearing};
      beats.push(renderStoryText(this.story,'scenes.continuity.phrases.keepSecret',facts));
    } else if (this.courtSecret && accession) {
      beat('scandalSuccession',{...this.courtSecret,newRoleHolder:facts.ruler});
      this.courtSecret = null;
    }

    if (type === 'battle') {
      const bond = (key, extra) => beats.push(renderStoryText(this.story,`book.bonds.${key}`,{...facts,...extra}));
      if (!this.marshalBond) {
        this.marshalBond = true;
        if (facts.fresh('riverboat rescue')) bond('marshal');
      }
      const won = details.winner === id;
      const taken = details.territoryChanges?.find(change => change.to === id && change.name);
      if (taken && this.lostProvinces.delete(taken.name) && !facts.turningPoint) beat('recovered');
      const lostGround = details.territoryChanges?.some(change => change.from === id) === true;
      const command = this.rules.command;
      const graveDefeat = !won && (lostGround && details.loserCasualties >= command.graveCasualties || facts.ownCapitalFell);
      const context = {...facts,reviewPlace:place ?? facts.front};
      const review = action => spareStoryLine(this.story,'book.commandReviews.' + action,context) ||
        takeStoryLine(this.story,'narration.command.' + action,context,facts.nextVariant('review.' + action));
      if (lostGround) this.marshalLossesSinceReview++;
      const reviewDue = now >= this.marshalReviewCooldownUntil && this.reviewCount < command.maximumReviews &&
        (graveDefeat || lostGround && this.marshalLossesSinceReview >= command.lossesBeforeReview);
      if (!this.censure && now > this.reignStarted && reviewDue) {
        this.reviewCount++;
        this.marshalLossesSinceReview = 0;
        this.censure = {marshal:facts.marshal,remaining:command.battlesBeforeVerdict,place:context.reviewPlace,
          earliest:now + command.settleAfterMonths};
        facts.marshalAuthority = {marshal:facts.marshal,action:'suspended'};
        if (this.reign === 1 && !facts.hasUsed('plot.censure')) {
          beat('censure');
          if (!this.chairRemoved && facts.fresh('chair censure')) bond('censure');
        } else beats.push(review('suspended'));
      } else if (this.censure?.marshal === facts.marshal && now >= this.censure.earliest &&
        (facts.ownCapitalFell || --this.censure.remaining <= 0 && (won || graveDefeat))) {
        context.reviewOrigin = this.censure.place;
        this.censure = null;
        this.marshalLossesSinceReview = 0;
        if (won && !facts.ownCapitalFell) {
          this.marshalReviewCooldownUntil = now + command.cooldownMonths;
          facts.marshalAuthority = {marshal:facts.marshal,action:'restored'};
          if (this.reign === 1 && !facts.hasUsed('plot.restored')) {
            beat('restored');
            if (!this.chairRemoved && facts.fresh('chair restored')) bond('restored');
          } else beats.push(review('restored'));
        } else {
          const formerMarshal = this.cast.marshal;
          const newMarshal = this.replacementMarshal;
          facts.marshalAuthority = {marshal:formerMarshal,action:'dismissed'};
          beat('dismissed',{formerMarshal,newMarshal});
          if (this.reign === 1 && facts.fresh('chair dismissed')) {
            this.chairRemoved = true;
            bond('dismissed',{oldMarshal:formerMarshal,newMarshal});
          }
          else beats.push(spareStoryLine(this.story,'book.commandReviews.dismissed',{...context,formerMarshal,newMarshal}) ||
            renderStoryText(this.story,'narration.command.dismissed',{...context,formerMarshal,newMarshal}));
          this.activePeople.get('marshal').status = 'Dismissed';
          this.recordPerson('marshal',newMarshal,facts.entry,this.displayRealm);
          this.cast.marshal = newMarshal;
          this.replacementMarshal = this.newCourtier(`relief:${++this.replacementCount}`);
          this.reviewCount = 0;
          this.marshalReviewCooldownUntil = now + command.replacementGraceMonths;
          if (!this.commandPlotStarted) {
            this.commandPlotStarted = true;
            this.commandChallenge = {stage:0,at:now};
          }
        }
      }
      const lost = details.territoryChanges?.find(change => change.from === id && change.name);
      if (lost) this.lostProvinces.add(lost.name);
      if (facts.ownCapitalFell) {
        this.lastLostSeat = facts.capital;
        if (facts.fresh('capital breached')) facts.evacuation = renderStoryText(this.story,'book.disasters.capital',facts);
        else {
          const slot = facts.nextVariant('book.disasters.laterCapitals');
          if (slot < this.story.book.disasters.laterCapitals.length) {
            facts.evacuation = takeStoryLine(this.story,'book.disasters.laterCapitals',facts,slot);
          }
        }
      }
      if (lost && details.loserCasualties >= reports.majorDefeat) beat('majorDefeat');
      if (lost && otherId && !this.grudges.size && !this.usedBeats.has('plot.grudgeBegins')) {
        this.grudges.set(otherId,lost.name);
        beat('grudgeBegins',{grudgePlace:lost.name});
      }
      if (warId != null) {
        const supply = this.provisioning.get(warId) ?? {battles:0,otherId};
        supply.battles++;
        if (supply.battles === plots.levyBattle && !this.supplyPlotStarted) {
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
          this.creditCrisis = {stage:0,at:now};
        }
        this.provisioning.delete(war);
      }
    }
    if (eventId === 'war-ended' && otherId) {
      this.truces.set(otherId,{signed:dateOf(now),expiry:facts.truce?.expiry,envoy:facts.foreignEnvoy,expired:false});
    }
    if (eventId === 'truce-expired' && this.truces.has(otherId)) {
      const truce = this.truces.get(otherId);
      facts.treaty = truce;
      facts.expiryAlreadyTold = truce.expiry === dateOf(now);
      truce.expired = true;
    }
    if (eventId === 'war-declared' && this.truces.get(otherId)?.expired) {
      const treaty = this.truces.get(otherId);
      const line = spareStoryLine(this.story,'scenes.continuity.plots.renewedWar',{...facts,foreignEnvoy:treaty.envoy ?? facts.foreignEnvoy});
      if (line) beats.push(line);
      this.truces.delete(otherId);
    }
    // A court hearing can use the evidence of the former officers. Only the
    // holder of the seal after this month's battle may make a nomination.
    const secret = this.courtSecret;
    if (secret && now >= secret.next && facts.supplyStart == null) {
      const witnesses = {...secret,marshal:this.cast.marshal};
      if (secret.stage === 1) {
        beat(secret.linked ? 'scandalHearing' : 'scandalHearingUnlinked',witnesses,domesticBeats);
        if (secret.linked) this.commandChallenge = null;
        secret.stage = 2;
        secret.next = now + plots.verdictMonths;
      } else {
        beat('scandalVerdict',witnesses,domesticBeats);
        if (facts.chancellor === secret.chancellor) this.chancellorRetirement = now + plots.retirementMonths;
        this.courtSecret = null;
      }
    }
    if (facts.supplyStart == null && this.reign === 1 && now - this.reignStarted >= plots.olderCourtYears * 12 && facts.fresh('the first court grows old')) {
      domesticBeats.push(renderStoryText(this.story,'book.bonds.olderCourt',facts));
    }
    if (facts.supplyStart == null && this.chancellorRetirement != null && now >= this.chancellorRetirement) {
      this.chancellorRetirement = null;
      const newRoleHolder = this.newCourtier('accounts');
      domesticBeats.push(renderStoryText(this.story,'book.bonds.retirement',{...facts,newRoleHolder}));
      this.activePeople.get('chancellor').status = 'Retired';
      this.recordPerson('chancellor',newRoleHolder,facts.entry,this.displayRealm);
      this.cast.chancellor = newRoleHolder;
      this.retirementFollowup = newRoleHolder;
    } else if (this.retirementFollowup === facts.chancellor && eventId === 'war-ended') {
      domesticBeats.push(renderStoryText(this.story,'book.bonds.retirementFollowup',facts));
      this.retirementFollowup = null;
    }
    if (facts.supplyStart == null) this.advanceCourtArcs({...facts,...this.cast},domesticBeats);
    this.advancePoliticalConflict(facts,domesticBeats,beats);
    return {beats,domesticBeats};
  }

  advanceCourtArcs(facts, beats) {
    const {type,details,entry} = facts;
    const now = timeOf(entry);
    const chair = this.story.book.bonds[this.chairRemoved ? 'chairMissing' : 'chairPresent'];
    for (const name of ['commandChallenge','creditCrisis']) {
      const steps = this.rules.arcs[name];
      const arc = this[name];
      if (!arc) continue;
      const step = steps[arc.stage];
      if (now < arc.at + step.after || step.on && !step.on.includes(type) && !step.on.includes(details.eventId)) continue;
      for (const key of step.passages) beats.push(renderStoryText(this.story,'book.bonds.' + key,{...facts,chair}));
      if (step.linksHearing) arc.linksHearing = true;
      arc.at = now;
      if (++arc.stage === steps.length) this[name] = null;
    }
  }

  advancePoliticalConflict(facts, domesticBeats, eventBeats) {
    const {entry,details,type} = facts;
    const now = timeOf(entry);
    const accession = details.eventId === 'succession';
    const final = details.eventId === 'realm-fallen' && details.countryId === facts.id || type === 'victory';
    const publish = (arc,stage,passage) => {
      (facts.courtScenes ??= []).push({reign:arc.reign,opened:arc.opened,title:arc.title,stage});
      (accession || final ? eventBeats : domesticBeats).push(passage);
    };
    const show = arc => {
      const stage = courtConflictStages[arc.stage];
      // Office titles follow the current appointments. A past officeholder can
      // still appear by name where the handover expressly concerns their work.
      const cast = {...facts,...this.cast};
      const passage = renderStoryText(this.story,(arc.path ?? 'narration.dispute') + '.' + stage,{...cast,subject:arc.subject});
      publish(arc,stage,passage);
      arc.stage++;
      if (arc.stage === courtConflictStages.length) {
        this.politicalConflict = null;
        this.nextPoliticalConflict = now + this.rules.pacing.courtRestYears * 12;
      } else {
        // Zero joins two parts of a single encounter. Waiting for another
        // campaign event here could strand someone mid-action for years.
        arc.next = now + arc.delays[arc.stage-1];
        if (arc.next === now) show(arc);
      }
    };
    const start = pool => {
      const slot = facts.nextVariant(pool);
      const definition = storyPath(this.story,pool)[slot];
      if (!definition && !accession) {
        this.nextPoliticalConflict = Infinity;
        return;
      }
      const subjects = this.story.narration.dispute.subjects;
      const subject = definition?.subject ?? (definition ? phrase(this.story,'petitions') :
        'the ' + subjects[(facts.reign + this.politicalConflictsStarted) % subjects.length]);
      const arc = {
        title:definition?.title ?? phrase(this.story,'disputeTitle',{subject}), subject,
        path:definition && `${pool}.${slot}`, stage:0, next:now, opened:entry.id, reign:facts.reign,
        delays:['pressure','decision','aftermath'].map(stage => definition?.[stage + 'After'] ?? this.rules.pacing[stage + 'Months']),
        handover:definition?.handover,
      };
      this.politicalConflictsStarted++;
      this.politicalConflict = arc;
      show(arc);
    };
    if (accession || final) {
      const old = this.politicalConflict;
      if (old) {
        const end = final ? type === 'victory' ? 'victory' : 'closed' : 'handover';
        const path = !final && old.handover ? old.path + '.handover' : 'narration.dispute.' + end;
        const ending = renderStoryText(this.story,path,{...facts,...this.cast,subject:old.subject});
        publish(old,final ? 'closed' : 'handover',ending);
        this.politicalConflict = null;
      }
      if (accession) start('book.courtConflicts');
      return;
    }
    // Mundane dates remain available for the court, but a notice that was already
    // given in the truce should not become a new printed date just to host a scene.
    if (details.eventId === 'truce-expired' || facts.reign === 1 || facts.supplyStart != null) return;
    if (this.politicalConflict && now >= this.politicalConflict.next) {
      show(this.politicalConflict);
    } else if (!this.politicalConflict && this.politicalConflictsStarted < this.rules.pacing.courtStoriesPerReign && now >= this.nextPoliticalConflict) {
      start(this.politicalConflictsStarted === 1 ? 'book.courtAftershocks' : 'book.courtLateConflicts');
    }
  }

  householdStory(facts,war) {
    const {details,entry} = facts;
    if (!war || facts.ownLastStand) return;
    const now = timeOf(entry);
    if (details.eventId === 'war-declared' && now >= (this.nextHousehold ?? -Infinity)) {
      const slot = facts.nextVariant('book.household');
      if (!this.story.book.household[slot]) return;
      this.nextHousehold = now + this.rules.pacing.householdYears * 12;
      war.household = {slot,artisan:facts.artisan,artisanName:facts.artisanName,homeFront:facts.place ?? facts.front,started:now};
    }
    const arc = war.household;
    if (!arc || now - arc.started > this.rules.pacing.householdSpanYears * 12) return;
    let stage;
    if (details.eventId === 'war-declared') stage = 'departure';
    else if (entry.type === 'battle' && !arc.news && now > arc.started) {
      stage = 'news';
      arc.news = true;
    } else if (details.eventId === 'war-ended') {
      stage = arc.news ? 'return' : 'quietReturn';
      war.household = null;
    }
    if (stage) return renderStoryText(this.story,`book.household.${arc.slot}.${stage}`,{...facts,...arc});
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
    const localFaction = story.factions?.[snapshot.realm];
    const foreignFaction = story.factions?.[snapshot.other];
    this.realmCulture = this.cultureFor(this.archive.id,snapshot.realm,snapshot.capital);
    const foreignCulture = this.cultureFor(otherId,snapshot.other,snapshot.otherCapital);
    this.historical ??= snapshot.historical ?? !!(this.realmCulture || snapshot.rulerPlace);
    this.polityLabel(snapshot.realm,location.capital,this.realmCulture,snapshot.realmGenerated);
    this.polityLabel(snapshot.other,location.otherSeat,foreignCulture,snapshot.otherGenerated);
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
    const facts = {...snapshot,...cast,...location,type,era,id:this.archive.id,rawOther:snapshot.other,family:this.family,nextVariant,fresh,hasUsed:key => this.usedBeats.has(key),markAuthored};
    facts.artisan = this.artisan;
    facts.artisanName = fullStoryName(this.artisan,this.family,this.namesForReign.familyFirst);
    const home = {id:facts.id,reign,culture:this.realmCulture,
      title:localFaction?.rulerTitle ?? story.cast.cultures[this.realmCulture]?.rulerTitle ?? rulerTitle(this.rules.names.rulerTitles,this.polityLabel(snapshot.realm)),
      generated:snapshot.rulerGenerated ?? !!snapshot.rulerPlace};
    const abroad = {id:otherId,reign:snapshot.otherReign,culture:foreignCulture,
      title:foreignFaction?.rulerTitle ?? story.cast.cultures[foreignCulture]?.rulerTitle ?? rulerTitle(this.rules.names.rulerTitles,this.polityLabel(snapshot.other)),
      generated:snapshot.otherRulerGenerated ?? !!snapshot.otherRulerPlace};
    facts.ruler = this.leaderName(facts.ruler,home);
    facts.heir = facts.ruler.replace(/^(?:Emperor|Empress) /,'');
    facts.otherRuler = this.leaderName(facts.otherRuler,abroad);
    const formal = type === 'rename' || details.eventId === 'realm-fallen' || details.eventId === 'campaign-start' ||
      details.eventId === 'revolt-independence' || details.eventId === 'war-declared';
    const nameRealm = name => {
      const short = this.shortLabels.get(name);
      if (name === snapshot.realm && short && (!formal || details.eventId === 'war-declared') &&
          short !== facts.place && short !== facts.details.originName) return short;
      return factionName(story,name,this.polityLabel(name));
    };
    const realmAliases = new Map();
    for (const name of [...(snapshot.names ?? []),snapshot.realm,snapshot.other,details.previousName,details.newName,
      details.allianceTarget,...(details.sides ?? []).map(side => side.name)].filter(Boolean)) {
      const label = this.polityLabel(name);
      if (label !== name) realmAliases.set(name,label);
    }
    facts.narrativeEntry = replaceStoryNames(facts.narrativeEntry,Object.fromEntries(realmAliases));
    this.displayRealm = this.polityLabel(snapshot.realm);
    this.recordCourt({...facts,realm:this.displayRealm,other:this.polityLabel(snapshot.other)},otherId,formerReign);
    facts.polity = factionName(story,snapshot.other,this.polityLabel(snapshot.other));
    facts.realm = nameRealm(facts.realm);
    facts.other = nameRealm(facts.other);
    for (const key of ['previousName','newName','allianceTarget']) {
      if (facts.details[key]) facts.details[key] = nameRealm(facts.details[key]);
    }
    const previous = this.archive.events[this.length - 1];
    const actor = (name,id) => {
      if (id === facts.id && name === previous?.ruler && name !== snapshot.ruler) return this.scenes.at(-1).ruler;
      if (id === facts.id) return this.leaderName(name,home);
      if (id === otherId) return this.leaderName(name,abroad);
      return name;
    };
    if (details.previousLeader) facts.details.previousLeader = details.previousLeader === previous?.ruler
      ? this.scenes.at(-1).ruler : actor(details.previousLeader,facts.id);
    if (details.leader) facts.details.leader = actor(details.leader,details.countryId);
    if (details.leaders) facts.details.leaders = details.leaders.map((name,index) => actor(name,details.realmIds[index]));
    if (details.sides) facts.details.sides = details.sides.map(side =>
      ({...side,name:nameRealm(side.name),ruler:actor(side.ruler,side.id)}));
    this.updateMood(facts);
    facts.mood = this.mood;
    const last = this.scenes.at(-1);
    const season = storySeason(entry.month,snapshot.latitude);
    if (type === 'battle' || details.eventId === 'front-moved') facts.fieldCommander = this.fieldCommander(facts);
    const record = type === 'battle' ? battleRecord(story,facts) : null;
    facts.ownLastStand = !!record && details.loser === facts.id && details.eliminated != null;
    facts.ownCapitalFell = facts.ownLastStand || !!(record && details.loser === facts.id && (snapshot.capitalFell ||
      facts.details.territoryChanges?.some(move => move.from === facts.id && move.name === facts.capital)));
    facts.final = type === 'victory' || details.eventId === 'realm-fallen' && details.countryId === facts.id;
    facts.transition = facts.final || facts.ownCapitalFell || type === 'rename' ||
      this.rules.reading.breakAt.includes(details.eventId);
    // applyEvent logs a succession for each victim, then one joint notice.
    // Keep that notice in the index without staging the death a second time.
    if (details.eventId === 'succession') this.lastSuccession = entry;
    const duplicateDeath = details.effect === 'death' && this.lastSuccession &&
      timeOf(this.lastSuccession) === timeOf(entry) &&
      details.leaders?.[details.realmIds.indexOf(facts.id)] === this.lastSuccession.details.previousLeader;
    if (record) facts.turningPoint = this.turningPoint(facts,record);
    const war = this.trackWar(facts,record);
    if (type === 'truce' && details.sides) facts.truce = truceReport(story,facts,war);
    if (details.eventId === 'succession') facts.formerKeeper = formerKeeper ?? phrase(story,'formerKeeper');
    const subject = storySubject(facts);
    const direction = details.eventId === 'war-declared' ? details.attacker === facts.id ? 'outgoing' : 'incoming' : '';
    if (direction) {
      facts.warSpark = nextVariant(`war spark.${direction}`);
    }
    const page = this.chapterPage(facts,last,war);
    const bridge = storyBridge(story,facts,last);
    const {beats,domesticBeats} = duplicateDeath ? {beats:[],domesticBeats:[]} : this.advancePlots(facts,otherId);
    const politicalOpening = facts.courtScenes?.find(beat => beat.stage === 'opening');
    if (politicalOpening && page.part === 1 && page.scenes.length === 0 && page.reason !== 'capital') {
      const title = chapterTitleCase(politicalOpening.title);
      if (!this.chapterTitles.has(title)) {
        this.chapterTitles.add(title);
        page.fallbackTitle = page.title;
        page.politicalArcId = politicalOpening.opened;
        page.title = title;
        page.titleEvent = entry.id;
      }
    }
    const now = timeOf(entry);
    this.campaignStarted ??= now;
    if (record && !facts.turningPoint && !record.unopposed && now - this.campaignStarted >= this.rules.pacing.battleStartYears * 12 && !facts.ownCapitalFell &&
      now - this.lastBattleEpisode >= this.rules.pacing.battleYears * 12) {
      const slot = nextVariant('book.later.battles');
      if (slot < story.book.later.battles.length) {
        facts.battleEpisode = takeStoryLine(story,'book.later.battles',facts,slot);
        this.lastBattleEpisode = now;
      }
    }
    const resettlement = details.field === 'farming' && now - this.courtRelocatedAt <= this.rules.plots.resettlementYears * 12;
    const researchDue = this.reign === 1 ? details.level === this.rules.pacing.firstResearchLevel : resettlement || now - this.lastResearchEpisode >= this.rules.pacing.researchYears * 12;
    if (type === 'research' && researchDue && Object.hasOwn(story.book.later.research,details.field)) {
      facts.researchEpisode = spareStoryLine(story,`book.later.research.${details.field}`,facts);
      if (facts.researchEpisode) this.lastResearchEpisode = now;
    }
    const {spotlight,routine,paragraphs} = duplicateDeath ? {spotlight:false,paragraphs:[]} :
      this.scenePacing(facts,beats,domesticBeats.length > 0,war,record,otherId,direction);
    if (paragraphs.length) {
      if (record && !record.unopposed && paragraphs.length > 1 && fresh(`weather.${season}`)) {
        paragraphs[0] += ' ' + renderStoryText(story,`book.weather.${season}`,facts);
      }
      if (direction && paragraphs.length > 1) {
        const speech = spareStoryLine(story,`scenes.war-declared.rulerMoods.${facts.mood}`,facts);
        if (speech) paragraphs.splice(2,0,speech);
      }
      const family = this.familyBeat(facts);
      if (family) {
        markAuthored();
        paragraphs.push(family);
      }
    }
    const epitaphFacts = {...facts,previousRuler:facts.details.previousLeader};
    const epitaph = details.eventId === 'succession' ? (reign <= this.rules.pacing.earlyReigns ? [
      spareStoryLine(story,'book.epitaph.public',epitaphFacts),
      fresh(`epitaph.${formerMood}`) ? renderStoryText(story,`book.epitaph.streets.${formerMood ?? 'pragmatic'}`,epitaphFacts) : '',
    ].filter(Boolean) : [
      spareStoryLine(story,'book.later.epitaphs',epitaphFacts) || renderStoryText(story,'narration.fallback.epitaph',epitaphFacts),
    ]) : [];
    const interlude = facts.letter = this.foreignLetter(facts,direction,otherId);
    const household = this.householdStory(facts,war);
    const namedEnvoy = [...paragraphs,...domesticBeats].some(line => line.includes(facts.foreignEnvoy));
    const nameAmbassador = line => !namedEnvoy && facts.foreignEnvoy
      ? line.replace(/\bThe ambassador\b/g,facts.foreignEnvoy) : line;
    const qualify = line => {
      let passage = nameAmbassador(line);
      for (const role of domesticRoles) {
        const name = facts[role];
        if (this.introducedCourtiers.has(name) || !passage.includes(name)) continue;
        this.introducedCourtiers.add(name);
        if (!passage.toLowerCase().includes(role)) {
          const office = role === 'rival' ? phrase(story,'rival') : capitalize(role);
          passage = passage.replace(name,(_,offset) => {
            const start = offset === 0 || /[.!?][”’"]?\s+$/.test(passage.slice(0,offset));
            return (start ? capitalize(office) : office) + ' ' + name;
          });
        }
      }
      return storyTypography(passage);
    };
    const eventParagraphs = paragraphs.map(qualify);
    const domesticParagraphs = domesticBeats.map(qualify);
    const passage = novelPassage(story,facts,eventParagraphs,record,war,authored,!page.scenes.length && page.part === 1,household);
    const draft = [...passage,...(household ? [household] : [])].map(storyTypography);
    const moves = details.territoryChanges ?? [];
    const movement = moves.length ? moves[0].from === facts.id ? 'territory lost' : 'territory gained' : '';
    const advance = record && moves.length === 1 && paragraphs.length === 1 && !domesticBeats.length && !authored && !bridge &&
      !facts.capitalFell && !record.unopposed ? {...record,theater:facts.theater?.front} : null;
    const scene = {entry, reign, artisan:facts.artisan, familyFirst:this.namesForReign.familyFirst, ruler:facts.ruler, backdrop:era.name, bridge:bridge && storyTypography(bridge),
      paragraphs:[...eventParagraphs,...domesticParagraphs], eventParagraphs,domesticParagraphs, ...cast, mood:this.mood, era, subject,
      place:facts.place, frontGap:facts.frontGap, previousTheater:facts.previousTheater, strategicCrossing:facts.strategicCrossing, fieldCommander:facts.fieldCommander,
      marshalAuthority:facts.marshalAuthority,courtScenes:facts.courtScenes,
      voices:duplicateDeath ? {court:{},witness:{}} : storyVoices(story,facts,subject), index:this.scenes.length,
      final:facts.final,transition:facts.transition,draft,battle:record,featured:war?.featured,oddsScene:facts.oddsScene,
      polity:facts.polity,shortPolity:this.rules.names.shortForms?.[this.polityLabel(snapshot.other)] ??
        this.shortLabels.get(snapshot.other),formal,origin:facts.details.originName,
      brief:record && !record.namedSeat && details.warId != null && !facts.transition && !record.unopposed && !facts.capitalFell &&
        !domesticParagraphs.length && !bridge && !household && draft.length === 1 && !facts.marshalAuthority,
      changesOffice:facts.marshalAuthority?.action === 'dismissed' || cast.chancellor !== this.cast.chancellor,
      spotlight,routine:authored || bridge ? null : routine,authored,epitaph:epitaph.length ? epitaph.map(storyTypography) : null,
      interlude:interlude && {heading:storyTypography(interlude.heading),text:storyTypography(interlude.text)}, season, truce:facts.truce,narrativeEntry:facts.narrativeEntry,
      expiryAlreadyTold:facts.expiryAlreadyTold,supplyCovered:facts.supplyCovered,supplyStart:facts.supplyStart,advance,
      pageIndex:this.pages.length - 1, searchText:[entry.text, facts.narrativeEntry, type, subject, details.warId && 'war', details.eventId?.replaceAll('-',' '), movement,
        snapshot.place, ruler, snapshot.otherRuler, facts.ruler, facts.otherRuler, this.displayRealm, facts.polity, facts.place, this.artisan, entry.year, page.title, ...domesticRoles.map(role => cast[role]),cast.foreignEnvoy,
        this.family, ...(snapshot.names ?? []), ...moves.map(move => move.name)].join(' ').toLowerCase()};
    page.scenes.push(scene);
    this.scenes.push(scene);
    if (details.eventId === 'realm-fallen' && details.countryId === this.archive.id) {
      for (const person of this.activePeople.values()) person.status = 'Court dissolved';
    }
  }
}
