#!/usr/bin/env node
'use strict';

const fs = require('fs');

const xml = fs.readFileSync('xlsx_unpacked/xl/worksheets/sheet1.xml', 'utf8');

function decodeXml(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function columnIndex(ref) {
  const letters = ref.replace(/[0-9]/g, '');
  let value = 0;
  for (const char of letters) value = value * 26 + char.charCodeAt(0) - 64;
  return value - 1;
}

const rows = [];
for (const rowMatch of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
  const rowNumber = Number(rowMatch[1]);
  const cells = [];
  for (const cellMatch of rowMatch[2].matchAll(/<c[^>]*r="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/c>/g)) {
    const idx = columnIndex(cellMatch[1]);
    const textMatch = cellMatch[2].match(/<t[^>]*>([\s\S]*?)<\/t>/);
    cells[idx] = textMatch ? decodeXml(textMatch[1]) : '';
  }
  rows.push({ rowNumber, cells });
}

const fields = rows
  .filter((row) => row.rowNumber >= 5 && row.cells[0])
  .map((row) => ({
    name: row.cells[0] || '',
    type: row.cells[1] || '',
    length: row.cells[2] || '',
    precision: row.cells[3] || '',
    scale: row.cells[4] || '',
    nullable: row.cells[5] || '',
    defaultValue: row.cells[6] || '',
    description: row.cells[7] || '',
  }));

console.log(JSON.stringify(fields, null, 2));
