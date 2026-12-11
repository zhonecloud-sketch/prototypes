import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import yaml from '../assets/js-yaml.js';
import {exportStoryText, RealmNovel, validateStoryCatalog} from '../assets/story.mjs';
import {auditStory} from '../tools/check-story.mjs';

const read = path => readFileSync(new URL(path,import.meta.url));
const {seed,archive} = JSON.parse(gunzipSync(read('./fixtures/byzantine-review.json.gz')));
const catalog = validateStoryCatalog(yaml.load(read('../attributes/story.yaml').toString()).story);
const novel = new RealmNovel(archive,seed,catalog);
const {text} = exportStoryText(novel);
const scenes = novel.scenes;
const chapters = novel.pages.filter(page => page.part === 1);
const yearOf = page => Math.floor(page.opened / 12);
const prose = scene => [...scene.paragraphs,...(scene.epitaph ?? [])].join('\n');
const sceneAt = id => {
  const scene = scenes.find(scene => scene.entry.id === id);
  assert.ok(scene,`Missing archived event ${id}`);
  return scene;
};
const datedProse = (year,month) => scenes.filter(({entry}) => entry.year === year && entry.month === month).map(prose).join('\n');
const windows = [[1030,1149],[1150,1299],[1300,1449],[1450,1599],[1600,1729]];
const inWindow = (year,[start,end]) => year >= start && year <= end;
const countWords = value => (value.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) ?? []).length;
const firstName = name => name.split(' ')[0].normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const monthNames = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const monthLabel = ({year,month}) => `${monthNames[month]} ${year} CE`;
const labelTime = label => {
  const [month,year] = label.split(' ');
  return Number(year) * 12 + monthNames.indexOf(month);
};

function printedMonths(manuscript) {
  const months = new Map();
  let paragraphs;
  for (const block of manuscript.trimEnd().split('\n\n')) {
    const date = /^\*\*(\w{3} \d+ CE)\*\*$/.exec(block);
    if (date) {
      paragraphs = months.get(date[1]) ?? [];
      months.set(date[1],paragraphs);
    }
    else if (block.startsWith('**Chapter ') || block === '**End of chronicle**') paragraphs = undefined;
    else if (!block.startsWith('**')) paragraphs?.push(block);
  }
  return months;
}
function replay(events) {
  const campaign = {...archive,ended:false,events:[archive.events[0],...events]};
  const replayed = new RealmNovel(campaign,seed,catalog);
  replayed.update();
  return replayed;
}

function snapshot(source, id, year, month, details = {}, context = {}) {
  const base = archive.events.find(item => item.entry.id === source);
  return {...base,...context,entry:{...base.entry,id,year,month,details:{...base.entry.details,...details}}};
}

test('a shortage truce times the wait and distinguishes a clean sweep from a troop recall', () => {
  const allies = [
    {id:83,name:'Buyid dynasty',ruler:'Anona of Argthal',balance:-5,revolt:true,otherWars:2,released:0,losses:6500,territoryDelta:0},
    {id:10,name:'Byzantine Empire',ruler:'Basil II',balance:5,released:3100,losses:500,territoryDelta:0},
  ];
  const battles = Array.from({length:5},(_,index) => snapshot(6721,index + 2,1001,index,{
    winner:10,loser:83,territoryChanges:[],winnerCasualties:100,loserCasualties:1300,
  },{reign:1,ruler:'Basil II'}));
  const truce = snapshot(6436,7,1001,7,{
    warId:358,realmIds:[83,10],sides:allies,battles:5,territoryTaken:[],
  },{other:'Buyid dynasty',otherRuler:'Anona of Argthal',otherCapital:'Fars'});
  const report = replay([...battles,truce]).scenes.at(-1).truce;
  assert.match(report.decision,/^For three months/);
  assert.match(report.reasons,/lost every engagement/);
  assert.match(report.reasons,/turned back every assault/);
  assert.doesNotMatch(report.reasons,/needed soldiers back|wars elsewhere/);
  assert.match(report.aftermath,/6,500.+none from.+3,100 from/);
});

test('a same-month accession has an epitaph boundary and protects the new appointment', () => {
  const accession = snapshot(6580,2,1025,11);
  const defeat = snapshot(6721,3,1025,11);
  const laterDefeat = snapshot(6721,4,1026,0);
  const capitalLoss = snapshot(6721,5,1026,1,{
    territoryChanges:[{provinceId:100,name:'Istanbul',from:10,to:83}],
  },{place:'Istanbul'});
  const replayed = replay([accession,defeat,laterDefeat,capitalLoss]);
  const [, ,sameMonth,later,loss] = replayed.scenes;
  const {text:manuscript} = exportStoryText(replayed);
  assert.equal(sameMonth.marshalAuthority,undefined);
  assert.equal(later.marshalAuthority?.action,'suspended');
  assert.equal(loss.marshalAuthority?.action,'dismissed');
  assert.match(manuscript,/\*\*Reign epitaph\*\*[\s\S]+?\n\n---\n\n(?:\*\*Chapter [^\n]+\*\*[\s\S]+?\n\n)?\*\*Dec 1025 CE\*\*/);
  assert.equal(auditStory(manuscript,{allowOpen:true}).counts['repeated or out-of-order date'],undefined);
});

test('the scandal opens on the charm event and its hearing follows the same-month war and letter', () => {
  const charm = snapshot(5787,2,1001,0);
  const declaration = snapshot(350,3,1001,3);
  const battle = snapshot(6721,4,1001,3,{warId:24,realmIds:[37,10],attacker:37,winner:37,loser:10,
    territoryChanges:[{provinceId:4485,name:'Tunceli',from:10,to:37}]},
    {reign:1,ruler:'Basil II',other:'Fatimid Caliphate',otherRuler:'Al-Hakim',otherCapital:'Cairo'});
  const movement = snapshot(924,5,1001,3);
  const replayed = replay([charm,declaration,battle,movement]);
  const [, opening, war, capture, front] = replayed.scenes;
  assert.match(opening.eventParagraphs.join('\n'),/leaked letter/);
  assert.match(war.domesticParagraphs.join('\n'),/At the hearing/);
  assert.match(war.interlude.text,/Caliph Al-Hakim/);
  const {text:manuscript} = exportStoryText(replayed);
  const date = printedMonths(manuscript).get('Apr 1001 CE').join('\n');
  const positions = [war.interlude.text,capture.eventParagraphs.find(line => line.includes('took')),
    front.eventParagraphs[0],war.domesticParagraphs[0]].map(line => date.indexOf(line));
  assert.ok(positions.every((position,index) => position >= 0 && (index === 0 || position > positions[index - 1])),date);
});

test('a replacement marshal can be reviewed without bringing the removed chair back', () => {
  const context = {reign:1,ruler:'Basil II'};
  const events = [
    snapshot(6721,2,1001,0,{},context),
    snapshot(6721,3,1001,1,{territoryChanges:[]},context),
    snapshot(6721,4,1001,2,{},context),
    snapshot(6721,5,1003,0,{},context),
    snapshot(6721,6,1003,1,{winner:10,loser:83,attacker:10,territoryChanges:[]},context),
    snapshot(6721,7,1003,2,{winner:10,loser:83,attacker:10,territoryChanges:[]},context),
  ];
  const replayed = replay(events);
  const reviews = replayed.scenes.filter(item => item.marshalAuthority);
  assert.deepEqual(reviews.map(item => item.marshalAuthority.action),['suspended','dismissed','suspended','restored']);
  assert.notEqual(reviews[0].marshalAuthority.marshal,reviews[2].marshalAuthority.marshal);
  assert.match(prose(reviews[1]),/take away the better chair/);
  assert.doesNotMatch(prose(reviews[3]),/took the better chair|still stood/);
});

test('late political titles appear only when the chapter carries the outcome', () => {
  const byChapter = new Map();
  for (const page of novel.pages) {
    const chapter = byChapter.get(page.chapter) ?? [];
    chapter.push(...page.scenes);
    byChapter.set(page.chapter,chapter);
  }
  const labeled = chapters.filter(page => page.politicalArcId != null);
  const completed = page => byChapter.get(page.chapter).some(scene => scene.courtScenes?.some(beat =>
    beat.opened === page.politicalArcId && ['aftermath','closed'].includes(beat.stage)));
  assert.ok(labeled.some(completed));
  assert.ok(labeled.some(page => !completed(page)));
  for (const page of labeled) {
    const heading = completed(page) ? page.title : page.fallbackTitle;
    assert.ok(text.includes(` ${heading}**`),heading);
  }
});

const printed = printedMonths(text);
const printedAt = date => (printed.get(date) ?? []).join('\n');

test('a clipped YAML passage fails validation with its exact location', () => {
  const broken = structuredClone(catalog);
  broken.book.courtConflicts[0].decision = 'After the defeat at Crot';
  assert.throws(() => validateStoryCatalog(broken),/book\.courtConflicts\[1\]\.decision.*incomplete passage/i);
});

test('a narrated redeployment follows the capture it depends on', () => {
  for (const [date,place,destination] of [
    ['Jan 1007 CE','the hills above Tripoli','the Lebanon range'],
    ['Oct 1015 CE','Homs','Hamah'],
    ['Nov 1023 CE','Amman','Zarqa'],
    ['Nov 1023 CE','Matera','Potenza'],
  ]) {
    const move = new RegExp(`(?:line|front)[^.]+from ${place}[^.]+to ${destination}`,'i');
    assert.match(printedAt(date),move,date);
    const beforeMove = printedAt(date).split(move)[0];
    assert.match(beforeMove,new RegExp(`\\btook\\b[^.]+${place}`,'i'),date);
  }
});

test('August 1138 shows the repulse at Crotone without punishing the successful marshal', () => {
  const battle = sceneAt(36758);
  assert.match(printedAt('Aug 1138 CE'),/Crotone[^\n]+682 attacking/);
  assert.equal(battle.marshalAuthority,undefined);
  const boundary = text.indexOf('**Aug 1138 CE**');
  assert.ok(boundary > 0);
  const cut = text.slice(0,boundary) + '**Aug 1138 CE**\n\nAfter the defeat at Crot';
  assert.ok(auditStory(cut + '\n\n**End of chronicle**\n').counts['incomplete ending']);
});

test('court scenes observe calendar gaps and give orders to the officeholder of the day', () => {
  assert.equal(sceneAt(6587).marshalAuthority,undefined);
  assert.deepEqual(sceneAt(6721).marshalAuthority,{marshal:'Apollonios Bryennios',action:'suspended'});
  assert.deepEqual(sceneAt(7164).marshalAuthority,{marshal:'Apollonios Bryennios',action:'restored'});
  assert.match(printedAt('Mar 1028 CE'),/Apollonios Bryennios took responsibility for flour/);
  assert.doesNotMatch(printedAt('Mar 1028 CE'),/Valeria Rhalles|three days/);
  assert.match(printedAt('Oct 1028 CE'),/soldiers had grown used to paying/);
  assert.match(printedAt('Nov 1031 CE'),/punishment was still in dispute/);
  assert.doesNotMatch(printedAt('Jun 1034 CE'),/first cold morning/);
  assert.match(printedAt('Dec 1045 CE'),/Years later the driver came back with a fresh load/);
  assert.match(printedAt('Feb 1075 CE'),/At a later muster/);
  assert.match(printedAt('Feb 1076 CE'),/heard a fresh company swear/);
  assert.match(printedAt('Jun 1097 CE'),/Repairs had held since the wedge came out/);
  assert.match(printedAt('Jul 1100 CE'),/needed another repair/);
  const harness = sceneAt(29290);
  assert.ok(harness.courtScenes.some(beat => beat.title === 'Two Seals on One Harness' && beat.stage === 'handover'));
  assert.match(prose(harness),/ordered the suppliers to replace the weak straps/);
  assert.doesNotMatch(prose(harness),/papers on two seals on one harness/i);
  assert.match(printedAt('Apr 1004 CE'),/Sumayya of Cairo asked/);
  assert.match(printedAt('Aug 1005 CE'),/question Sumayya of Cairo had asked when the truce was signed/);
});

test('repeat routes stay attached to their own war and changes of polity have context', () => {
  const route = item => item.entry.details.eventId === 'front-moved' &&
    item.entry.details.originName?.startsWith('Homs') && item.place === 'Hamah';
  const aleppo = scenes.find(scene => route(scene) && scene.entry.year === 1015);
  const buyids = scenes.find(scene => route(scene) && scene.entry.year === 1040);
  assert.notEqual(aleppo.entry.details.warId,buyids.entry.details.warId);
  assert.match(prose(aleppo),/Lordship of Aleppo/);
  assert.match(prose(buyids),/Buyid dynasty/);
  assert.doesNotMatch(prose(buyids),/\bagain\b/);
  assert.match(printedAt('Nov 1036 CE'),/different seal[\s\S]+Crown of Ohrid[\s\S]+First Bulgarian Empire/);
  assert.match(printedAt('Feb 1078 CE'),/old Armenian agreements[\s\S]+March of Kars/);
  assert.match(printedAt('Jan 1103 CE'),/Salerno[\s\S]+Emirate of Sicily[\s\S]+northern Aegean was an overseas holding/);
});

test('treaty explanations separate losses, reserves, and the outcome on the field', () => {
  const border = printedAt('Sep 1064 CE');
  assert.match(border,/held central Greece through [45] attacks/);
  assert.match(printedAt('Jun 1063 CE'),/held central Greece|repelled the Crown of Ohrid at central Greece/);
  assert.match(border,/84,440 for the Crown of Ohrid, 15,165 for the Byzantine Empire/);
  assert.match(border,/167,467 from the Crown of Ohrid, 114,481 from the Byzantine Empire/);
  assert.doesNotMatch(border,/advantage in men|buy a new frontier/);
  assert.match(printedAt('Oct 1028 CE'),/Including reserves, 109,495 from the Byzantine Empire, none from the Fatimid Caliphate/);
  assert.match(printedAt('Nov 1083 CE'),/Including reserves, 50,060 from the Ghaznavid Empire, none from the Byzantine Empire/);
  assert.doesNotMatch(printedAt('Apr 1135 CE'),/won more engagements|lost more battles than won/);
  assert.doesNotMatch(text,/\b\d+(?:st|nd|rd|th) truce to expire|\b0 from\b/);
  const siege = printedAt('Aug 1013 CE');
  assert.match(siege,/5,507 attacking, 49 defending losses/);
  assert.match(siege,/55,070 men against a garrison of 1,538/);
  assert.match(siege,/garrison kept its position/);
});

test('the epitaph ends before the next report and the prose uses consistent spellings', () => {
  const dec = text.indexOf('**Dec 1025 CE**');
  const end = text.indexOf('**Jan 1026 CE**',dec);
  assert.match(text.slice(dec,end),/\*\*Reign epitaph\*\*[\s\S]+Emperor Basil II[\s\S]+\n\n---\n\n[\s\S]+Elazığ/);
  for (const spelling of ['Nikšić','Muş','Elazığ','Tekirdağ','Diyarbakır','Bingöl','As Suwaydā’','Dar’a']) assert.ok(text.includes(spelling),spelling);
  assert.doesNotMatch(text,/\b(?:Nikšic|Mus|Elazig|Tekirdag|Diyarbakir)\b|\p{L}'/u);
});

test('the reviewed campaign stays intact from founding to the fall, through the actual text exporter', () => {
  assert.equal(scenes.length,3096);
  assert.deepEqual(scenes.map(({entry}) => entry.id),archive.events.map(({entry}) => entry.id));
  assert.equal(scenes[0].entry.details.eventId,'campaign-start');
  assert.equal(scenes.at(-1).entry.details.eventId,'realm-fallen');
  assert.equal(scenes.at(-1).entry.id,232521);
  for (const style of ['novel','court','witness']) {
    const {filename,text:exported} = exportStoryText(novel,style);
    assert.equal(filename,'Byzantine_Empire_story.txt');
    assert.match(exported,/Nov 1149 CE[\s\S]+May 1729 CE[\s\S]+Galmor took the last of Selgard at Amman/);
    assert.ok(exported.includes(`descendant of the ${novel.family} household`));
    assert.match(exported,/\*\*End of chronicle\*\*\n$/);
    const audit = auditStory(exported);
    assert.deepEqual(audit.counts,{},`${style}: ${JSON.stringify(audit.examples)}`);
  }
  const section = text.indexOf('**Nov 1149 CE**');
  assert.ok(section > 0);
  const truncated = text.slice(0,section) + '**Nov 1149 CE**\n\nThe Byzantine Empire took the Zadar coast (230 attacking and 4';
  assert.ok(auditStory(truncated).counts['missing ending']);
  assert.ok(auditStory(truncated + '\n\n**End of chronicle**\n').counts['unbalanced parentheses']);
});

test('chapter titles follow their actual court, war, or truce scenes and use title case', () => {
  for (const page of chapters) {
    const {title,reason,topic,titleEvent,ruler} = page;
    const opening = page.scenes[0];
    assert.doesNotMatch(title,/front opens|, (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+ (?:BCE|CE)/i,title);
    assert.doesNotMatch(title,/(?:\bupper\b|\blower\b|\bvalley\b)\s*(?:\p{Lu}|$)/u,title);
    if (titleEvent) {
      assert.equal(opening.entry.id,titleEvent,title);
      const opener = opening.courtScenes.find(beat => beat.stage === 'opening');
      assert.equal(title.toLowerCase(),opener.title.replaceAll("'",'’').toLowerCase());
      assert.ok(printedAt(monthLabel(opening.entry)).includes(opening.paragraphs.at(-1)),title);
    } else if (reason === 'war' || reason === 'capital') {
      assert.equal(topic,opening.place,title);
      if (reason === 'war') assert.equal(opening.entry.details.eventId,'war-declared',title);
      else assert.ok(archive.events[opening.index].capitalFell,title);
      assert.ok(title.toLowerCase().includes(topic.toLowerCase()),title);
    } else if (reason === 'reign') {
      assert.ok(title.includes(ruler),title);
    } else if (reason === 'decade') {
      assert.match(title,/^Dispatches from /i,title);
      assert.ok(title.toLowerCase().includes(topic.toLowerCase()),title);
    }
    if (page.attribution && reason === 'war') assert.ok(page.attribution.includes(opening.place),title);
  }
  assert.ok(chapters.filter(page => page.titleEvent && yearOf(page) >= 1025).length >= 12);
});

test('dated epigraphs and diplomatic replies continue in each later part of the book', () => {
  const epigraphs = chapters.filter(page => page.epigraph && page.attribution && text.includes(page.epigraph));
  const printedOpeners = [...text.matchAll(/^\*\*Chapter \d+ .+\*\*\n\n([^\n]+)\n\n([^\n]+)/gm)];
  assert.ok(printedOpeners.length >= 60);
  for (const [,quote,source] of printedOpeners) {
    assert.doesNotMatch(quote,/^\*\*/);
    assert.doesNotMatch(source,/^\*\*/);
  }
  const letters = scenes.filter(scene => scene.interlude && text.includes(scene.interlude.text));
  for (const window of windows) {
    const dated = epigraphs.filter(page => inWindow(yearOf(page),window));
    const correspondence = letters.filter(({entry}) => inWindow(entry.year,window));
    assert.ok(dated.length >= 3,`Epigraphs in ${window.join('–')}: ${dated.length}`);
    assert.ok(correspondence.length >= 3,`Letters in ${window.join('–')}: ${correspondence.length}`);
    assert.ok(correspondence.every(scene => countWords(scene.interlude.text) >= 32),`Undeveloped letter in ${window.join('–')}`);
  }
  assert.ok(yearOf(epigraphs.at(-1)) >= 1695);
  assert.ok(letters.at(-1).entry.year >= 1695);
  assert.match(letters.find(scene => scene.entry.year === 1005).interlude.text,/room for a child/);
});

test('research milestones keep an in-world action beside the underlying game level', () => {
  const developments = scenes.filter(({entry}) => entry.type === 'research');
  assert.ok(developments.length >= 100);
  for (const scene of developments) {
    assert.ok(Number.isInteger(scene.entry.details.level),scene.entry.text);
    assert.doesNotMatch(prose(scene),/\b(?:reached|reaches) (?:\w+ )?level \d+/i,scene.entry.text);
  }
  for (const window of windows) {
    assert.ok(developments.filter(scene => inWindow(scene.entry.year,window) && countWords(prose(scene)) >= 42).length >= 2,
      `No developed research scenes in ${window.join('–')}`);
  }
  assert.ok(countWords(datedProse(1016,3)) >= 42,'The 1016 military milestone needs an in-world scene');
});

test('each succession has people making choices, an epitaph, and a disclosed transfer of authority', () => {
  const accessions = scenes.filter(({entry}) => entry.details.eventId === 'succession');
  assert.equal(accessions.length,21);
  for (const scene of accessions) {
    const label = `${scene.entry.year} ${scene.ruler}`;
    assert.ok(scene.paragraphs.length >= 3 && countWords(prose(scene)) >= 85,label);
    assert.ok(scene.epitaph?.length,label);
    assert.ok(prose(scene).includes(scene.ruler),label);
    assert.match(prose(scene),/\b(?:oath|swore|sworn|swear|pledge|acclaimed|authority|appointed|appointment)\b/i,label);
    assert.match(prose(scene),/\bmarshal\b/i,label);
  }
  assert.match(datedProse(1025,11),/the one who listened at the door/);
});

test('later battles include full scenes with varied human and material stakes', () => {
  for (const window of windows) {
    const extended = scenes.filter(scene => scene.entry.type === 'battle' && inWindow(scene.entry.year,window) &&
      scene.paragraphs.length >= 3 && countWords(prose(scene)) >= 70 && text.includes(scene.paragraphs[0]));
    assert.ok(extended.length >= 4,`Developed battles in ${window.join('–')}: ${extended.length}`);
    const passages = extended.map(prose).join(' ');
    assert.match(passages,/“[^”]+”/,`Direct speech in ${window.join('–')}`);
    assert.match(passages,/\b(?:smell|smoke|dust|rain|mud|stone|water|cold|heat|ash|blood|horse|hammer)\b/i,
      `Physical details in ${window.join('–')}`);
  }
  assert.match(text,/“[^”]+(?:until|refuse|unless|hostages|answer|open the gate)[^”]*”/i);
  assert.doesNotMatch(text,/When the shouting stopped|New line:|\bCE: line from\b/);
  assert.match(printedAt('Nov 1023 CE'),/took Amman/);
  assert.match(printedAt('Apr 1024 CE'),/took Zarqa/);
});

test('the loss of Constantinople and the replacement court at Konya receive separate dramatic scenes', () => {
  const fall = sceneAt(12890);
  const flight = sceneAt(12891);
  assert.equal(fall.entry.details.territoryChanges[0].name,'Istanbul');
  assert.match(prose(fall),/took Constantinople/);
  assert.ok(fall.paragraphs.length >= 3 && countWords(prose(fall)) >= 125);
  assert.ok(prose(fall).includes(fall.ruler));
  assert.match(fall.ruler,/^Emperor \p{L}+ [IVX]+$/u);
  assert.match(prose(fall),/\b(?:seal|regalia|crown|treasury)\b/i);
  assert.match(prose(flight),new RegExp(`Konya[\\s\\S]+${novel.family} household lent its account book`));
  assert.ok(countWords(prose(flight)) >= 85);
  assert.match(text,new RegExp(`The Breach at Constantinople[\\s\\S]{0,3200}lifted the bar[\\s\\S]{0,2200}${novel.family} household lent its account book`));
  assert.match(printedAt('Aug 1053 CE'),/debt certificate carried out of Constantinople/);
  const later = scenes.filter(scene => scene.entry.type === 'battle' && scene.entry.details.eliminated == null &&
    archive.events[scene.index].capitalFell && scene.entry.details.loser === archive.id);
  assert.ok(later.length >= 10);
  for (const scene of later) assert.ok(scene.paragraphs.length >= 3 && countWords(prose(scene)) >= 65,scene.entry.text);
});

test('the Damascus hinterland supply disaster accounts for all three months and the human cost', () => {
  const losses = [25799,25837,25865].map(sceneAt);
  const total = losses.reduce((sum,scene) => sum + scene.entry.details.lost,0);
  assert.equal(total,56911);
  const report = prose(losses.at(-1));
  assert.match(report,/56,911/);
  assert.match(report,/27,744/);
  assert.match(report,/Damascus hinterland/);
  assert.match(report,/\b(?:stores|rations|provisions)\b/i);
  assert.match(report,/\b(?:kin|households|children|families|wives)\b/i);
  assert.ok(losses.at(-1).paragraphs.length >= 3 && countWords(report) >= 110);
  assert.equal(text.split('56,911').length,2);
  assert.match(printedAt('Dec 1100 CE'),/18,971 in Oct, 12,647 in Nov, and 25,293 in Dec/);
  assert.doesNotMatch(printedAt('Dec 1100 CE'),/lost 25,293 troops/);
  assert.match(printedAt('Nov 1080 CE'),/10,420 troops[\s\S]+council|10,420 troops[\s\S]+hearing/);
  const later = sceneAt(50791);
  assert.match(prose(later),/54,063/);
  assert.ok(later.paragraphs.length >= 2 && countWords(prose(later)) >= 90);
});

test('lopsided totals do not misrepresent who held the field, including the October 1028 capture', () => {
  const scene = sceneAt(7164);
  assert.equal(scene.entry.details.winner,archive.id);
  const report = prose(scene);
  assert.match(report,/took Damascus/);
  assert.match(report,/3,461 attacking, 33 defending losses/);
  assert.match(report,/108,160/);
  assert.match(report,/\b330\b/);
  assert.match(report,/men enough to hold the city/);
  assert.match(text,/At Crimea, 5 attacks by the Byzantine Empire[\s\S]{0,1000}10,321 for Kyivan Rus/);
  assert.match(printedAt('Apr 1022 CE'),/defenders kept the field/i);
  assert.match(printedAt('Oct 1005 CE'),/40,707 for the First Bulgarian Empire/);
  assert.match(text,/entered the Antioch district unopposed\. No garrison/);
  assert.match(printedAt('Aug 1014 CE'),/54,828 from the Byzantine Empire, none from the Fatimid Caliphate/);
});

test('court identities stay distinct across reigns and every marshal replacement identifies the office and cause', () => {
  const people = novel.people.filter(person => person.role !== 'family');
  const names = people.map(person => person.name.normalize('NFC').toLowerCase());
  assert.equal(new Set(names).size,names.length,'Full cast names were reassigned to different people');
  const envoys = people.filter(person => person.role === 'foreignEnvoy');
  assert.equal(new Set(envoys.map(person => firstName(person.name))).size,envoys.length);
  const vearas = ['Veara of Iriion','Veara of Selmere'].map(name => novel.leaderNames.get(name));
  assert.ok(vearas.every(Boolean));
  assert.notEqual(firstName(vearas[0]),firstName(vearas[1]));
  assert.doesNotMatch(datedProse(1057,11),/\bYara\b[^.]+\bYara\b/);
  const appointments = people.filter(person => person.role === 'marshal' && person.first.details.eventId !== 'campaign-start');
  for (const marshal of appointments) {
    const scene = sceneAt(marshal.first.id);
    assert.ok(prose(scene).includes(marshal.name),marshal.name);
    assert.match(prose(scene),/\bmarshal\b/i,marshal.name);
    if (scene.entry.type !== 'battle') continue;
    const outgoing = people.find(person => person.role === 'marshal' && person.status === 'Dismissed' && person.last.id === scene.entry.id);
    assert.ok(outgoing && prose(scene).includes(outgoing.name),marshal.name);
    assert.match(prose(scene),/\b(?:defeat|loss|setback|failed|lost|losing|retreat|repulse)\b/i,marshal.name);
  }
});

test('all reviewed modern spellings and procedural faction labels stay in the source ledger', () => {
  const labels = /(?<![\p{L}\p{N}])(?:Istanbul|K\. Maras|Batman|West Bank|HaZafon|Splitsko-Dalmatinska|Dubrovacko-Neretvanska|Šibensko-Kninska|Zadarska|Ionioi Nisoi|Dytiki Ellada|Stereá Elláda|Voreio Aigaio|Crotene|Avendem|Avenessa|Irivale|Selora|Yaressa|Saravia|Belhaven|Marisar|Morion 2)(?![\p{L}\p{N}])/u;
  assert.match(archive.events.map(({entry}) => entry.text).join(' '),labels);
  assert.doesNotMatch(text,labels);
  assert.doesNotMatch(text,/\b(?:Eldovia|Morion) [2-9]\b/u);
  assert.match(text,/\bCrotone\b/);
  assert.doesNotMatch(datedProse(1028,9),/[.!?]\s+the Byzantine Empire\b/);
  assert.match(datedProse(1028,9),/The Byzantine Empire and the Fatimid Caliphate withdrew/);
});

test('campaigns crossing into another theater say where the old and new fronts are', () => {
  const greek = prose(sceneAt(9901));
  assert.match(greek,/moved to western Greece from southern Italy/i);
  assert.match(greek,/from the Ionian Islands to western Greece/i);
  const italian = prose(sceneAt(26530));
  assert.match(italian,/moved to southern Italy from the northern Aegean/i);
  assert.match(italian,/from Brindisi to Bari/i);
  for (const scene of scenes.filter(({entry}) => entry.details.eventId === 'front-moved')) {
    assert.match(prose(scene),/\b(?:front|line)\b.*\bfrom\b.*\b(?:to|into)\b|\bfrom\b.*\bline\b.*\breached\b/i,scene.entry.text);
    assert.doesNotMatch(prose(scene),/→|New line:|\bCE: line from\b/);
  }
});

test('the early motifs and pay-warrant payoff survive the late-game rewrite', () => {
  const {marshal,rival} = scenes[0];
  assert.ok(text.includes(`${marshal} had carried Emperor Basil II away from an overturned riverboat`));
  assert.match(datedProse(1002,8),/moved the marshal’s chair back/);
  assert.ok(datedProse(1011,3).includes(`${rival} to countersign every payment`));
  assert.match(datedProse(1023,2),new RegExp(`${novel.family} household[\\s\\S]+fresh holes in the binding`));
  assert.match(datedProse(1024,0),new RegExp(`The clerk went free[\\s\\S]+${rival} lost the power to recommend an officer`));
  assert.match(datedProse(1023,7) + datedProse(1023,8) + datedProse(1023,9),/near Cosenza[\s\S]+storekeepers/);
  assert.match(datedProse(1001,6),/lime out of the wall[\s\S]+“Come down here/);
});

test('the retained repetition checker catches cosmetic rewrites and reports their chapter locations', () => {
  const first = 'At Port Salma, Eleni carried 12 orders to the gate after the council had sent the first messenger home.';
  const second = 'At Fort Arun, Gregorios carried 24 orders to the gate after the council had sent the first messenger home.';
  const check = ending => auditStory(`**TEST REALM**\n\n**Chapter 1 The Gate**\n\n**Jan 1000 CE**\n\n${first}\n\n**Chapter 2 The Order**\n\n**Feb 1000 CE**\n\n${ending}\n\n**End of chronicle**\n`);
  assert.equal(check(first).counts['verbatim paragraph'],1);
  const finding = check(second).examples.find(result => result.kind === 'names or numbers swapped');
  assert.equal(finding.first.chapter,1);
  assert.equal(finding.site.chapter,2);
  assert.equal(check(second.replace('after','before')).counts['near-duplicate sentence'],1);
  for (const beat of ['giving the granaries on that road','districts that had been excused','moving the family’s cart','a grain shed']) {
    assert.equal(text.split(beat).length,2,beat);
  }
});

test('a cutoff in the October 1137 campaign fails even if an end marker was appended', () => {
  const cut = text.slice(0,text.indexOf('**Oct 1137 CE**')) +
    '**Oct 1137 CE**\n\nCasualties — 3';
  assert.ok(auditStory(cut).counts['missing ending']);
  assert.ok(auditStory(cut + '\n\n**End of chronicle**\n').counts['incomplete ending']);
});

test('late chapter headings and epigraphs promise only what the chapter delivers', () => {
  assert.doesNotMatch(text,/The Houses Behind the March to Beirut|Who Signed the Orders for the Upper Terek Valley|Who Would Guarantee the Peace at Mingrelia|The Witnesses Summoned from South Lebanon|The Witnesses Who Stayed in Konya|The Warrant for the Road to Kalmyk/);
  const printedChapters = text.split(/\n\n\*\*Chapter \d+ /).slice(1);
  let without = 0;
  for (const chapter of printedChapters) {
    const epigraph = chapter.split('\n\n')[1];
    without = epigraph.startsWith('**') ? without + 1 : 0;
    assert.ok(without <= 3,chapter.split('\n')[0]);
  }
});

test('concurrent fronts name their opponent and the Dardanelles move stays in Anatolia', () => {
  assert.match(printedAt('Jul 1079 CE'),/March of Kars.*Ardahan.*Artvin/);
  assert.match(printedAt('Jul 1079 CE'),/Ajaria.*Artvin.*Shirvan/);
  assert.match(printedAt('Jan 1129 CE'),/line .*Dardanelles to the Mysian uplands.*Crown of Ohrid/);
  assert.doesNotMatch(printedAt('Jan 1129 CE'),/Balkan/);
});

test('the manuscript omits reviewed map labels, formulae, and engine vocabulary', () => {
  assert.doesNotMatch(text,/(?<!\p{L})(?:Tel Aviv|Hatay|Tunceli|Danilovgrad|Stavropol|Kalmyk|Çanakkale|Izmir|Gaziantep)(?!\p{L})/u);
  assert.doesNotMatch(text,/\d+(?:\.\d+)?% lost|\(revision \d+\)|The ban expired|Troops released —|losing contact|Casualties —/i);
  const span = /\b\w{3} \d+ CE–\w{3} \d+ CE\b/g;
  for (const [date,paragraphs] of printed) {
    for (const paragraph of paragraphs) {
      assert.ok(!paragraph.replace(span,'').includes(date),paragraph);
    }
  }
});

test('a later marshal can only regain powers previously withheld from that marshal', () => {
  assert.deepEqual(sceneAt(14718).marshalAuthority,{marshal:'Sabina Polites',action:'suspended'});
  assert.deepEqual(sceneAt(14853).marshalAuthority,{marshal:'Sabina Polites',action:'restored'});
  assert.match(printedAt('May 1059 CE'),/Sabina Polites.+(?:naming of its officers under review|power to appoint officers was suspended)/);
  assert.match(printedAt('Dec 1059 CE'),/Sabina Polites[\s\S]+(?:back the right to appoint officers|regained appointment powers)/);
  const suspended = new Set();
  let reign;
  for (const scene of scenes) {
    if (scene.reign !== reign) {
      suspended.clear();
      reign = scene.reign;
    }
    if (!scene.marshalAuthority) continue;
    const {marshal,action} = scene.marshalAuthority;
    if (action === 'suspended') suspended.add(marshal);
    else assert.ok(suspended.delete(marshal),`${marshal} was ${action} without a prior suspension in reign ${reign}`);
  }
});

test('intervals start at the last heading and end at the first action described in each style', () => {
  const reviewed = [
    ['Nov 1031 CE','2 years and 11 months','Dec 1028 CE'],
    ['Dec 1045 CE','3 years and 6 months','Jun 1042 CE'],
    ['Feb 1057 CE','3 years and 1 month','Jan 1054 CE'],
    ['Mar 1073 CE','6 years and 4 months','Nov 1066 CE'],
    ['Jun 1097 CE','6 years and 3 months','Mar 1091 CE'],
  ];
  for (const [date,gap,previous] of reviewed) {
    assert.match(printedAt(date),new RegExp(`${gap} after ${previous}`));
  }
  assert.match(printedAt('Aug 1105 CE'),/Matera, 7 attacks.+Nov 1103 CE–Aug 1105 CE/);
  assert.doesNotMatch(printedAt('Aug 1105 CE'),/The account resumes/);
  for (const style of ['novel','court','witness']) {
    let previous;
    for (const [date,paragraphs] of printedMonths(exportStoryText(novel,style).text)) {
      const starts = paragraphs.flatMap(block => [...block.matchAll(/(\w{3} \d+ CE)–\w{3} \d+ CE/g)].map(match => labelTime(match[1])));
      const months = Math.min(labelTime(date),...starts) - labelTime(previous ?? date);
      const bridge = paragraphs.find(paragraph => paragraph.startsWith('The account resumes'));
      if (months < 24) assert.equal(bridge,undefined,`${style} ${date}`);
      else {
        const match = /^The account resumes ([\d,]+) years(?: and (\d+) months?)? after (.+)\.$/.exec(bridge ?? '');
        assert.ok(match,`${style} has no bridge from ${previous} to ${date}`);
        assert.equal(Number(match[1].replaceAll(',','')) * 12 + Number(match[2] ?? 0),months,date);
        assert.equal(match[3],previous,date);
      }
      previous = date;
    }
  }
});

test('a separately reported action divides the surrounding rollup in the same theater', () => {
  const reports = [
    ['Mafraq',3834,3905],
    ['Foggia',4831],
    ['Cosenza',6102],
  ];
  const distinctSpan = /(\w{3} \d+ CE)–(\w{3} \d+ CE)/;
  for (const [place,...ids] of reports) {
    for (const id of ids) {
      const scene = sceneAt(id);
      const date = monthLabel(scene.entry);
      const details = scene.entry.details;
      assert.ok(printedAt(date).includes(scene.paragraphs[0]),date);
      assert.ok(printedAt(date).includes(String(details.lost ?? details.winnerCasualties)),date);
      for (const paragraphs of printed.values()) {
        for (const paragraph of paragraphs.filter(block => block.includes(place))) {
          const span = distinctSpan.exec(paragraph);
          if (span) {
            assert.ok(labelTime(date) < labelTime(span[1]) || labelTime(date) > labelTime(span[2]),paragraph);
          }
        }
      }
    }
  }
  assert.match(text,/At Mafraq, 2 attacks[^\n]+Jun 1013 CE–Sep 1013 CE[^\n]+1,510 attackers and 666 defenders/);
  assert.match(text,/At Cosenza \(Feb 1024 CE–May 1024 CE\), supply limits cost 514 troops/);
});

test('later rivalries have opponents who return, force a decision, and face the consequences', () => {
  for (const opening of scenes.filter(scene => scene.entry.details.eventId === 'succession')) {
    const beats = scenes.flatMap(scene => (scene.courtScenes ?? [])
      .filter(beat => beat.opened === opening.entry.id).map(beat => ({beat,scene})));
    assert.deepEqual(beats.map(({beat}) => beat.stage),['opening','pressure','decision','aftermath'],opening.ruler);
    assert.equal(new Set(beats.map(({scene}) => monthLabel(scene.entry))).size,4,opening.ruler);
    assert.equal(beats[0].scene,opening);
    const sceneProse = opening.paragraphs.at(-1);
    assert.ok(sceneProse.includes(opening.chancellor) && sceneProse.includes(opening.marshal),opening.ruler);
    for (const {scene} of beats) {
      assert.equal(scene.reign,opening.reign);
      assert.ok(printedAt(monthLabel(scene.entry)).includes(scene.paragraphs.at(-1)),opening.ruler);
    }
  }
  const laterWindows = [[1026,1056],[1057,1089],[1090,1137],...windows.slice(1)];
  const report = /^(?:Truce |The line |The account resumes |Dead and wounded )|\b(?:war at|defending losses|losses amounted to|fell or were wounded|supply limits cost|attacks by)\b/i;
  for (const window of laterWindows) {
    const prose = [...printed].filter(([date]) => inWindow(Number(date.split(' ')[1]),window)).flatMap(([,blocks]) => blocks);
    const words = countWords(prose.join(' '));
    const reportWords = countWords(prose.filter(paragraph => report.test(paragraph)).join(' '));
    assert.ok(words >= 2000 && reportWords < words / 2,`${window.join('–')} had ${reportWords} report words in ${words} total`);
  }
});

test('frontier commands turn over across reigns and during a long reign', () => {
  const early = sceneAt(1117), late = sceneAt(32568);
  assert.ok(prose(early).includes(early.fieldCommander));
  assert.ok(prose(late).includes(late.fieldCommander));
  assert.notEqual(early.fieldCommander,late.fieldCommander);
  const first = new Map();
  for (const scene of scenes.filter(scene => scene.fieldCommander)) {
    const date = labelTime(monthLabel(scene.entry));
    if (!first.has(scene.fieldCommander)) first.set(scene.fieldCommander,date);
    assert.ok(date - first.get(scene.fieldCommander) < 25 * 12,scene.fieldCommander);
  }
  const laterPosting = structuredClone(archive.events[early.index]);
  laterPosting.entry.year += 26;
  laterPosting.entry.id += 10000;
  const draft = {...archive,events:[archive.events[0],archive.events[early.index],laterPosting]};
  const sameReign = new RealmNovel(draft,seed,catalog);
  sameReign.update();
  assert.equal(sameReign.scenes[1].reign,sameReign.scenes[2].reign);
  assert.notEqual(sameReign.scenes[1].fieldCommander,sameReign.scenes[2].fieldCommander);
});

test('generated imperial rulers and diplomatic envoys use their own cultural names', () => {
  const opening = catalog.cast.cultures.byzantine.openingCourt;
  for (const role of ['marshal','keeper','envoy','chancellor','rival']) {
    const [given,house] = scenes[0][role].split(' ');
    assert.ok(opening.firstNames.includes(given) && opening.familyNames.includes(house),role);
  }
  assert.ok(opening.familyNames.includes(novel.family));
  assert.equal(scenes[0].ruler,'Emperor Basil II');
  assert.equal(sceneAt(6580).ruler,'Emperor Constantine VIII');
  assert.match(printedAt('Dec 1025 CE'),/as Constantine VIII came to inherit/);
  assert.doesNotMatch(printedAt('Dec 1025 CE'),/went after them/);
  const rulers = novel.people.filter(person => person.role === 'ruler' && person.first.year >= 1028);
  assert.ok(rulers.length >= 20);
  for (const {name} of rulers) {
    const match = /^Emperor (\p{L}+) [IVX]+$/u.exec(name);
    assert.ok(match && catalog.cast.cultures.byzantine.rulers.includes(match[1]),name);
  }
  for (const name of ['Fatimid Caliphate','Buyid dynasty','Avenessa','Avendem','Ghaznavid Empire']) {
    const {culture,rulerTitle} = catalog.factions[name];
    const pool = catalog.cast.cultures[culture];
    const envoys = scenes.filter(scene => archive.events[scene.index].other === name && scene.foreignEnvoy);
    assert.ok(envoys.length > 0,name);
    assert.ok(envoys.every(scene => scene.foreignEnvoy.split(' of ')[0].split('-').every(given => pool.envoys.includes(given))),name);
    const generated = archive.events.find(snapshot => snapshot.other === name && snapshot.otherRulerPlace);
    const label = novel.leaderNames.get(generated.otherRuler);
    assert.ok(pool.rulers.some(ruler => label === `${rulerTitle} ${ruler}` || label.startsWith(`${rulerTitle} ${ruler} `)),label);
    assert.ok(!label.includes(`of ${generated.otherCapital}`),label);
  }
});
