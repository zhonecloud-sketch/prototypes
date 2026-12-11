import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const words = /[\p{L}\p{N}]+(?:[’'`-][\p{L}\p{N}]+)*/gu;
const digitGroups = /(?<=\d)[,.](?=\d)/g;
const sentences = new Intl.Segmenter('en', {granularity:'sentence'});
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dateHeading = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([1-9]\d*) (BCE|CE)$/;
const sentenceOpener = /^(?:A|An|The|At|In|On|By|For|From|Before|After|During|Between|When|As|If|With|To|I|He|She|It|They|We|You)$/;
const recurringTags = [
  'horse sweat and hearth smoke',
  'damp leaves clung to hems and wheels',
  'a spring shower left the churned earth slick',
  'when the shouting stopped',
];

function storyBlocks(text, allowOpen, report) {
  const blocks = [];
  const seenTitles = new Map();
  let chapter = 0, date = '', block = null, ended = false, letter = false, chapterHasDate = false, lastDate, epitaph = false, afterEpitaph = false;
  const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) { block = null; continue; }
    const site = {line:index + 1, chapter, date};
    if (ended) {
      report('after ending',line,site);
      break;
    }
    if (line === '---') {
      afterEpitaph = epitaph;
      epitaph = letter = false;
      block = null;
      continue;
    }
    if (line.startsWith('**')) {
      block = null;
      const heading = /^\*\*([^*]+)\*\*$/.exec(line)?.[1];
      if (!heading) { report('incomplete heading',line,site); continue; }
      if (heading === 'End of chronicle') {
        const last = blocks.at(-1);
        if (!last || last.date !== date || !/[.!?][”’"'\])]*$/u.test(last.text)) {
          report('incomplete ending',last?.text ?? 'Expected final prose.',last ?? site);
        }
        ended = true;
        continue;
      }
      const month = dateHeading.exec(heading);
      if (month) {
        const time = (month[3] === 'CE' ? Number(month[2]) : 1 - Number(month[2])) * 12 + months.indexOf(month[1]);
        site.date = heading;
        if (lastDate && (time < lastDate.time || time === lastDate.time && !afterEpitaph)) {
          report('repeated or out-of-order date',heading,site,lastDate.site);
        }
        epitaph = afterEpitaph = false;
        lastDate = {time,site};
        date = heading;
        chapterHasDate = true;
        letter = false;
        continue;
      }
      epitaph = heading === 'Reign epitaph';
      letter = heading.startsWith('A private letter from ');
      if (!heading.startsWith('Chapter ')) continue;
      const match = /^Chapter (\d+) (\S.*)$/.exec(heading);
      if (!match) { report('incomplete chapter heading',heading,site); continue; }
      const [,number,title] = match;
      if (chapter && !chapterHasDate) report('chapter has no dated text',heading,site);
      if (+number !== chapter + 1) report('chapter sequence',heading,site);
      chapter = +number;
      date = '';
      chapterHasDate = false;
      site.chapter = chapter;
      const key = tokenize(title).join(' ');
      if (seenTitles.has(key)) report('repeated chapter title',title,site,seenTitles.get(key));
      else seenTitles.set(key,site);
      continue;
    }
    if (!block) {
      block = {...site,letter,text:line};
      blocks.push(block);
    } else block.text += '\n' + line;
  }
  if (!chapter || !blocks.length) report('empty story','Expected chapters and prose.',{line:1,chapter,date});
  if (chapter && !chapterHasDate) report('chapter has no dated text','Expected dated text.',{line:lines.length,chapter,date});
  if (!ended && !allowOpen) report('missing ending','Expected End of chronicle.',{line:lines.length,chapter,date});
  return {blocks,chapters:chapter,ended};
}

function originalTokens(text) {
  const normalized = text.normalize('NFKC').replace(digitGroups,'').replace(/[’`]/g,"'");
  return normalized.match(words) ?? [];
}

const proper = token => /^\p{Lu}[\p{L}'-]+$/u.test(token ?? '');
const connector = token => /^(?:of|the|de|al|bin|van|von)$/i.test(token ?? '');
const tokenize = text => originalTokens(text).map(token => token.toLowerCase());

function maskTokens(tokens, names) {
  const result = [];
  for (const [index, token] of tokens.entries()) {
    if (/^\d/.test(token)) {
      result.push('#');
      continue;
    }
    const following = tokens[index + 1], next = tokens[index + 2];
    const name = proper(token) && (index > 0 || !sentenceOpener.test(token) &&
      (names.has(token) || proper(following) || connector(following) && proper(next)));
    if (name || connector(token) && result.at(-1) === '@' && proper(following)) {
      if (result.at(-1) !== '@') result.push('@');
    } else result.push(token.toLowerCase());
  }
  return result;
}

function distinctShingles(tokens, width) {
  return new Set(tokens.slice(width - 1).map((_,index) => tokens.slice(index,index + width).join(' ')));
}

function nearSentence(left, right) {
  const limit = Math.floor(Math.max(left.length,right.length) * .14);
  if (Math.abs(left.length - right.length) > limit) return false;
  let previous = Array.from({length:right.length + 1},(_,index) => index);
  for (const [index,token] of left.entries()) {
    const row = [index + 1];
    for (const [other,current] of right.entries()) {
      row.push(Math.min(row[other] + 1,previous[other + 1] + 1,previous[other] + Number(token !== current)));
    }
    if (Math.min(...row) > limit) return false;
    previous = row;
  }
  return previous.at(-1) <= limit;
}

export function auditStory(text, {allowOpen = false, limit = 12} = {}) {
  const counts = {}, examples = [], reported = new Set();
  const report = (kind, sample, site, first) => {
    const key = `${kind}:${first?.line}:${site.line}:${site.offset ?? 0}`;
    if (reported.has(key)) return;
    reported.add(key);
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (examples.length < limit) examples.push({kind, sample:sample.replace(/\s+/g,' ').slice(0,180),site,first});
  };
  const {blocks,chapters,ended} = storyBlocks(text,allowOpen,report);
  const paragraphs = new Map(), exact = new Map(), masked = new Map(), excerpts = new Map(), maskedExcerpts = new Map();
  const tags = new Map();
  const similar = new Map();
  const names = new Set();
  const passages = blocks.map(({text,letter,...location}) => {
    const prose = letter ? text.replace(/^To [^.!?]+\.\s*/u,'') : text;
    const segments = [...sentences.segment(prose)].map(({segment,index}) => {
      const raw = originalTokens(segment);
      for (const token of raw.slice(1)) if (proper(token)) names.add(token);
      return {segment,index,raw};
    });
    return {...location,prose,segments};
  });
  let sentenceCount = 0, wordCount = 0;
  function remember(index, key, kind, sample, site) {
    const first = index.get(key);
    if (first) report(kind,sample,site,first);
    else index.set(key,site);
    return first;
  }
  for (const {prose,segments,...location} of passages) {
    if (/\{\{|\b(?:undefined|NaN)\b/.test(prose)) report('unrendered text',prose,location);
    let parentheses = 0;
    for (const mark of prose.match(/[()]/g) ?? []) {
      parentheses += mark === '(' ? 1 : -1;
      if (parentheses < 0) break;
    }
    if (parentheses !== 0) report('unbalanced parentheses',prose,location);
    const tokens = tokenize(prose);
    const joined = tokens.join(' ');
    wordCount += tokens.length;
    if (tokens.length) remember(paragraphs,joined,'verbatim paragraph',prose,location);
    for (const tag of recurringTags) {
      let offset = joined.indexOf(tag);
      while (offset >= 0) {
        remember(tags,tag,'repeated seasonal or battle tag',tag,{...location,offset});
        offset = joined.indexOf(tag,offset + tag.length);
      }
    }
    const paragraphPattern = [];
    for (const {segment,index,raw} of segments) {
      const site = {...location,line:location.line + prose.slice(0,index).split('\n').length - 1,offset:index};
      const original = raw.map(token => token.toLowerCase());
      if (!original.length) continue;
      sentenceCount++;
      const pattern = maskTokens(raw,names);
      paragraphPattern.push(...pattern);
      if (original.length < 5) continue;
      const repeated = remember(exact,original.join(' '),'verbatim sentence',segment,site);
      if (pattern.filter(word => word !== '@' && word !== '#').length >= 11) {
        const key = pattern.join(' ');
        if (!repeated) remember(masked,key,'names or numbers swapped',segment,site);
        if (pattern.length >= 15 && !repeated && masked.get(key) === site) {
          const shingles = distinctShingles(pattern,4);
          const matches = new Map();
          for (const shingle of shingles) {
            for (const prior of similar.get(shingle) ?? []) matches.set(prior,(matches.get(prior) ?? 0) + 1);
          }
          for (const [prior, overlap] of matches) {
            if (overlap / Math.max(shingles.size,prior.size) >= .55 && nearSentence(pattern,prior.pattern)) {
              report('near-duplicate sentence',segment,site,prior.site);
              break;
            }
          }
          const candidate = {site,size:shingles.size,pattern};
          for (const shingle of shingles) {
            if (!similar.has(shingle)) similar.set(shingle,[]);
            similar.get(shingle).push(candidate);
          }
        }
      }
    }
    // Scan across sentence boundaries as well, including copied parts of rewritten paragraphs.
    const found = new Set();
    for (const phrase of distinctShingles(tokens,12)) {
      const first = excerpts.get(phrase);
      if (first && !found.has(first.line)) {
        report('repeated twelve-word passage',phrase,location,first);
        found.add(first.line);
      } else if (!first) excerpts.set(phrase,location);
    }
    for (const phrase of distinctShingles(paragraphPattern,16)) {
      const literal = phrase.split(' ').filter(word => word !== '@' && word !== '#').length;
      if (literal >= 13) remember(maskedExcerpts,phrase,'repeated passage with swapped details',prose,location);
    }
  }
  return {chapters, ended, paragraphs:blocks.length, sentences:sentenceCount, words:wordCount, counts, examples};
}

function run(args) {
  const paths = args.filter(arg => !arg.startsWith('--'));
  if (paths.length !== 1 || args.some(arg => arg.startsWith('--') && !['--allow-open','--all'].includes(arg))) {
    console.error('Usage: node attk2/tools/check-story.mjs <story.txt> [--allow-open] [--all]');
    process.exitCode = 2;
    return;
  }
  const audit = auditStory(readFileSync(paths[0],'utf8'),{allowOpen:args.includes('--allow-open'),
    limit:args.includes('--all') ? Infinity : 12});
  const where = ({line,chapter,date}) => `line ${line}${chapter ? `, chapter ${chapter}` : ''}${date ? ` (${date})` : ''}`;
  const findings = Object.entries(audit.counts);
  console.log(`${findings.length ? 'FAIL' : 'PASS'} · ${audit.chapters} chapters · ${audit.paragraphs} paragraphs · ${audit.sentences} sentences · ${audit.words} words`);
  for (const [kind,count] of findings) console.log(`  ${kind}: ${count}`);
  for (const {kind,sample,site,first} of audit.examples) {
    console.log(`  ${kind} at ${where(site)}${first ? ` (first at ${where(first)})` : ''}\n    ${sample}`);
  }
  if (findings.length) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { run(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
