import { describe, it, expect } from 'vitest';
import { parseRingen, formatRingen, pruefeVmRingen } from './vm-ergebnis';

describe('parseRingen', () => {
  it('Komma und Punkt', () => {
    expect(parseRingen('387,5')).toBe(387.5);
    expect(parseRingen('387.5')).toBe(387.5);
    expect(parseRingen(' 387 ')).toBe(387);
    expect(parseRingen(387.5)).toBe(387.5);
  });
  it('mehr als eine Nachkommastelle wird nicht still gerundet, sondern abgelehnt', () => {
    expect(parseRingen('387,54')).toBeNull();
    expect(parseRingen('387,25')).toBeNull();
    expect(parseRingen('387,50')).toBeNull();
  });
  it('ungültig -> null', () => {
    for (const x of ['', 'abc', '-5', '0', '12,3,4', null, undefined, NaN, '1e3', '387,5 Ringe']) expect(parseRingen(x as never)).toBeNull();
  });
});

describe('formatRingen', () => {
  it('deutsche Anzeige', () => {
    expect(formatRingen(387)).toBe('387');
    expect(formatRingen(387.5)).toBe('387,5');
    expect(formatRingen(null)).toBe('');
  });
});

describe('pruefeVmRingen', () => {
  it('Obergrenze nach Schusszahl', () => {
    expect(pruefeVmRingen(300, 30)).toBeNull();
    expect(pruefeVmRingen(330, 30)).toMatch(/nicht möglich/);
    expect(pruefeVmRingen(600, null)).toBeNull();
  });
});
