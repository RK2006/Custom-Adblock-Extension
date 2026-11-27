import { rename, writeFile } from 'node:fs/promises';
import { Filter, FilterConverter } from '@adguard/dnr-converter';

const source = 'https://easylist.to/easylist/easylist.txt';
const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`EasyList download failed (HTTP ${response.status})`);

const list = await response.text();
if (!/^\[Adblock(?: Plus)? [^\]]+\]/.test(list) || !/^! Title: EasyList\s*$/m.test(list)) {
  throw new Error('The download does not look like EasyList. The previous ruleset was kept.');
}

const converter = new FilterConverter();
const [{ ruleset, errors, limitations }] = await converter.convert([new Filter(1, list)], {
  maxNumberOfRules: 100_000,
  maxNumberOfRegexpRules: 1_000,
});
const converted = await ruleset.getDeclarativeRules();
const exceptions = converted.filter(rule => ['allow', 'allowAllRequests'].includes(rule.action.type));
const blocks = converted.filter(rule => rule.action.type === 'block');
// Leave space for personal rules under Chrome's guaranteed static rule quota.
const budget = 29_900;
if (exceptions.length >= budget || blocks.length < 1_000) {
  throw new Error('Unexpected EasyList conversion result. The previous ruleset was kept.');
}

const rules = [...exceptions, ...blocks.slice(0, budget - exceptions.length)];
const target = new URL('../easylist.json', import.meta.url);
const pending = new URL(`../easylist.json.${process.pid}.tmp`, import.meta.url);
await writeFile(pending, `[\n${rules.map(rule => JSON.stringify(rule)).join(',\n')}\n]\n`, { flag: 'wx' });
await rename(pending, target);

console.log(`Wrote ${rules.length} EasyList rules (${exceptions.length} exceptions).`);
console.log(`Omitted ${converted.length - rules.length} converted rules (quota or action type).`);
console.log(`Converter reported ${errors.length} unsupported or invalid rules and ${limitations.length} quota notices. Cosmetic filters are not imported.`);
