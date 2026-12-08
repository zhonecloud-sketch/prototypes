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
    assert.match(exported,/descendant of the Karel household[\s\S]+\*\*End of chronicle\*\*\n$/);
    const audit = auditStory(exported);
    assert.deepEqual(audit.counts,{},`${style}: ${JSON.stringify(audit.examples)}`);
  }
  const truncated = text.slice(0,text.indexOf('230 attacking and 427') + '230 attacking and 4'.length);
  assert.ok(auditStory(truncated).counts['missing ending']);
  assert.ok(auditStory(truncated + '\n\n**End of chronicle**\n').counts['unbalanced parentheses']);
});

test('chapter titles remain thematic and in title case after the opening reign', () => {
  for (const {title} of chapters) {
    assert.doesNotMatch(title,/front opens|, (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+ (?:BCE|CE)/i,title);
    assert.doesNotMatch(title,/(?:\bupper\b|\blower\b|\bvalley\b)\s*(?:\p{Lu}|$)/u,title);
  }
  const laterTitles = chapters.filter(page => yearOf(page) >= 1030).map(page => page.title);
  assert.ok(laterTitles.length >= 30);
  assert.ok(laterTitles.filter(title => /\b(?:oath|debt|key|term|witness|levy|dispatch|gate|muster|pledge|banner|charge|seal|promise|petition|arrear|surety|toll|price|register|credit|claim|custody|warrant|frontier|march|watch|road|breach|heir|inheritance|order|paper|garrison|House|hearing)(?:es|s)?\b/i.test(title)).length >= laterTitles.length * .7);
});

test('dated epigraphs and diplomatic replies continue in each later part of the book', () => {
  const epigraphs = chapters.filter(page => page.epigraph && page.attribution && text.includes(page.epigraph));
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
  assert.match(text,/took Amman and Zarqa \([^)]*1024 CE\) from the Byzantine Empire/);
});

test('the loss of Constantinople and the replacement court at Konya receive separate dramatic scenes', () => {
  const fall = sceneAt(12890);
  const flight = sceneAt(12891);
  assert.equal(fall.entry.details.territoryChanges[0].name,'Istanbul');
  assert.match(prose(fall),/took Constantinople/);
  assert.ok(fall.paragraphs.length >= 3 && countWords(prose(fall)) >= 125);
  assert.match(prose(fall),/Sios of Constantinople/);
  assert.match(prose(fall),/\b(?:seal|regalia|crown|treasury)\b/i);
  assert.match(prose(flight),/Konya[\s\S]+Karel household lent its account book/);
  assert.ok(countWords(prose(flight)) >= 85);
  assert.match(text,/The Breach at Constantinople[\s\S]{0,3200}lifted the bar[\s\S]{0,2200}Karel household lent its account book/);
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
  const later = sceneAt(50791);
  assert.match(prose(later),/54,063/);
  assert.ok(later.paragraphs.length >= 3 && countWords(prose(later)) >= 90);
});

test('lopsided totals do not misrepresent who held the field, including the October 1028 capture', () => {
  const scene = sceneAt(7164);
  assert.equal(scene.entry.details.winner,archive.id);
  const report = prose(scene);
  assert.match(report,/took Damascus/);
  assert.match(report,/3,461 attacking and 33 defending casualties/);
  assert.match(report,/108,160/);
  assert.match(report,/\b330\b/);
  assert.match(report,/smaller share of losses came to many more/i);
  assert.match(text,/At Crimea, 5 attacks by the Byzantine Empire[\s\S]{0,1000}Kyivan Rus 10,321/);
  assert.match(text,/First Bulgarian Empire 40,707/);
  assert.match(text,/entered Hatay unopposed\. No garrison/);
  assert.match(text,/Fatimid Caliphate 0\. The Aug 1014 CE roll of captures/);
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
    assert.match(prose(scene),/\b(?:defeat|loss|setback|failed|lost|retreat|repulse)\b/i,marshal.name);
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
  assert.match(greek,/southern Italy[\s\S]+(?:western Greece|Greek waters)/i);
  assert.match(greek,/Ionian Islands[\s\S]+western Greece/i);
  const italian = prose(sceneAt(26530));
  assert.match(italian,/northern Aegean[\s\S]+southern Italy/i);
  assert.match(italian,/Brindisi[\s\S]+Bari/i);
  for (const scene of scenes.filter(({entry}) => entry.details.eventId === 'front-moved')) {
    assert.match(prose(scene),/\b(?:front|line)\b.*\bfrom\b.*\bto\b/i,scene.entry.text);
    assert.doesNotMatch(prose(scene),/→|New line:|\bCE: line from\b/);
  }
});

test('the early motifs and pay-warrant payoff survive the late-game rewrite', () => {
  assert.match(text,/Lian Kemir had carried Basil II away from an overturned riverboat/);
  assert.match(datedProse(1002,8),/moved the marshal's chair back/);
  assert.match(datedProse(1011,3),/Maret Rellan to countersign every payment/);
  assert.match(datedProse(1023,2),/Karel household[\s\S]+fresh holes in the binding/);
  assert.match(datedProse(1024,0),/The clerk went free[\s\S]+Maret Rellan lost the power to recommend an officer/);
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
