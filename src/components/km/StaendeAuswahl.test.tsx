import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { StaendeAuswahl } from './StaendeAuswahl';

describe('StaendeAuswahl', () => {
  const html = (value: number[]) => renderToStaticMarkup(createElement(StaendeAuswahl, { value, onChange: () => {} }));
  it('zeigt Stand 1 bis 15 und 101/102, angehakt sind nur die gewählten', () => {
    const h = html([4, 5, 6, 7, 8, 9]);
    expect((h.match(/type="checkbox"/g) || []).length).toBe(17);
    expect((h.match(/type="checkbox"[^>]*checked/g) || []).length).toBe(6);
    expect(h).toContain('Stände (6): 4-9');
  });
  it('bietet auch einen älteren Stand 16 an, wenn er gewählt war', () => {
    expect((html([1, 16]).match(/type="checkbox"/g) || []).length).toBe(18);
  });
});
