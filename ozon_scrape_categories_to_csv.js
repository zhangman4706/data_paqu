#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PROXY_URL = 'http://localhost:3456';
const PAGE_URL = 'https://data.ozon.ru/app/bestsellers?locale=zh-Hans';

const CATEGORIES = [
  '93194', '93244', '970943350', '971979782', '971979781', '93199', '93109',
  '970585480', '785353054', '504866259', '93232', '115951186', '93114',
  '94185', '93115', '30802055', '970996947', '96729', '93108', '93166',
  '93279', '93084', '970658743', '93137', '97009', '93493', '970785888',
  '608042980', '93251', '93051', '93092', '93144', '970696767', '97151',
  '93118', '93236', '93211', '93112', '971405351', '93241', '97183',
  '93079', '93214', '970988994', '93133', '97010', '971061641', '93168',
  '93080', '93176', '970960142', '93048', '93283', '93272', '971011003',
  '970707326', '93105', '93205', '970590515', '93150', '93209', '971107305',
  '93055', '93175', '971079131', '93221', '93216', '93103', '93253',
  '93182', '93148', '115949936', '93067', '93082', '93186', '93086',
  '93053', '93072',
];

const OUTPUT_FIELDS = [
  'photo', 'name', 'link', 'brand', 'category1', 'category3', 'volume',
  'sessionCount', 'soldCount', 'salesDynamics', 'gmvSum', 'avgGmv',
  'accessibility', 'avgGmvOnAccDays', 'avgOrdersOnAccDays', 'sumMissedGmv',
  'avgDeliveryDays', 'pdpToCartConversion', 'salesSchema', 'createDate',
  'sessionCountSearch', 'convToCartSearch', 'buyoutShare', 'advCostShare',
  'fboCommission', 'fbsCommission', 'minSellerPrice', 'nullableSalesDynamics',
  'nullableBuyoutShare', 'nullableCreateDate', 'sku', 'nullableStockoutDays',
  'fboCommissionAbsolute', 'fbsCommissionAbsolute', 'fboNetAmount',
  'fbsNetAmount', 'fboNetRate', 'fbsNetRate', 'currentOpenPrice',
];

function parseArgs(argv) {
  const args = {
    outDir: 'ozon_category_tables',
    limit: 100,
    pageDelayMs: 2200,
    categoryDelayMs: 7000,
    retry429Ms: 180000,
    retry429Max: 8,
    maxPages: 10,
    startAt: 0,
    maxCategories: Infinity,
    categoriesFile: null,
    rootFilter: null,
    skipExisting: true,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };

    if (arg === '--out-dir') args.outDir = next();
    else if (arg === '--limit') args.limit = Number(next());
    else if (arg === '--page-delay-ms') args.pageDelayMs = Number(next());
    else if (arg === '--category-delay-ms') args.categoryDelayMs = Number(next());
    else if (arg === '--retry-429-ms') args.retry429Ms = Number(next());
    else if (arg === '--retry-429-max') args.retry429Max = Number(next());
    else if (arg === '--max-pages') args.maxPages = Number(next());
    else if (arg === '--start-at') args.startAt = Number(next());
    else if (arg === '--max-categories') args.maxCategories = Number(next());
    else if (arg === '--categories-file') args.categoriesFile = next();
    else if (arg === '--root-filter') args.rootFilter = next();
    else if (arg === '--no-skip-existing') args.skipExisting = false;
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (args.limit < 1 || args.limit > 100) throw new Error('--limit must be between 1 and 100');
  return args;
}

function printHelp() {
  console.log(`Usage:
  node ozon_scrape_categories_to_csv.js --out-dir ozon_category_tables

Options:
  --out-dir PATH            Output folder. Default: ozon_category_tables
  --limit N                 Rows per request, max 100. Default: 100
  --page-delay-ms N         Delay between pages. Default: 2200
  --category-delay-ms N     Delay between categories. Default: 7000
  --retry-429-ms N          Wait time after rate limit. Default: 180000
  --retry-429-max N         Max 429 retries per page. Default: 8
  --max-pages N             Max pages per category. Default: 10
  --start-at N              Start category index, zero-based. Default: 0
  --max-categories N        Limit categories for testing
  --categories-file PATH    JSON array or newline-separated category ids.
                            JSON can use {"id":"...", "rootName":"Pet Products", "name":"干粮"}.
  --root-filter NAME        Only scrape one root category, for example 宠物用品
  --no-skip-existing        Overwrite existing category CSV files
`);
}

function loadCategories(filePath) {
  if (!filePath) return CATEGORIES.map((id) => ({ id, rootName: '', name: '' }));
  const text = fs.readFileSync(filePath, 'utf8').trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    return JSON.parse(text).map((item) => {
      if (typeof item === 'string' || typeof item === 'number') {
        return { id: String(item), rootName: '', name: '' };
      }
      return {
        id: String(item.id || item.categoryId || item.value || ''),
        rootName: String(item.rootName || item.root || item.category1 || item.parentName || ''),
        name: String(item.name || item.category3 || item.label || ''),
      };
    }).filter((item) => item.id);
  }
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\t|,/).map((part) => part.trim());
      return {
        id: parts[0],
        rootName: parts[1] || '',
        name: parts[2] || '',
      };
    });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function startProxy() {
  spawn(process.execPath, ['D:\\SKILL\\web-access\\scripts\\cdp-proxy.mjs'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref();
}

async function httpJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

async function evalInTarget(target, expression) {
  const data = await httpJson(`${PROXY_URL}/eval?target=${encodeURIComponent(target)}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=utf-8' },
    body: expression,
  });
  return Object.prototype.hasOwnProperty.call(data, 'value') ? data.value : data;
}

async function findOrCreateTarget() {
  const targets = await httpJson(`${PROXY_URL}/targets`);
  const existing = targets.find((target) => String(target.url || '').startsWith('https://data.ozon.ru/app/bestsellers'));
  if (existing) return existing.targetId;
  const created = await httpJson(`${PROXY_URL}/new?url=${encodeURIComponent(PAGE_URL)}`);
  return created.targetId;
}

function buildFetchExpression(categoryId, limit, offset) {
  const payload = {
    filter: { categories: [categoryId], brandIds: [] },
    limit: String(limit),
    offset: String(offset),
    sort: { attribute: 'sum_gmv', order: 'desc' },
  };

  return `fetch('/p-api/exa-auth/analytics_what_to_sell/what_to_sell', {
    method: 'POST',
    headers: {
      accept: 'application/json, text/plain, */*',
      'content-type': 'application/json',
      'x-o3-app-name': 'exa-ui',
      'x-o3-app-version': 'release/EXAE-1782',
      'x-o3-language': 'zh-Hans',
    },
    credentials: 'include',
    body: ${JSON.stringify(JSON.stringify(payload))},
  }).then(async (response) => {
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return {
      ok: response.ok,
      status: response.status,
      text,
      items: Array.isArray(json?.items) ? json.items : [],
      totals: json?.totals ?? null,
      keys: json ? Object.keys(json) : [],
    };
  })`;
}

async function fetchPage(target, categoryId, args, offset) {
  for (let attempt = 0; attempt <= args.retry429Max; attempt += 1) {
    const result = await evalInTarget(target, buildFetchExpression(categoryId, args.limit, offset));
    if (result.ok) return result;

    if (result.status === 429) {
      console.error(`429 rate limit on category ${categoryId}, offset ${offset}. Waiting ${Math.round(args.retry429Ms / 1000)}s, retry ${attempt + 1}/${args.retry429Max}`);
      await sleep(args.retry429Ms);
      continue;
    }

    if (result.status === 400 && String(result.text || '').includes('offset limit exceeded')) {
      return { ok: true, items: [], totals: null, offsetLimitExceeded: true };
    }

    throw new Error(`Category ${categoryId}, offset ${offset} failed: HTTP ${result.status} ${String(result.text || '').slice(0, 500)}`);
  }

  throw new Error(`Category ${categoryId}, offset ${offset} exceeded 429 retry limit`);
}

function buildColumns(rows) {
  const seen = new Set();
  const columns = [];
  for (const field of OUTPUT_FIELDS) {
    if (rows.some((row) => Object.prototype.hasOwnProperty.call(row, field))) {
      seen.add(field);
      columns.push(field);
    }
  }
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  return columns;
}

function csvCell(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function formatCsvValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function writeCsv(filePath, rows) {
  const columns = buildColumns(rows);
  const lines = [
    columns.map(csvCell).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(formatCsvValue(row[column]))).join(',')),
  ];
  fs.writeFileSync(filePath, `\ufeff${lines.join('\r\n')}`, 'utf8');
}

function sanitizePart(value) {
  return String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 50);
}

function categoryFileName(index, category, rows) {
  const label = category.name
    || rows.find((row) => row.category3)?.category3
    || rows.find((row) => row.category1)?.category1
    || 'empty';
  return `${String(index + 1).padStart(5, '0')}_${category.id}_${sanitizePart(label)}.csv`;
}

function categoryFolderName(category, rows) {
  return sanitizePart(
    category.rootName
    || rows.find((row) => row.category1)?.category1
    || 'unknown_root'
  );
}

function writeManifest(outDir, manifest) {
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
}

async function scrapeCategory(target, categoryId, index, totalCategories, args) {
  const rows = [];
  const seen = new Set();
  let totals = null;
  let pages = 0;

  for (let page = 0; page < args.maxPages; page += 1) {
    const offset = page * args.limit;
    const result = await fetchPage(target, categoryId, args, offset);
    const items = result.items || [];

    if (result.offsetLimitExceeded || items.length === 0) break;
    totals = Number(result.totals || 0) || totals;
    pages += 1;

    for (const item of items) {
      const key = item.sku || item.link || JSON.stringify(item);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(item);
    }

    console.error(`Category ${index + 1}/${totalCategories} ${categoryId}: page ${page + 1}, rows ${rows.length}, total ${totals ?? 'unknown'}`);

    if (items.length < args.limit) break;
    if (totals != null && (page + 1) * args.limit >= totals) break;
    await sleep(args.pageDelayMs);
  }

  return { rows, pages, totals };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const categories = loadCategories(args.categoriesFile)
    .filter((category) => !args.rootFilter || category.rootName === args.rootFilter);
  fs.mkdirSync(args.outDir, { recursive: true });

  startProxy();
  await sleep(2000);

  const target = await findOrCreateTarget();
  const pageInfo = await evalInTarget(target, '({title: document.title, url: location.href, ready: document.readyState})');
  console.error(`Using target ${target}: ${pageInfo.title} ${pageInfo.url}`);

  const manifest = {
    startedAt: new Date().toISOString(),
    outDir: path.resolve(args.outDir),
    limit: args.limit,
    pageDelayMs: args.pageDelayMs,
    categoryDelayMs: args.categoryDelayMs,
    categories: [],
  };

  const end = Math.min(categories.length, args.startAt + args.maxCategories);
  for (let index = args.startAt; index < end; index += 1) {
    const category = categories[index];
    const categoryId = category.id;
    const startedAt = new Date().toISOString();
    const folderName = categoryFolderName(category, []);
    const fileName = categoryFileName(index, category, []);
    const folderPath = path.join(args.outDir, folderName);
    fs.mkdirSync(folderPath, { recursive: true });
    const filePath = path.join(folderPath, fileName);

    if (args.skipExisting && fs.existsSync(filePath)) {
      const record = {
        index: index + 1,
        categoryId,
        rootName: category.rootName || '',
        categoryName: category.name || '',
        folderName,
        fileName,
        relativePath: path.join(folderName, fileName),
        skipped: true,
        rows: null,
        pages: null,
        totals: null,
        startedAt,
        finishedAt: new Date().toISOString(),
      };
      manifest.categories.push(record);
      writeManifest(args.outDir, manifest);
      console.error(`Skipped existing: ${filePath}`);
      continue;
    }

    const { rows, pages, totals } = await scrapeCategory(target, categoryId, index, categories.length, args);
    writeCsv(filePath, rows);

    const record = {
      index: index + 1,
      categoryId,
      rootName: category.rootName || rows.find((row) => row.category1)?.category1 || '',
      categoryName: category.name || rows.find((row) => row.category3)?.category3 || '',
      folderName,
      fileName,
      relativePath: path.join(folderName, fileName),
      rows: rows.length,
      pages,
      totals,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
    manifest.categories.push(record);
    writeManifest(args.outDir, manifest);
    console.error(`Saved ${rows.length} rows: ${filePath}`);

    if (index + 1 < end) await sleep(args.categoryDelayMs);
  }

  manifest.finishedAt = new Date().toISOString();
  writeManifest(args.outDir, manifest);
  console.error(`Done. Category tables saved in ${path.resolve(args.outDir)}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
