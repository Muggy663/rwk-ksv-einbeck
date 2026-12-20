import { describe, it, expect } from 'vitest';
import { kmErgebnisseAbgeschaltet, david21Abgeschaltet } from './abgeschaltet';
import { POST as ergebnisse } from '@/app/api/km/ergebnisse-save/route';
import { POST as batch } from '@/app/api/km/ergebnisse-batch-import/route';
import { POST as ocr } from '@/app/api/km/ergebnisse-ocr-import/route';
import { POST as d21Import } from '@/app/api/km/david21-import/route';
import { POST as d21Export } from '@/app/api/km/david21-export/route';

const KM_TEXT = 'Das Eintragen und Importieren von KM-Ergebnissen ist abgeschaltet. Das Ergebnis der Vereinsmeisterschaft (VM) trägst du beim Melden ein.';

describe('abgeschaltete KM-Ergebnisse und David21', () => {
  it('Helfer antworten mit 410 und dem vereinbarten Text', async () => {
    const a = kmErgebnisseAbgeschaltet();
    expect(a.status).toBe(410);
    expect(await a.json()).toEqual({ success: false, error: KM_TEXT });
    const b = david21Abgeschaltet();
    expect(b.status).toBe(410);
    expect(await b.json()).toEqual({ success: false, error: 'David21 ist abgeschaltet.' });
  });

  it('die Routen geben nur diese Antworten zurück', async () => {
    for (const handler of [ergebnisse, batch, ocr]) {
      const r = await handler();
      expect(r.status).toBe(410);
      expect((await r.json()).error).toBe(KM_TEXT);
    }
    for (const handler of [d21Import, d21Export]) {
      const r = await handler();
      expect(r.status).toBe(410);
      expect((await r.json()).error).toBe('David21 ist abgeschaltet.');
    }
  });
});