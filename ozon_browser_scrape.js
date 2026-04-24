#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PROXY_URL = 'http://localhost:3456';
const DEFAULT_OUTPUT_JSON = 'ozon_browser_dump.json';
const DEFAULT_OUTPUT_CSV = 'ozon_browser_dump.csv';
const DEFAULT_PAGE_URL = 'https://data.ozon.ru/app/bestsellers?locale=zh-Hans';
const DEFAULT_LIMIT = 100;
const POLL_MS = 30000;
const CHUNK_SIZE = 250;
const START_DELAY_MS = 1500;
const PER_PAGE_DELAY_MS = 900;
const PER_CATEGORY_DELAY_MS = 2200;
const RETRY_429_WAIT_MS = 45000;
const MAX_429_RETRIES = 12;
const MAX_PAGES_PER_CATEGORY = 10;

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

function parseArgs(argv) {
  const args = {
    outputJson: DEFAULT_OUTPUT_JSON,
    outputCsv: DEFAULT_OUTPUT_CSV,
    pageUrl: DEFAULT_PAGE_URL,
    target: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };

    if (arg === '--json') args.outputJson = next();
    else if (arg === '--csv') args.outputCsv = next();
    else if (arg === '--target') args.target = next();
    else if (arg === '--page-url') args.pageUrl = next();
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`Usage:
  node ozon_browser_scrape.js --csv ozon_bestsellers.csv --json ozon_bestsellers.json

Options:
  --csv PATH       Output CSV path. Default: ${DEFAULT_OUTPUT_CSV}
  --json PATH      Output JSON path. Default: ${DEFAULT_OUTPUT_JSON}
  --target ID      Existing data.ozon.ru tab target id
  --page-url URL   Ozon page URL. Default: ${DEFAULT_PAGE_URL}
`);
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
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}: ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function evalInTarget(target, expression) {
  const response = await httpJson(`${PROXY_URL}/eval?target=${encodeURIComponent(target)}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=utf-8' },
    body: expression,
  });
  if (response && Object.prototype.hasOwnProperty.call(response, 'value')) return response.value;
  return response;
}

async function getTargets() {
  return httpJson(`${PROXY_URL}/targets`);
}

async function newTarget(url) {
  return httpJson(`${PROXY_URL}/new?url=${encodeURIComponent(url)}`);
}

async function findOrCreateTarget(pageUrl) {
  const targets = await getTargets();
  const existing = targets.find((item) => String(item.url || '').startsWith('https://data.ozon.ru/app/bestsellers'));
  if (existing) return existing.targetId;
  const created = await newTarget(pageUrl);
  return created.targetId;
}

function buildTaskScript() {
  return `(() => {
    const categories = ${JSON.stringify(CATEGORIES)};
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const limit = ${DEFAULT_LIMIT};
    const rows = [];
    const seen = new Set();
    const categoryStats = [];

    window.__OZON_EXPORT__ = {
      rows,
      categoryStats,
      progress: {
        startedAt: new Date().toISOString(),
        done: false,
        categoryIndex: 0,
        categoryTotal: categories.length,
        rows: 0,
      },
    };

    window.__OZON_EXPORT_TASK__ = (async () => {
      await sleep(${START_DELAY_MS});
      try {
        for (let c = 0; c < categories.length; c += 1) {
          const category = categories[c];
          let categoryRows = 0;
          let totalForCategory = null;
          let pages = 0;

          window.__OZON_EXPORT__.progress = {
            done: false,
            categoryIndex: c + 1,
            categoryTotal: categories.length,
            currentCategory: category,
            rows: rows.length,
            page: 0,
          };

          for (let page = 0; page < ${MAX_PAGES_PER_CATEGORY}; page += 1) {
            const payload = {
              filter: { categories: [category], brandIds: [] },
              limit: String(limit),
              offset: String(page * limit),
              sort: { attribute: 'sum_gmv', order: 'desc' },
            };

            let response = null;
            let attempts = 0;
            while (attempts < ${MAX_429_RETRIES}) {
              attempts += 1;
              response = await fetch('/p-api/exa-auth/analytics_what_to_sell/what_to_sell', {
                method: 'POST',
                headers: {
                  accept: 'application/json, text/plain, */*',
                  'content-type': 'application/json',
                  'x-o3-app-name': 'exa-ui',
                  'x-o3-app-version': 'release/EXAE-1782',
                  'x-o3-language': 'zh-Hans',
                },
                credentials: 'include',
                body: JSON.stringify(payload),
              });

              if (response.status !== 429) break;
              window.__OZON_EXPORT__.progress = {
                done: false,
                categoryIndex: c + 1,
                categoryTotal: categories.length,
                currentCategory: category,
                rows: rows.length,
                page: page + 1,
                retry429: attempts,
              };
              await sleep(${RETRY_429_WAIT_MS});
            }

            if (!response.ok) {
              const text = await response.text();
              if (response.status === 400 && text.includes('offset limit exceeded')) break;
              window.__OZON_EXPORT__.progress = {
                done: false,
                stopped: true,
                status: response.status,
                categoryIndex: c + 1,
                categoryTotal: categories.length,
                currentCategory: category,
                rows: rows.length,
                page: page + 1,
                error: text,
              };
              return;
            }

            const data = await response.json();
            const items = Array.isArray(data.items) ? data.items : [];
            totalForCategory = Number(data.totals || 0) || totalForCategory;
            if (items.length === 0) break;

            for (const item of items) {
              const key = item.sku || item.link || JSON.stringify(item);
              if (seen.has(key)) continue;
              seen.add(key);
              rows.push(item);
              categoryRows += 1;
            }

            pages += 1;
            window.__OZON_EXPORT__.progress = {
              done: false,
              categoryIndex: c + 1,
              categoryTotal: categories.length,
              currentCategory: category,
              rows: rows.length,
              page: page + 1,
              totalForCategory,
            };

            if (items.length < limit) break;
            if (totalForCategory != null && (page + 1) * limit >= totalForCategory) break;
            await sleep(${PER_PAGE_DELAY_MS});
          }

          categoryStats.push({ category, rows: categoryRows, pages, totalForCategory });
          await sleep(${PER_CATEGORY_DELAY_MS});
        }

        window.__OZON_EXPORT__.progress = {
          done: true,
          finishedAt: new Date().toISOString(),
          categoryIndex: categories.length,
          categoryTotal: categories.length,
          rows: rows.length,
        };
      } catch (error) {
        window.__OZON_EXPORT__.progress = {
          done: false,
          crashed: true,
          rows: rows.length,
          message: error && error.message ? error.message : String(error),
        };
      }
    })();

    return {
      started: true,
      categories: categories.length,
      limit,
    };
  })()`;
}

function csvCell(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function formatCsvValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function buildColumns(rows) {
  const first = [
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
  const seen = new Set();
  const columns = [];
  for (const key of first) {
    if (rows.some((row) => Object.prototype.hasOwnProperty.call(row, key))) {
      seen.add(key);
      columns.push(key);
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

function writeCsv(filePath, rows) {
  const columns = buildColumns(rows);
  const lines = [
    columns.map(csvCell).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(formatCsvValue(row[column]))).join(',')),
  ];
  fs.writeFileSync(filePath, `\ufeff${lines.join('\r\n')}`, 'utf8');
}

async function waitForCompletion(target) {
  while (true) {
    const progress = await evalInTarget(target, 'window.__OZON_EXPORT__ ? window.__OZON_EXPORT__.progress : null');
    if (!progress) throw new Error('Browser export task not found in page context');
    const prefix = progress.done ? 'completed' : progress.stopped ? 'stopped' : progress.crashed ? 'crashed' : 'running';
    console.error(`[${prefix}] category ${progress.categoryIndex || 0}/${progress.categoryTotal || 0}, rows ${progress.rows || 0}${progress.currentCategory ? `, current ${progress.currentCategory}` : ''}${progress.page ? `, page ${progress.page}` : ''}${progress.retry429 ? `, retry429 ${progress.retry429}` : ''}`);

    if (progress.done) return progress;
    if (progress.stopped || progress.crashed) {
      throw new Error(progress.error || progress.message || `Browser task stopped with status ${progress.status || 'unknown'}`);
    }
    await sleep(POLL_MS);
  }
}

async function exportRows(target) {
  const progress = await evalInTarget(target, 'window.__OZON_EXPORT__ ? window.__OZON_EXPORT__.progress : null');
  if (!progress || !Number.isFinite(progress.rows)) throw new Error('Cannot determine exported row count');

  const rows = [];
  for (let start = 0; start < progress.rows; start += CHUNK_SIZE) {
    const end = Math.min(start + CHUNK_SIZE, progress.rows);
    const chunk = await evalInTarget(target, `window.__OZON_EXPORT__.rows.slice(${start}, ${end})`);
    if (!Array.isArray(chunk)) throw new Error(`Invalid chunk returned for rows ${start}-${end}`);
    rows.push(...chunk);
    console.error(`Pulled ${rows.length}/${progress.rows} rows`);
  }
  return rows;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  startProxy();
  await sleep(2000);

  const target = args.target || await findOrCreateTarget(args.pageUrl);
  const pageInfo = await evalInTarget(target, '({title: document.title, url: location.href, ready: document.readyState})');
  console.error(`Using target ${target}: ${pageInfo.title} ${pageInfo.url}`);

  const startResult = await evalInTarget(target, buildTaskScript());
  console.error(`Started browser task for ${startResult.categories} categories, limit ${startResult.limit}`);

  await waitForCompletion(target);
  const rows = await exportRows(target);

  const jsonPath = path.resolve(args.outputJson);
  const csvPath = path.resolve(args.outputCsv);
  fs.writeFileSync(jsonPath, JSON.stringify(rows, null, 2), 'utf8');
  writeCsv(csvPath, rows);

  console.error(`Saved ${rows.length} rows to ${jsonPath}`);
  console.error(`Saved CSV table to ${csvPath}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
