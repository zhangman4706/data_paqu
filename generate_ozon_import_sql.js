#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const TABLE = 'kj_ozon_analytics';
const DEFAULT_INPUT_DIR = 'ozon_category_tables';
const DEFAULT_OUTPUT_SQL = 'ozon_category_tables/import_kj_ozon_analytics.sql';
const DEFAULT_SUMMARY = 'ozon_category_tables/import_summary.json';
const BATCH_SIZE = 300;

const DB_COLUMNS = [
  'created_at',
  'updated_at',
  'sku_no',
  'name',
  'photo',
  'brand',
  'category1',
  'category2',
  'category3',
  'gmvSum',
  'salesDynamics',
  'soldCount',
  'minSellerPrice',
  'avgGmv',
  'salesSchema',
  'avgDeliveryDays',
  'sessionCountSearch',
  'sessionCount',
  'convToCartSearch',
  'pdpToCartConversion',
  'drr',
  'nullableCreateDate',
  'variantId',
  'link',
  'volume',
  'convToCart',
  'avgPrice',
  'convToCartPdp',
  'sources',
  'blockedBySeller',
  'blockedAsYourGood',
  'soldSum',
  'stock',
  'fbsStock',
  'fboStock',
  'cbStock',
  'retailStock',
  'sumItemsInStock',
  'daysInStock',
  'accessibility',
  'avgGmvOnAccDays',
  'avgOrdersOnAccDays',
  'sumMissedGmv',
  'qtyViewPdp',
  'skuName',
  'isSuper',
  'sellerId',
  'nullableRedemptionRate',
  'localIndex',
  'daysInPromo',
  'promoRevenueShare',
  'daysWithTrafarets',
  'discount',
  'views',
  'convViewToOrder',
  'sellerName',
  'article',
  'bin',
  'avgDeliveryTime',
  'accessibilityByDays',
  'createDate',
  'buyoutShare',
  'nullableBuyoutShare',
  'advCostShare',
  'fboCommission',
  'fbsCommission',
  'nullableSalesDynamics',
  'type_id',
  'pid_type_id',
  'category_id',
  'nullableStockoutDays',
  'nullableAvgDeliveryTime',
];

const DIRECT_FIELDS = new Set(DB_COLUMNS);
const COLUMN_MAX_LENGTH = {
  sku_no: 50,
  name: 200,
  brand: 200,
  category1: 255,
  category2: 255,
  category3: 255,
  gmvSum: 255,
  salesDynamics: 255,
  soldCount: 255,
  minSellerPrice: 255,
  avgGmv: 255,
  salesSchema: 255,
  avgDeliveryDays: 255,
  sessionCountSearch: 255,
  sessionCount: 255,
  convToCartSearch: 255,
  pdpToCartConversion: 255,
  drr: 255,
  nullableCreateDate: 255,
  variantId: 255,
  link: 255,
  volume: 255,
  convToCart: 255,
  avgPrice: 255,
  convToCartPdp: 255,
  sources: 255,
  blockedBySeller: 255,
  blockedAsYourGood: 255,
  soldSum: 255,
  stock: 255,
  fbsStock: 255,
  fboStock: 255,
  cbStock: 255,
  retailStock: 255,
  sumItemsInStock: 255,
  daysInStock: 255,
  accessibility: 255,
  avgGmvOnAccDays: 255,
  avgOrdersOnAccDays: 255,
  sumMissedGmv: 255,
  qtyViewPdp: 255,
  skuName: 255,
  isSuper: 255,
  sellerId: 255,
  nullableRedemptionRate: 255,
  localIndex: 255,
  daysInPromo: 255,
  promoRevenueShare: 255,
  daysWithTrafarets: 255,
  discount: 255,
  views: 255,
  convViewToOrder: 255,
  sellerName: 255,
  article: 255,
  bin: 255,
  avgDeliveryTime: 255,
  accessibilityByDays: 255,
  createDate: 255,
  buyoutShare: 255,
  nullableBuyoutShare: 255,
  advCostShare: 255,
  fboCommission: 255,
  fbsCommission: 255,
  nullableSalesDynamics: 255,
};

function parseArgs(argv) {
  const args = {
    inputDir: DEFAULT_INPUT_DIR,
    outputSql: DEFAULT_OUTPUT_SQL,
    summary: DEFAULT_SUMMARY,
    batchSize: BATCH_SIZE,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };

    if (arg === '--input-dir') args.inputDir = next();
    else if (arg === '--output') args.outputSql = next();
    else if (arg === '--summary') args.summary = next();
    else if (arg === '--batch-size') args.batchSize = Number(next());
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!Number.isFinite(args.batchSize) || args.batchSize < 1) {
    throw new Error('--batch-size must be a positive number');
  }
  return args;
}

function printHelp() {
  console.log(`Usage:
  node generate_ozon_import_sql.js --input-dir ozon_category_tables --output ozon_category_tables/import_kj_ozon_analytics.sql

The SQL uses INSERT ... ON DUPLICATE KEY UPDATE against kj_ozon_analytics.sku_no.
`);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }

  if (value.length || row.length) {
    row.push(value.replace(/\r$/, ''));
    rows.push(row);
  }

  if (rows.length && rows[0][0] && rows[0][0].charCodeAt(0) === 0xfeff) {
    rows[0][0] = rows[0][0].slice(1);
  }

  return rows;
}

function csvObjects(filePath) {
  const rows = parseCsv(fs.readFileSync(filePath, 'utf8'));
  const header = rows.shift() || [];
  return rows
    .filter((row) => row.some((value) => value !== ''))
    .map((row) => {
      const object = {};
      header.forEach((key, index) => {
        object[key] = row[index] ?? '';
      });
      return object;
    });
}

function sqlIdentifier(value) {
  return `\`${String(value).replace(/`/g, '``')}\``;
}

function fitColumnValue(column, value, summary) {
  if (value == null || value === '') return value;
  const maxLength = COLUMN_MAX_LENGTH[column];
  if (!maxLength) return value;

  const chars = Array.from(String(value));
  if (chars.length <= maxLength) return value;

  summary.truncatedFields[column] = (summary.truncatedFields[column] || 0) + 1;
  return chars.slice(0, maxLength).join('');
}

function sqlString(value) {
  if (value == null || value === '') return 'NULL';
  return `'${String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\0/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x1a/g, '\\Z')
    .replace(/'/g, "''")}'`;
}

function sqlInt(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? String(Math.trunc(number)) : String(fallback);
}

function extractCategoryId(fileName) {
  const match = fileName.match(/^\d+_(\d+)_/);
  return match ? match[1] : '0';
}

function mapRow(row, categoryId, now) {
  const mapped = {};
  for (const column of DB_COLUMNS) mapped[column] = null;

  for (const [key, value] of Object.entries(row)) {
    if (DIRECT_FIELDS.has(key)) mapped[key] = value;
  }

  mapped.created_at = now;
  mapped.updated_at = now;
  mapped.sku_no = row.sku || row.sku_no || '';
  mapped.category_id = categoryId;
  mapped.type_id = 0;
  mapped.pid_type_id = 0;
  mapped.category2 = row.category2 || '';
  mapped.skuName = row.skuName || row.name || '';
  mapped.avgPrice = row.currentOpenPrice || row.avgPrice || '';
  mapped.drr = row.advCostShare || row.drr || '';
  mapped.nullableAvgDeliveryTime = row.nullableAvgDeliveryTime || '';

  return mapped;
}

function rowToSqlValues(mapped, summary) {
  return `(${DB_COLUMNS.map((column) => {
    if (['type_id', 'pid_type_id', 'category_id', 'nullableStockoutDays', 'nullableAvgDeliveryTime'].includes(column)) {
      return mapped[column] == null || mapped[column] === '' ? 'NULL' : sqlInt(mapped[column], 0);
    }
    return sqlString(fitColumnValue(column, mapped[column], summary));
  }).join(', ')})`;
}

function buildInsertSql(rows) {
  const columns = DB_COLUMNS.map(sqlIdentifier).join(', ');
  const updates = DB_COLUMNS
    .filter((column) => !['created_at', 'sku_no'].includes(column))
    .map((column) => `${sqlIdentifier(column)} = VALUES(${sqlIdentifier(column)})`)
    .join(', ');

  return `INSERT INTO ${sqlIdentifier(TABLE)} (${columns}) VALUES\n${rows.join(',\n')}\nON DUPLICATE KEY UPDATE ${updates};`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputDir = path.resolve(args.inputDir);
  const files = fs.readdirSync(inputDir)
    .filter((name) => /^\d+_\d+_.*\.csv$/i.test(name))
    .sort();

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const statements = [
    'SET NAMES utf8mb4;',
    'SET time_zone = "+00:00";',
    'START TRANSACTION;',
  ];
  const summary = {
    generatedAt: now,
    table: TABLE,
    inputDir,
    outputSql: path.resolve(args.outputSql),
    files: [],
    totalRows: 0,
    truncatedFields: {},
  };

  let batch = [];
  for (const fileName of files) {
    const filePath = path.join(inputDir, fileName);
    const categoryId = extractCategoryId(fileName);
    const objects = csvObjects(filePath);
    let validRows = 0;

    for (const object of objects) {
      const mapped = mapRow(object, categoryId, now);
      if (!mapped.sku_no) continue;
      batch.push(rowToSqlValues(mapped, summary));
      validRows += 1;
      summary.totalRows += 1;

      if (batch.length >= args.batchSize) {
        statements.push(buildInsertSql(batch));
        batch = [];
      }
    }

    summary.files.push({ fileName, categoryId, rows: validRows });
  }

  if (batch.length) statements.push(buildInsertSql(batch));
  statements.push('COMMIT;');

  fs.mkdirSync(path.dirname(path.resolve(args.outputSql)), { recursive: true });
  fs.writeFileSync(args.outputSql, `${statements.join('\n\n')}\n`, 'utf8');
  fs.writeFileSync(args.summary, JSON.stringify(summary, null, 2), 'utf8');

  console.log(JSON.stringify({
    outputSql: path.resolve(args.outputSql),
    summary: path.resolve(args.summary),
    files: summary.files.length,
    totalRows: summary.totalRows,
  }, null, 2));
}

main();
