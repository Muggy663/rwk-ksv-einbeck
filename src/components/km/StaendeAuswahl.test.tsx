import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { StaendeAuswahl } from './StaendeAuswahl';

describe('StaendeAuswahl', () => {
  const html = (value: number[]) => renderToStaticMarkup(createElement(StaendeAuswahl, { value, onChange: () => {} }));
  // Das Häkchen "101 und 102 dazu" gehört zur Bereichswahl und ist kein Stand
  const standBoxen = (h: string) => (h.match(/<input type="checkbox"/g) || []).length - 1;
  const angehakt = (h: string) => (h.match(/<input type="checkbox"[^>]*checked/g) || []).length;

  it('zeigt Stand 1 bis 15 und 101/102, angehakt sind nur die gewählten', () => {
    const h = html([4, 5, 6, 7, 8, 9]);
    expect(standBoxen(h)).toBe(17);
    expect(angehakt(h)).toBe(6);
    expect(h).toContain('Stände (6): 4-9');
  });
  it('hat die Option "101 und 102 dazu" für Bereiche', () => {
    const h = html([4, 5, 6, 7, 8, 9, 101, 102]);
    expect(h).toContain('101 und 102 dazu');
    expect(h).toContain('Stände (8): 4-9, 101, 102');
    expect(angehakt(h)).toBe(8);
  });
  it('bietet auch einen älteren Stand 16 an, wenn er gewählt war', () => {
    expect(standBoxen(html([1, 16]))).toBe(18);
  });
});
