import { describe, it, expect } from 'vitest';
import {
  entferneDuplikate,
  entferneErfolgreiche,
  klassifiziereAntwort,
  sendeMitBegrenzung,
} from './meldungen-senden';

const e = (s: string, d: string) => ({ schuetzeId: s, disziplinId: d });

describe('meldungen-senden', () => {
  it('entfernt Duplikate und behält die erste Fundstelle', () => {
    const r = entferneDuplikate([e('a', '1'), e('a', '1'), e('a', '2'), e('b', '1')]);
    expect(r.eindeutig).toHaveLength(3);
    expect(r.entfernt).toBe(1);
  });

  it('klassifiziert Antworten', () => {
    expect(klassifiziereAntwort(200, { success: true }).status).toBe('ok');
    expect(klassifiziereAntwort(409, { duplicate: true }).status).toBe('duplikat');
    expect(klassifiziereAntwort(403, { error: 'Meldeschluss' })).toEqual({ status: 'rechte', grund: 'Meldeschluss' });
    expect(klassifiziereAntwort(422, {}).status).toBe('fehler');
    expect(klassifiziereAntwort(500, null).status).toBe('fehler');
  });

  it('begrenzt die Parallelität auf 3 und behält die Reihenfolge', async () => {
    let aktiv = 0;
    let maximal = 0;
    const liste = Array.from({ length: 10 }, (_, i) => e('s' + i, 'd'));
    const res = await sendeMitBegrenzung(liste, async (x) => {
      aktiv++;
      maximal = Math.max(maximal, aktiv);
      await new Promise((r) => setTimeout(r, 5));
      aktiv--;
      return { status: x.schuetzeId === 's3' ? 409 : 200, body: { success: true } };
    });
    expect(maximal).toBeLessThanOrEqual(3);
    expect(res.map((r) => r.eintrag.schuetzeId)).toEqual(liste.map((x) => x.schuetzeId));
    expect(res[3].status).toBe('duplikat');
  });

  it('macht aus Ausnahmen einen Fehler und entfernt nur erfolgreiche Einträge', async () => {
    const liste = [e('a', '1'), e('b', '1'), e('c', '1')];
    const res = await sendeMitBegrenzung(liste, async (x) => {
      if (x.schuetzeId === 'b') throw new Error('Zeitlimit');
      return { status: x.schuetzeId === 'c' ? 403 : 200, body: { success: true } };
    });
    expect(res[1]).toMatchObject({ status: 'fehler', grund: 'Zeitlimit' });
    expect(res[2].status).toBe('rechte');
    expect(entferneErfolgreiche(liste, res)).toEqual([e('b', '1'), e('c', '1')]);
  });
});
