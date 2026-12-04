#!/usr/bin/env node
// Builds every image in assets/ AND the README itself from live GitHub data,
// so the profile follows whatever changes on github.com/<login>:
//   name -> farm sign + dialogue, bio -> dialogue text, languages -> inventory,
//   relevant repos -> quest log, social links + website -> mailbox.
//
//   node scripts/build.mjs            -> live data (needs GITHUB_TOKEN)
//   node scripts/build.mjs --sample   -> offline sample data, for previewing
//
// Things GitHub can't tell us live in profile.config.json (all optional).
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchCalendar, sampleCalendar, renderFarm } from './farm.mjs';
import { fetchProfile, sampleProfile, languages, relevantRepos } from './profile.mjs';
import { renderDialogue, renderInventory, renderQuest, renderMail, renderBanner } from './cards.mjs';
import { clean, wrap, escapeXml } from './pixel.mjs';
import { socialIcon } from './logos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'assets');

const login = process.env.GH_LOGIN || 'Feliciety02';
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const useSample = process.argv.includes('--sample');
if (!useSample && !token) throw new Error('GITHUB_TOKEN is required for live data. Use --sample for an offline preview.');
mkdirSync(out, { recursive: true });

const cfgPath = join(root, 'profile.config.json');
const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};

const [calendar, profile] = useSample
  ? [sampleCalendar(), sampleProfile(login)]
  : await Promise.all([fetchCalendar(login, token), fetchProfile(login, token)]);

const name = clean(cfg.name || profile.name || login);
const write = (file, svg) => writeFileSync(join(out, file), svg);
const esc = escapeXml;

// ---- farm
const farmName = `${name.length > 11 ? name.split(' ')[0] : name}'s Farm`;
const farmOptions = { name: farmName, fieldScale: 2, season: process.env.FARM_SEASON, date: process.env.FARM_DATE };
write('farm.svg', renderFarm(calendar, farmOptions));
write('farm-still.svg', renderFarm(calendar, { ...farmOptions, static: true }));

// ---- dialogue: greeting + bio (+ the repo touched most recently)
const own = profile.repos.filter((r) => !r.fork && r.full.toLowerCase() !== `${login}/${login}`.toLowerCase());
let intro = cfg.intro;
if (!Array.isArray(intro) || !intro.length) {
  intro = wrap(profile.bio || 'Welcome to my little corner of GitHub.', 49).slice(0, 4);
  if (own[0] && intro.length < 5) intro.push(...wrap(`Now tending: ${own[0].name.replace(/[-_]+/g, ' ')}`, 49).slice(0, 1));
}
const lines = [`Hi there! I'm ${name} *`, ...intro.map(clean)].slice(0, 6);
const portrait = existsSync(join(out, 'portrait.png')) ? readFileSync(join(out, 'portrait.png')).toString('base64') : null;
write('dialogue.svg', renderDialogue(lines, { portrait, name }));
write('dialogue-still.svg', renderDialogue(lines, { portrait, name, static: true }));

// ---- inventory: languages across my own repos (+ extra items from config)
const extras = cfg.extraInventory || [];
const langs = languages(profile).slice(0, Math.max(0, 9 - extras.length));
const items = [
  ...langs.map((l) => ({ label: l.name === 'Jupyter Notebook' ? 'Jupyter' : l.name, icon: l.name, color: l.color, count: l.count })),
  ...extras.map((e) => ({ label: e.label, icon: e.icon || e.label, color: e.color, count: e.count ?? null, note: e.note })),
];
write('backpack.svg', renderInventory(items));
write('backpack-still.svg', renderInventory(items, { static: true }));

// ---- quest log: ranked repos, pinned repos, or an explicit list from config
const pinnedNames = cfg.quests;
const explicitQuests = Array.isArray(pinnedNames) && pinnedNames.length;
let quests = explicitQuests
  ? pinnedNames.map((n) => profile.repos.find((r) => r.name === n))
  : cfg.questSource === 'pinned' && profile.pinned.length ? profile.pinned.slice(0, cfg.maxQuests || 6)
  : relevantRepos(profile, cfg.maxQuests || 6);
if (explicitQuests) {
  const missing = pinnedNames.filter((_, i) => !quests[i]);
  if (missing.length) throw new Error(`Configured quest repositories not found: ${missing.join(', ')}`);
}
rmSync(join(out, 'quests'), { recursive: true, force: true });
mkdirSync(join(out, 'quests'));
quests.forEach((r, i) => write(`quests/${i + 1}.svg`, renderQuest(r, i, { now: Date.parse(calendar.weeks.flat().at(-1).date) + 864e5 })));
write('banner-quests.svg', renderBanner('Quest Log', 'What I have been working on lately'));

// ---- mailbox: social links + website + GitHub
rmSync(join(out, 'mail'), { recursive: true, force: true });
mkdirSync(join(out, 'mail'));
const mail = [
  ...profile.socials,
  ...(profile.website ? [{ provider: 'WEBSITE', name: profile.website, url: profile.website.startsWith('http') ? profile.website : `https://${profile.website}` }] : []),
  { provider: 'GITHUB', name: `@${login}`, url: `https://github.com/${login}` },
];
mail.forEach((s, i) => write(`mail/${i + 1}.svg`, renderMail(s)));
write('banner-mail.svg', renderBanner('Mailbox', 'Send me a letter', socialIcon('GENERIC')));

// ---- README
const img = (src, alt, width = '100%') => `<img src="${src}"${width ? ` width="${width}"` : ''} alt="${esc(alt)}" />`;
const still = (src, alt, width) => `<picture>${img(src, alt, width)}</picture>`; // <picture> = not clickable
const motionAware = (src, alt) => `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${src.replace('.svg', '-still.svg')}" />${img(src, alt)}</picture>`;
const readme = `<!-- Generated by scripts/build.mjs from my live GitHub profile. Edit profile.config.json or the scripts, not this file. -->
<div align="center">

${motionAware('assets/farm.svg', `${farmName}: my most recent six months of GitHub contributions as a pixel farm. Busier days grow bigger crops; the panel shows my yearly contribution total.`)}

${motionAware('assets/dialogue.svg', lines.join(' ').replace(/\*/g, '').trim())}

${motionAware('assets/backpack.svg', `Inventory: ${items.map((i) => i.label).join(', ')}`)}

${still('assets/banner-quests.svg', 'Quest Log')}

${quests.map((r, i) => `<a href="${esc(r.url)}">${img(`assets/quests/${i + 1}.svg`, `${r.name}: ${r.description}`)}</a>`).join('\n')}

${still('assets/banner-mail.svg', 'Mailbox')}

${mail.map((s, i) => `<a href="${esc(s.url)}">${img(`assets/mail/${i + 1}.svg`, `${s.provider.toLowerCase()}: ${s.name}`, '32%')}</a>`).join('\n')}

<br/><br/>

${still(`https://komarev.com/ghpvc/?username=${login}&label=Farm%20visitors&color=c48a4f&style=flat-square`, 'Farm visitors', null)}

</div>
`;
writeFileSync(join(root, 'README.md'), readme);

console.log(`Built profile for ${name}: ${calendar.total} contributions, ${items.length} items, ${quests.length} quests, ${mail.length} mail links${useSample ? ' (sample data)' : ''}.`);
