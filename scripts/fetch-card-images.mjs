#!/usr/bin/env node
/**
 * Fetches Might & Magic TCG card and hero images from https://fatesforge.app/cards/
 * into ./images/{cardNumber}.{ext} and optionally updates `image` paths in ./data/dane.js.
 *
 * Usage:
 *   node scripts/fetch-card-images.mjs [options]
 *
 * Options:
 *   --dry-run       Match cards against fatesforge.app without downloading files
 *   --thumbs        Prefer smaller 256x366 .jpg thumbnails instead of full-res .png
 *   --force         Overwrite existing files in ./images/
 *   --limit <n>     Download at most <n> cards (useful for testing)
 *   --no-update-dane Do not write ./images/{num}.{ext} back into data/dane.js
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DANE_PATH = path.join(ROOT_DIR, 'data', 'dane.js');
const IMAGES_DIR = path.join(ROOT_DIR, 'images');
const FATESFORGE_URL = 'https://fatesforge.app/cards/';
const FATESFORGE_ORIGIN = 'https://fatesforge.app';

// Known naming differences between local data/dane.js and fatesforge.app/cards/
const NAME_ALIASES = new Map([
  ['jester imp', 'imp jester'],
  ['hasafah the unseen', 'hasafah the unseen arrow'],
  ['sandalfon lord of power', 'sandalphon lord of power'],
  ['darkwood hermit', 'dark wood hermit'],
  ['slave spider', 'trapper spider'],
  ['bonesetter', 'bone setter'],
  ['grave keeper', 'grave warden'],
  ['skeleton lord', 'skeleton master'],
  ['eleonora voice of harmony', 'eleonore voice of harmony'],
  ['griffin', 'imperial griffin'],
  ['mounted lancer', 'mounted spearman'],
  ['crusade chaplain', 'crusader chaplain'],
  ['executioner', 'vindicator']
]);

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    thumbs: false,
    force: false,
    updateDane: true,
    limit: Infinity,
    concurrency: 6
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--thumbs') opts.thumbs = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--no-update-dane') opts.updateDane = false;
    else if (arg === '--limit' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) opts.limit = parsed;
    } else if (arg.startsWith('--limit=')) {
      const parsed = Number.parseInt(arg.split('=')[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) opts.limit = parsed;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/fetch-card-images.mjs [--dry-run] [--thumbs] [--force] [--limit <n>] [--no-update-dane]'
      );
      process.exit(0);
    }
  }
  return opts;
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function normalizeName(str) {
  return decodeHtml(str)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeCardNumber(rawNum) {
  const cleaned = String(rawNum ?? '').trim().replace(/^#/, '');
  if (!cleaned) return '';
  return /^\d+$/.test(cleaned) ? cleaned.padStart(3, '0') : cleaned.toUpperCase();
}

function loadLocalCards() {
  const source = fs.readFileSync(DANE_PATH, 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(source, ctx);
  const appData = ctx.window.APP_DATA;
  if (!appData || !Array.isArray(appData.cards)) {
    throw new Error('Could not read window.APP_DATA.cards from data/dane.js');
  }
  return { appData, cards: appData.cards };
}

function writeUpdatedDane(appData) {
  const updatedText =
    `// Plik z danymi kart – zaczytywany przy starcie aplikacji\n` +
    `window.APP_DATA = {\n` +
    `  updatedAt: ${JSON.stringify(appData.updatedAt || new Date().toISOString().slice(0, 10))},\n` +
    `  cards: ${JSON.stringify(appData.cards, null, 2)}\n` +
    `};\n`;
  fs.writeFileSync(DANE_PATH, updatedText, 'utf8');
}

function extractRemoteCards(html) {
  const map = new Map();
  const tileRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(tileRegex)) {
    const attrs = match[1];
    const body = match[2];
    const imgMatch = body.match(/<img[^>]*src=["']([^"']+)["']/i);
    if (!imgMatch) continue;

    const thumbPath = imgMatch[1];
    if (!thumbPath.includes('/cards/images/') && !thumbPath.includes('/heroes/images/')) {
      continue;
    }

    const nameAttr = attrs.match(/data-n=["']([^"']+)["']/i);
    const spanName =
      body.match(/<span[^>]*class="[^"]*ctile-name[^"]*"[^>]*>([\s\S]*?)<\/span>/i) ||
      body.match(/<span[^>]*class="[^"]*htile-name[^"]*"[^>]*>([\s\S]*?)<\/span>/i);

    const rawName = decodeHtml((spanName?.[1] || nameAttr?.[1] || '').replace(/<[^>]+>/g, '').trim());
    const key = normalizeName(rawName);
    if (!key) continue;

    const fullPath = thumbPath.includes('/cards/images/thumbs/')
      ? thumbPath.replace('/cards/images/thumbs/', '/cards/images/').replace(/\.(jpg|jpeg|webp)$/i, '.png')
      : thumbPath;

    if (!map.has(key)) {
      map.set(key, {
        name: rawName,
        fullUrl: new URL(fullPath, FATESFORGE_ORIGIN).href,
        thumbUrl: new URL(thumbPath, FATESFORGE_ORIGIN).href
      });
    }
  }
  return map;
}

function resolveRemoteCard(card, remoteMap) {
  const key = normalizeName(card.name);
  if (remoteMap.has(key)) return remoteMap.get(key);
  const aliasKey = NAME_ALIASES.get(key);
  if (aliasKey && remoteMap.has(aliasKey)) return remoteMap.get(aliasKey);
  return null;
}

function findExistingCardImage(cardNum) {
  for (const ext of ['png', 'webp', 'jpg', 'jpeg']) {
    const filePath = path.join(IMAGES_DIR, `${cardNum}.${ext}`);
    if (fs.existsSync(filePath)) return { ext, filePath };
  }
  return null;
}

async function fetchWithRetry(url, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'MM-TCG-Draft-Simulator/1.0' },
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) return res;
      lastErr = new Error(`HTTP ${res.status} for ${url}`);
      if (res.status === 404) break;
    } catch (err) {
      lastErr = err;
    }
    if (attempt < retries) {
      await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function downloadCardImage(job, opts) {
  const candidateUrls = opts.thumbs || job.remote.fullUrl === job.remote.thumbUrl
    ? [job.remote.thumbUrl]
    : [job.remote.fullUrl, job.remote.thumbUrl];

  for (const url of candidateUrls) {
    try {
      const res = await fetchWithRetry(url);
      const buffer = Buffer.from(await res.arrayBuffer());
      const ext = url.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
      const targetPath = path.join(IMAGES_DIR, `${job.cardNum}.${ext}`);

      // Remove stale extensions if overwriting with a different extension
      for (const oldExt of ['png', 'webp', 'jpg', 'jpeg']) {
        if (oldExt !== ext) {
          const stalePath = path.join(IMAGES_DIR, `${job.cardNum}.${oldExt}`);
          if (fs.existsSync(stalePath)) fs.unlinkSync(stalePath);
        }
      }

      fs.writeFileSync(targetPath, buffer);
      return { ok: true, ext, bytes: buffer.length, url };
    } catch (err) {
      if (url === candidateUrls[candidateUrls.length - 1]) {
        return { ok: false, error: err.message };
      }
    }
  }
  return { ok: false, error: 'No candidate URL succeeded' };
}

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { appData, cards } = loadLocalCards();
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  console.log(`Fetching card index from ${FATESFORGE_URL} ...`);
  const indexRes = await fetchWithRetry(FATESFORGE_URL);
  const html = await indexRes.text();
  const remoteMap = extractRemoteCards(html);
  console.log(`Found ${remoteMap.size} cards/heroes on FatesForge.`);

  const jobs = [];
  const unmatched = [];
  let skippedExisting = 0;
  let linkedUpdates = 0;

  for (const card of cards) {
    const cardNum = normalizeCardNumber(card.cardNumber);
    if (!cardNum) {
      unmatched.push(`${card.name} (missing cardNumber)`);
      continue;
    }

    const existing = findExistingCardImage(cardNum);
    if (existing && !opts.force) {
      skippedExisting++;
      const expectedRel = `./images/${cardNum}.${existing.ext}`;
      if (card.image !== expectedRel) {
        card.image = expectedRel;
        linkedUpdates++;
      }
      continue;
    }

    const remote = resolveRemoteCard(card, remoteMap);
    if (!remote) {
      unmatched.push(`#${cardNum} ${card.name}`);
      continue;
    }

    jobs.push({ card, cardNum, remote });
  }

  const activeJobs = jobs.slice(0, opts.limit);
  console.log(
    `Matched ${cards.length - unmatched.length}/${cards.length} local cards ` +
    `(existing: ${skippedExisting}, to download: ${activeJobs.length}, unmatched: ${unmatched.length}).`
  );

  if (unmatched.length > 0) {
    console.log('Unmatched cards:', unmatched.join(', '));
  }

  if (opts.dryRun) {
    console.log('Dry-run sample:', activeJobs.slice(0, 5).map(j => ({
      cardNumber: j.cardNum,
      name: j.card.name,
      url: opts.thumbs ? j.remote.thumbUrl : j.remote.fullUrl
    })));
    return;
  }

  let downloaded = 0;
  let failed = 0;

  await runPool(activeJobs, opts.concurrency, async (job, idx) => {
    const res = await downloadCardImage(job, opts);
    if (res.ok) {
      downloaded++;
      const relPath = `./images/${job.cardNum}.${res.ext}`;
      if (job.card.image !== relPath) {
        job.card.image = relPath;
        linkedUpdates++;
      }
    } else {
      failed++;
      console.error(`Failed #${job.cardNum} (${job.card.name}): ${res.error}`);
    }
    const done = downloaded + failed;
    if (done % 25 === 0 || done === activeJobs.length) {
      console.log(`Progress: ${done}/${activeJobs.length} (downloaded: ${downloaded}, failed: ${failed})`);
    }
  });

  if (opts.updateDane && linkedUpdates > 0) {
    writeUpdatedDane(appData);
    console.log(`Updated image paths for ${linkedUpdates} cards in data/dane.js.`);
  }

  console.log(`Done! Downloaded: ${downloaded}, Skipped existing: ${skippedExisting}, Failed: ${failed}.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
