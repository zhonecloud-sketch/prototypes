// Replay the reviewed campaign after a YAML edit. Write only the manuscript
// to stdout so the caller can choose a fresh filename or pipe it to a reader.
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {gunzipSync} from 'node:zlib';
import yaml from '../assets/js-yaml.js';
import {exportStoryText, RealmNovel, validateStoryCatalog} from '../assets/story.mjs';

const {values:{style,through}} = parseArgs({options:{
  style:{type:'string',default:'novel'}, through:{type:'string'},
}});
if (!['novel','chronicle','court','witness'].includes(style)) {
  throw new Error('Choose novel, chronicle, court or witness for --style.');
}
const read = path => readFileSync(new URL(path,import.meta.url));
const {seed,archive} = JSON.parse(gunzipSync(read('../tests/fixtures/byzantine-review.json.gz')));
const story = validateStoryCatalog(yaml.load(read('../attributes/story.yaml').toString()).story);
if (through !== undefined) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(through)) throw new Error('Use YYYY-MM for --through.');
  const [year,month] = through.split('-').map(Number);
  const events = archive.events.filter(({entry}) => entry.year < year || entry.year === year && entry.month < month);
  if (!events.length) throw new Error('The reviewed campaign begins in January 1000.');
  if (events.length < archive.events.length) archive.ended = false;
  archive.events = events;
}
process.stdout.write(exportStoryText(new RealmNovel(archive,seed,story),style).text);
