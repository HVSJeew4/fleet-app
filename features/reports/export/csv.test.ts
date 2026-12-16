import { describe, expect, it } from 'vitest';

import { escapeFormula, formatRomeStamp, type Cell } from './cells';
import { writeCsv } from './csv';

/** Change 009-list-reports-export / T3. Spec FR-11, AC-7, EC-2, EC-3. */

const s = (v: string): Cell => ({ t: 's', v });
const n = (v: number): Cell => ({ t: 'n', v });

describe('writeCsv', () => {
  it('starts with a BOM and ends every line with CRLF', () => {
    const out = writeCsv([[s('a'), s('b')], [n(1), n(2)]]);
    expect(out.startsWith('﻿')).toBe(true);
    expect(out.slice(1)).toBe('a,b\r\n1,2\r\n');
  });

  it('quotes fields with commas, quotes or line breaks, doubling quotes', () => {
    const out = writeCsv([[s('Brescia, IT'), s('He said "stop"'), s('two\nlines'), s('plain')]]);
    expect(out.slice(1)).toBe('"Brescia, IT","He said ""stop""","two\nlines",plain\r\n');
  });

  it('writes numbers plainly, dates as dates, timestamps in Rome, null as empty', () => {
    const out = writeCsv([
      [n(1234.5), n(-12), { t: 'd', v: '2026-03-01' }, { t: 'dt', v: '2026-07-01T22:30:00Z' }, null],
    ]);
    // 22:30 UTC in July is 00:30 the next day in Rome (UTC+2).
    expect(out.slice(1)).toBe('1234.5,-12,2026-03-01,2026-07-02 00:30,\r\n');
  });

  it.each(['=SUM(A1)', '+1', '-1+1', '@cmd', '\tx', '\rx'])('neutralises a formula: %j', (text) => {
    const out = writeCsv([[s(text)]]).slice(1);
    expect(out.startsWith('"\'') || out.startsWith("'")).toBe(true);
  });

  it('never prefixes a number, even a negative one', () => {
    expect(writeCsv([[n(-5)]]).slice(1)).toBe('-5\r\n');
  });

  it('keeps text that merely contains = or - in the middle', () => {
    expect(writeCsv([[s('a=b'), s('DEMO-004')]]).slice(1)).toBe('a=b,DEMO-004\r\n');
  });
});

describe('escapeFormula and formatRomeStamp', () => {
  it('prefixes only a leading trigger', () => {
    expect(escapeFormula('=1')).toBe("'=1");
    expect(escapeFormula('1=1')).toBe('1=1');
  });

  it('formats an instant at its Rome wall time, winter and summer', () => {
    expect(formatRomeStamp('2026-01-15T10:05:00Z')).toBe('2026-01-15 11:05');
    expect(formatRomeStamp('2026-07-15T10:05:00Z')).toBe('2026-07-15 12:05');
    expect(formatRomeStamp('not a date')).toBe('');
  });
});
