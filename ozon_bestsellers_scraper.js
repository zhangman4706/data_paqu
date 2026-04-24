#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const API_URL = 'https://data.ozon.ru/p-api/exa-auth/analytics_what_to_sell/what_to_sell';

const DEFAULT_CATEGORIES = [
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
  'photo',
  'name',
  'link',
  'brand',
  'category1',
  'category3',
  'volume',
  'sessionCount',
  'soldCount',
  'salesDynamics',
  'gmvSum',
  'avgGmv',
  'accessibility',
  'avgGmvOnAccDays',
  'avgOrdersOnAccDays',
  'sumMissedGmv',
  'avgDeliveryDays',
  'pdpToCartConversion',
  'salesSchema',
  'createDate',
  'sessionCountSearch',
  'convToCartSearch',
  'buyoutShare',
  'advCostShare',
  'fboCommission',
  'fbsCommission',
  'minSellerPrice',
  'nullableSalesDynamics',
  'nullableBuyoutShare',
  'nullableCreateDate',
  'sku',
  'nullableStockoutDays',
  'fboCommissionAbsolute',
  'fbsCommissionAbsolute',
  'fboNetAmount',
  'fbsNetAmount',
  'fboNetRate',
  'fbsNetRate',
  'currentOpenPrice',
];

const FIELD_ALIASES = {
  photo: ['photo', 'image', 'imageUrl', 'cover', 'picture', 'pictureUrl', 'media.photo'],
  name: ['name', 'title', 'productName', 'skuName'],
  link: ['link', 'url', 'productUrl'],
  brand: ['brand', 'brandName'],
  category1: ['category1', 'categoryL1', 'categoryName1', 'category_1', 'category.first', 'categories.0.name'],
  category3: ['category3', 'categoryL3', 'categoryName3', 'category_3', 'category.third', 'categories.2.name'],
  volume: ['volume'],
  sessionCount: ['sessionCount', 'session_count'],
  soldCount: ['soldCount', 'sold_count', 'ordersCount', 'orders_count'],
  salesDynamics: ['salesDynamics', 'sales_dynamics'],
  gmvSum: ['gmvSum', 'gmv_sum', 'sumGmv', 'sum_gmv'],
  avgGmv: ['avgGmv', 'avg_gmv'],
  accessibility: ['accessibility'],
  avgGmvOnAccDays: ['avgGmvOnAccDays', 'avg_gmv_on_acc_days'],
  avgOrdersOnAccDays: ['avgOrdersOnAccDays', 'avg_orders_on_acc_days'],
  sumMissedGmv: ['sumMissedGmv', 'sum_missed_gmv'],
  avgDeliveryDays: ['avgDeliveryDays', 'avg_delivery_days'],
  pdpToCartConversion: ['pdpToCartConversion', 'pdp_to_cart_conversion'],
  salesSchema: ['salesSchema', 'sales_schema'],
  createDate: ['createDate', 'create_date'],
  sessionCountSearch: ['sessionCountSearch', 'session_count_search'],
  convToCartSearch: ['convToCartSearch', 'conv_to_cart_search'],
  buyoutShare: ['buyoutShare', 'buyout_share'],
  advCostShare: ['advCostShare', 'adv_cost_share'],
  fboCommission: ['fboCommission', 'fbo_commission'],
  fbsCommission: ['fbsCommission', 'fbs_commission'],
  minSellerPrice: ['minSellerPrice', 'min_seller_price'],
  nullableSalesDynamics: ['nullableSalesDynamics', 'nullable_sales_dynamics'],
  nullableBuyoutShare: ['nullableBuyoutShare', 'nullable_buyout_share'],
  nullableCreateDate: ['nullableCreateDate', 'nullable_create_date'],
  sku: ['sku', 'skuId', 'sku_id', 'productId', 'product_id'],
  nullableStockoutDays: ['nullableStockoutDays', 'nullable_stockout_days'],
  fboCommissionAbsolute: ['fboCommissionAbsolute', 'fbo_commission_absolute'],
  fbsCommissionAbsolute: ['fbsCommissionAbsolute', 'fbs_commission_absolute'],
  fboNetAmount: ['fboNetAmount', 'fbo_net_amount'],
  fbsNetAmount: ['fbsNetAmount', 'fbs_net_amount'],
  fboNetRate: ['fboNetRate', 'fbo_net_rate'],
  fbsNetRate: ['fbsNetRate', 'fbs_net_rate'],
  currentOpenPrice: ['currentOpenPrice', 'current_open_price', 'openPrice', 'price'],
};

function parseArgs(argv) {
  const args = {
    limit: 50,
    offset: 0,
    maxPages: Infinity,
    maxItems: Infinity,
    output: 'ozon_bestsellers.json',
    csv: null,
    sortAttribute: 'sum_gmv',
    sortOrder: 'desc',
    keepRaw: false,
    debugResponse: null,
    categories: DEFAULT_CATEGORIES,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };

    if (arg === '--cookie') args.cookie = next();
    else if (arg === '--cookie-file') args.cookieFile = next();
    else if (arg === '--output' || arg === '-o') args.output = next();
    else if (arg === '--limit') args.limit = Number(next());
    else if (arg === '--offset') args.offset = Number(next());
    else if (arg === '--max-pages') args.maxPages = Number(next());
    else if (arg === '--max-items') args.maxItems = Number(next());
    else if (arg === '--csv') args.csv = next();
    else if (arg === '--sort') args.sortAttribute = next();
    else if (arg === '--sort-order') args.sortOrder = next();
    else if (arg === '--categories') args.categories = splitCsv(next());
    else if (arg === '--brand-ids') args.brandIds = splitCsv(next());
    else if (arg === '--payload') args.payloadFile = next();
    else if (arg === '--keep-raw') args.keepRaw = true;
    else if (arg === '--debug-response') args.debugResponse = next();
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!Number.isFinite(args.limit) || args.limit <= 0) throw new Error('--limit must be a positive number');
  if (!Number.isFinite(args.offset) || args.offset < 0) throw new Error('--offset must be zero or greater');
  if (!Number.isFinite(args.maxPages) && args.maxPages !== Infinity) throw new Error('--max-pages must be a number');
  if (!Number.isFinite(args.maxItems) && args.maxItems !== Infinity) throw new Error('--max-items must be a number');
  return args;
}

function splitCsv(value) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

function printHelp() {
  console.log(`Usage:
  node ozon_bestsellers_scraper.js --cookie-file .cookie.txt --output ozon_bestsellers.json
  $env:OZON_COOKIE='name=value; ...'; node ozon_bestsellers_scraper.js

Options:
  --cookie VALUE        Cookie header value. Prefer OZON_COOKIE or --cookie-file.
  --cookie-file PATH    File containing the Cookie header value.
  --output, -o PATH     Output JSON file. Default: ozon_bestsellers.json
  --limit N             Page size. Default: 50
  --offset N            Start offset. Default: 0
  --max-pages N         Stop after N pages. Default: no fixed page limit
  --max-items N         Stop after N rows. Example: --max-items 1000
  --csv PATH            Also save a spreadsheet-friendly CSV file
  --sort FIELD          Ozon sort attribute. Default: sum_gmv
  --sort-order ORDER    asc or desc. Default: desc
  --categories CSV      Comma-separated category ids. Default: categories from the captured request
  --brand-ids CSV       Optional comma-separated brand ids
  --payload PATH        JSON file with a full base request body; offset/limit are still paginated
  --keep-raw            Include the original API row under _raw
  --debug-response PATH Save the first raw API response for field inspection
`);
}

function loadCookie(args) {
  if (args.cookie) return args.cookie.trim();
  if (args.cookieFile) return fs.readFileSync(args.cookieFile, 'utf8').trim();
  if (process.env.OZON_COOKIE) return process.env.OZON_COOKIE.trim();
  throw new Error('Missing cookie. Set OZON_COOKIE or pass --cookie-file.');
}

function buildBasePayload(args) {
  if (args.payloadFile) {
    const body = JSON.parse(fs.readFileSync(args.payloadFile, 'utf8'));
    return body;
  }

  return {
    filter: {
      categories: args.categories,
      brandIds: args.brandIds || [],
    },
    limit: String(args.limit),
    offset: String(args.offset),
    sort: {
      attribute: args.sortAttribute,
      order: args.sortOrder,
    },
  };
}

async function requestPage(cookie, payload, attempt = 1) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'content-type': 'application/json',
      cookie,
      origin: 'https://data.ozon.ru',
      referer: 'https://data.ozon.ru/app/bestsellers',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
      'x-o3-app-name': 'exa-ui',
      'x-o3-app-version': 'release/EXAE-1782',
      'x-o3-language': 'zh-Hans',
    },
    body: JSON.stringify(payload),
  });

  const text = await response.text();
  if (!response.ok) {
    if (attempt <= 3 && [429, 500, 502, 503, 504].includes(response.status)) {
      await sleep(1000 * attempt);
      return requestPage(cookie, payload, attempt + 1);
    }
    throw new Error(`Ozon API returned ${response.status}: ${text.slice(0, 1000)}`);
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Ozon API did not return JSON: ${text.slice(0, 1000)}`);
  }
}

function extractRows(response) {
  const candidates = [
    response?.items,
    response?.rows,
    response?.data,
    response?.data?.items,
    response?.data?.rows,
    response?.result,
    response?.result?.items,
    response?.result?.rows,
    response?.table?.items,
    response?.table?.rows,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  const deep = findFirstArrayOfObjects(response);
  if (deep) return deep;
  throw new Error('Cannot find rows in API response. Use --debug-response to inspect the raw shape.');
}

function findFirstArrayOfObjects(value, depth = 0) {
  if (depth > 5 || value == null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    return value.some((item) => item && typeof item === 'object' && !Array.isArray(item)) ? value : null;
  }
  for (const key of Object.keys(value)) {
    const found = findFirstArrayOfObjects(value[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function extractTotal(response) {
  const values = [
    response?.total,
    response?.totalCount,
    response?.count,
    response?.data?.total,
    response?.data?.totalCount,
    response?.result?.total,
    response?.result?.totalCount,
  ];
  return values.find((value) => Number.isFinite(Number(value)));
}

function normalizeRow(row, keepRaw) {
  const out = {};
  const knownTopLevelAliases = new Set(
    Object.values(FIELD_ALIASES).flat().filter((alias) => !alias.includes('.')),
  );

  for (const field of OUTPUT_FIELDS) {
    const value = readAliases(row, FIELD_ALIASES[field] || [field]);
    if (value !== undefined) out[field] = value;
  }

  if (!out.link && out.sku) out.link = `https://www.ozon.ru/product/${out.sku}`;
  if (!out.sku && out.link) {
    const match = String(out.link).match(/\/product\/(?:[^/]+-)?(\d+)/);
    if (match) out.sku = match[1];
  }

  for (const [key, value] of Object.entries(row)) {
    if (knownTopLevelAliases.has(key) || value === undefined) continue;
    const normalizedKey = toCamelCase(key);
    if (!(normalizedKey in out)) out[normalizedKey] = value;
  }

  if (keepRaw) out._raw = row;
  return out;
}

function toCamelCase(value) {
  return value.replace(/[_-]([a-zA-Z0-9])/g, (_, char) => char.toUpperCase());
}

function readAliases(row, aliases) {
  for (const alias of aliases) {
    const value = readPath(row, alias);
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function readPath(source, dottedPath) {
  const parts = dottedPath.split('.');
  let current = source;
  for (const part of parts) {
    if (current == null) return undefined;
    if (Array.isArray(current) && /^\d+$/.test(part)) current = current[Number(part)];
    else current = current[part];
  }
  return current;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTableColumns(rows) {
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
      if (key === '_raw' || seen.has(key)) continue;
      seen.add(key);
      columns.push(key);
    }
  }
  return columns;
}

function writeCsv(filePath, rows) {
  const columns = getTableColumns(rows);
  const lines = [
    columns.map(csvCell).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(formatCsvValue(row[column]))).join(',')),
  ];
  fs.writeFileSync(filePath, `\ufeff${lines.join('\r\n')}`, 'utf8');
}

function formatCsvValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function csvCell(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cookie = loadCookie(args);
  const basePayload = buildBasePayload(args);
  const allRows = [];
  let offset = args.offset;
  let page = 0;
  let total = null;

  while (page < args.maxPages) {
    const payload = {
      ...basePayload,
      limit: String(args.limit),
      offset: String(offset),
    };

    const response = await requestPage(cookie, payload);
    if (page === 0 && args.debugResponse) {
      fs.writeFileSync(args.debugResponse, JSON.stringify(response, null, 2), 'utf8');
    }

    const rows = extractRows(response);
    total = total ?? extractTotal(response);
    if (rows.length === 0) break;

    for (const row of rows) {
      if (allRows.length >= args.maxItems) break;
      allRows.push(normalizeRow(row, args.keepRaw));
    }

    console.error(`Fetched page ${page + 1}: ${rows.length} rows, total collected ${allRows.length}`);

    offset += args.limit;
    page += 1;

    if (allRows.length >= args.maxItems) break;
    if (total != null && allRows.length >= Number(total)) break;
    if (rows.length < args.limit) break;
    await sleep(300);
  }

  const outputPath = path.resolve(args.output);
  fs.writeFileSync(outputPath, JSON.stringify(allRows, null, 2), 'utf8');
  console.error(`Saved ${allRows.length} rows to ${outputPath}`);

  if (args.csv) {
    const csvPath = path.resolve(args.csv);
    writeCsv(csvPath, allRows);
    console.error(`Saved table CSV to ${csvPath}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
