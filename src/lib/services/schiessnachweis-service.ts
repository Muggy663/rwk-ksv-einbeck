import { SchießEintrag, SchießStatistik } from '@/types/schiessnachweis';
import { logError, logDebug, logWarn } from '@/lib/utils/secure-logger';
import { mitZeitlimit, mitWiederholung, istWiederholbar } from '@/lib/utils/retry';
import { ladeAusstehende, merkeAusstehend, entferneAusstehend, ausAblage } from '@/lib/schiessnachweis/ausstehend';
import { leseErgebnis, schreibeErgebnis, vergleichswert, proSchuss, runde1, zahlDe, bereinigeSerien } from '@/lib/schiessnachweis/ergebnis';
import { datumAusDeutsch, tagSchluessel, anzahlSchiesstage } from '@/lib/schiessnachweis/datum';

/** Ergebnis eines Imports (für eine verständliche Meldung) */
export interface ImportErgebnis {
  neu: number;
  doppelt: number;
  fehlerhaft: string[];
}

/** Zeitlimit für eine Schreibbestätigung des Servers. Danach bleibt der Eintrag im Postausgang. */
const SCHREIB_ZEITLIMIT_MS = 20000;

/** Ergebnis von Speichern/Ändern: übertragen = vom Server bestätigt, sonst auf dem Gerät gesichert. */
export interface SpeicherErgebnis {
  eintrag: SchießEintrag;
  uebertragen: boolean;
}

// Je Nutzer nur einmal pro Seitenaufruf auf Migration prüfen (sparte bisher bei jedem Speichern eine Serverabfrage nicht)
const migrationGeprueft = new Set<string>();
// Gleichzeitige Ladevorgänge (Startseite lädt Statistik und letzte Einträge) teilen sich eine Abfrage
let laufendesLaden: { uid: string; promise: Promise<SchießEintrag[]> } | null = null;
let onlineBeobachter = false;
let nachreichenLaeuft = false;

export class SchießnachweisService {
  private static convertToDate(value: any, fallback?: Date): Date {
    if (value && typeof value === 'object' && value.seconds) {
      return new Date(value.seconds * 1000);
    } else if (value && value.toDate) {
      return value.toDate();
    } else {
      const date = new Date(value || fallback);
      return isNaN(date.getTime()) ? (fallback || new Date()) : date;
    }
  }

  // Wartet auf die Auth-Initialisierung und liefert die aktuelle User-ID (oder null).
  // null = sicher nicht angemeldet. Dauert die Prüfung zu lange (schwaches Netz), wird ein Fehler
  // geworfen, damit die Seite nicht fälschlich "nicht angemeldet" bzw. "keine Einträge" zeigt.
  private static async waitForUid(timeoutMs = 15000): Promise<string | null> {
    const { auth } = await import('@/lib/firebase/config');
    if (auth.currentUser) return auth.currentUser.uid;
    const user = await new Promise<{ uid: string } | null>((resolve, reject) => {
      const timeout = setTimeout(() => {
        unsubscribe();
        reject(Object.assign(new Error('Die Anmeldung konnte nicht geprüft werden (Zeitüberschreitung). Bitte Verbindung prüfen und erneut versuchen.'), { code: 'auth-timeout' }));
      }, timeoutMs);
      const unsubscribe = auth.onAuthStateChanged((u) => {
        clearTimeout(timeout);
        unsubscribe();
        resolve(u);
      });
    });
    return user?.uid ?? null;
  }

  // Entfernt undefined-Werte (Firestore erlaubt kein undefined).
  private static clean(eintrag: any): any {
    const c: any = {};
    // Leere Schussfelder/Serien nicht speichern; [] bleibt [] (= "alle Serien entfernt")
    if (Array.isArray(eintrag?.serien) && eintrag.serien.length > 0) {
      eintrag = { ...eintrag, serien: bereinigeSerien(eintrag.serien) ?? [] };
    }
    Object.entries(eintrag).forEach(([key, value]) => {
      // "ausstehend" ist nur eine Anzeige auf diesem Gerät und gehört nicht in die Datenbank/den Export
      if (value !== undefined && key !== 'ausstehend') c[key] = value;
    });
    return c;
  }

  // Rohdaten (Firestore) → SchießEintrag mit echten Date-Objekten.
  private static fromRaw(raw: any): SchießEintrag {
    const datum = this.convertToDate(raw.datum);
    const createdAt = this.convertToDate(raw.createdAt, datum);
    // Ergebnis in eine einheitliche Form bringen (in der Datenbank liegen mehrere Varianten, siehe ergebnis.ts)
    const w = leseErgebnis(raw);
    const felder = schreibeErgebnis(w);
    return {
      ...raw,
      datum,
      createdAt,
      ergebnis: felder.ergebnis,
      ergebnisGanzeRinge: felder.ergebnisGanzeRinge,
      ergebnisZehntel: felder.ergebnisZehntel ?? undefined,
      schussAnzahl: typeof raw.schussAnzahl === 'number' ? raw.schussAnzahl : Number(raw.schussAnzahl) || 0,
    } as SchießEintrag;
  }


  /**
   * Migriert bei Bedarf das alte Datenmodell (alle Einträge in EINEM Dokument
   * schiessnachweis_data/{uid} als Array 'einträge') in das neue Modell
   * (ein Dokument pro Eintrag in der Subcollection .../eintraege/{id}).
   *
   * Grund: Ein einzelnes Dokument ist auf 1 MB begrenzt – bei vielen Einträgen
   * würde das Speichern irgendwann fehlschlagen. Einzeldokumente skalieren
   * unbegrenzt. Die Migration läuft automatisch beim ersten Zugriff pro Nutzer,
   * genau einmal (danach ist das Array geleert und ein Flag gesetzt), und
   * verliert keine Daten.
   */
  private static async migrateIfNeeded(uid: string): Promise<void> {
    const { db } = await import('@/lib/firebase/config');
    const { doc, getDocFromServer, collection, writeBatch } = await import('firebase/firestore');

    if (migrationGeprueft.has(uid)) return;
    const parentRef = doc(db, 'schiessnachweis_data', uid);
    const parentSnap = await mitWiederholung(() => getDocFromServer(parentRef), { zeitlimitMs: 15000 });
    if (!parentSnap.exists()) { migrationGeprueft.add(uid); return; } // Nichts Altes vorhanden.

    const data = parentSnap.data() as any;
    const legacy = Array.isArray(data?.einträge) ? data.einträge : [];
    if (data?.migratedToSubcollection === true || legacy.length === 0) {
      migrationGeprueft.add(uid);
      return; // Bereits migriert oder nichts zu migrieren.
    }

    logDebug(`🔄 Migriere ${legacy.length} Schießnachweis-Einträge in Einzeldokumente …`);
    const subRef = collection(db, 'schiessnachweis_data', uid, 'eintraege');

    // In Firestore-Batches (max. 500 Operationen) schreiben.
    // WICHTIG für Idempotenz: Als Dokument-ID wird die vorhandene eintrag.id
    // verwendet. Fehlt sie ausnahmsweise, wird eine DETERMINISTISCHE Ersatz-ID
    // aus der Array-Position gebildet (nicht Zufall) – so schreibt ein
    // Wiederholungslauf (nach Abbruch oder parallel auf zwei Geräten) dasselbe
    // Dokument erneut, statt ein Duplikat anzulegen.
    for (let i = 0; i < legacy.length; i += 450) {
      const batch = writeBatch(db);
      legacy.slice(i, i + 450).forEach((eintrag: any, offset: number) => {
        const index = i + offset;
        const id = (eintrag && eintrag.id) ? String(eintrag.id) : `legacy_${index}`;
        batch.set(doc(subRef, id), this.clean({ ...eintrag, id }));
      });
      await batch.commit();
    }

    // Legacy-Array leeren und Migration markieren (Daten bleiben als Einzeldocs erhalten).
    const finalBatch = writeBatch(db);
    finalBatch.set(parentRef, { einträge: [], migratedToSubcollection: true, migratedAt: new Date() }, { merge: true });
    await finalBatch.commit();
    migrationGeprueft.add(uid);
    logDebug('✅ Migration abgeschlossen.');
  }

  static async getEinträge(): Promise<SchießEintrag[]> {
    if (typeof window === 'undefined') return [];
    const uid = await this.waitForUid();
    if (!uid) {
      logDebug('⚠️ Benutzer nicht angemeldet - keine Daten verfügbar');
      return [];
    }
    this.beobachteVerbindung();
    if (laufendesLaden?.uid === uid) return laufendesLaden.promise.then(l => [...l]);
    const promise = this.ladeEinträge(uid);
    laufendesLaden = { uid, promise };
    promise.then(
      // kurz geteilt lassen, damit direkt folgende Aufrufe (zweite Karte) nicht erneut laden
      () => setTimeout(() => { if (laufendesLaden?.promise === promise) laufendesLaden = null; }, 1500),
      // Fehler sofort freigeben, damit "Erneut versuchen" wirklich neu lädt
      () => { if (laufendesLaden?.promise === promise) laufendesLaden = null; }
    );
    return promise.then(l => [...l]);
  }

  /** Noch nicht übertragene Einträge dieses Geräts (für Hinweise in der Oberfläche). */
  static async anzahlAusstehend(): Promise<number> {
    const uid = await this.waitForUid().catch(() => null);
    return uid ? ladeAusstehende(uid).length : 0;
  }

  /**
   * Reicht gesicherte Einträge nach. Gleiche ID bei jedem Versuch, daher keine Doppel.
   * Rückgabe: Anzahl jetzt übertragener Einträge. Wirft nicht.
   */
  static async uebertrageAusstehende(): Promise<number> {
    if (nachreichenLaeuft) return 0;
    nachreichenLaeuft = true;
    let uebertragen = 0;
    try {
      const uid = await this.waitForUid();
      if (!uid) return 0;
      const liste = ladeAusstehende(uid);
      if (liste.length === 0) return 0;
      for (const e of liste) {
        try {
          const ok = await this.sendeAusstehenden(uid, e.id, e.art, e.daten);
          // nur entfernen, wenn seit dem Lesen nichts dazukam (sonst ginge eine neue Änderung verloren)
          entferneAusstehend(uid, e.id, undefined, e.gesichertAm);
          if (ok) uebertragen++;
        } catch (fehler) {
          if (istWiederholbar(fehler)) {
            // Netz/Zeitlimit: später alles erneut versuchen
            logWarn('Schießnachweis: Nachreichen später erneut', fehler instanceof Error ? fehler.message : String(fehler));
            break;
          }
          // Dauerhafter Fehler (z. B. Rechte, ungültige Daten): nicht bei jedem Laden erneut versuchen.
          // Der Eintrag wird beiseitegelegt (nicht gelöscht), die übrigen werden trotzdem gesendet.
          logError('Schießnachweis: gesicherter Eintrag kann nicht übertragen werden:', fehler);
          try {
            const schluessel = 'rwk:schiessnachweis-nicht-uebertragbar:' + uid;
            const alt = JSON.parse(localStorage.getItem(schluessel) || '[]');
            alt.push({ ...e, fehler: String((fehler as { code?: unknown })?.code ?? (fehler as Error)?.message ?? ''), am: Date.now() });
            localStorage.setItem(schluessel, JSON.stringify(alt.slice(-50)));
          } catch { /* Speicher voll: dann bleibt er im Postausgang */ }
          entferneAusstehend(uid, e.id, undefined, e.gesichertAm);
        }
      }
    } catch (fehler) {
      logWarn('Schießnachweis: Nachreichen nicht möglich', fehler instanceof Error ? fehler.message : String(fehler));
    } finally {
      nachreichenLaeuft = false;
      if (uebertragen > 0) {
        laufendesLaden = null; // nächstes Laden holt den neuen Stand
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('rwk:schiessnachweis-uebertragen', { detail: uebertragen }));
      }
    }
    return uebertragen;
  }

  /**
   * Schreibt einen gesicherten Eintrag. "neu" legt an (gleiche ID, daher kein Doppel), eine
   * Änderung aktualisiert nur einen vorhandenen Eintrag: Wurde er inzwischen gelöscht, wird er
   * NICHT neu angelegt (Rückgabe false, Änderung verworfen).
   */
  private static async sendeAusstehenden(uid: string, id: string, art: 'neu' | 'aenderung', abgelegt: Record<string, unknown>): Promise<boolean> {
    const { db } = await import('@/lib/firebase/config');
    const { doc, setDoc, updateDoc, getDocFromServer } = await import('firebase/firestore');
    const ref = doc(db, 'schiessnachweis_data', uid, 'eintraege', id);
    const daten = this.clean(ausAblage(abgelegt));
    if (art === 'neu') {
      // Kam der erste Versuch nach dem Zeitlimit doch an und wurde inzwischen (z. B. auf einem
      // anderen Gerät) geändert, nicht komplett überschreiben, sondern nur die eigenen Felder setzen.
      const vorhanden = await mitZeitlimit(getDocFromServer(ref), SCHREIB_ZEITLIMIT_MS);
      if (vorhanden.exists()) {
        await mitZeitlimit(updateDoc(ref, daten), SCHREIB_ZEITLIMIT_MS);
      } else {
        await mitZeitlimit(setDoc(ref, { ...daten, id }), SCHREIB_ZEITLIMIT_MS);
      }
      return true;
    }
    try {
      await mitZeitlimit(updateDoc(ref, daten), SCHREIB_ZEITLIMIT_MS);
      return true;
    } catch (fehler) {
      const code = String((fehler as { code?: unknown })?.code ?? '').replace(/^firestore\//, '');
      if (code === 'not-found') {
        logWarn('Schießnachweis: Änderung verworfen, Eintrag existiert nicht mehr', id);
        return false;
      }
      throw fehler;
    }
  }

  private static beobachteVerbindung(): void {
    if (onlineBeobachter || typeof window === 'undefined') return;
    onlineBeobachter = true;
    const nachreichen = () => { void this.uebertrageAusstehende(); };
    window.addEventListener('online', nachreichen);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') nachreichen(); });
  }

  private static async ladeEinträge(uid: string): Promise<SchießEintrag[]> {
    // Wirft bei Ladefehlern (statt [] zu liefern), damit "Laden fehlgeschlagen" von "keine Einträge" unterscheidbar bleibt.
    {
      // Gesicherte Einträge im Hintergrund nachreichen (blockiert das Laden nicht; die Liste zeigt sie ohnehin)
      void this.uebertrageAusstehende();

      const { db } = await import('@/lib/firebase/config');
      const { doc, getDocFromServer, collection } = await import('firebase/firestore');
      const { getDocsRobust } = await import('@/lib/firebase/get-docs-robust');

      // Alte Array-Daten bei Bedarf einmalig in Einzeldokumente migrieren.
      // Schlägt die Migration fehl (Netz/Rechte), NICHT leer zurückgeben,
      // sondern das noch vorhandene Legacy-Array als Fallback lesen – sonst
      // würde die UI fälschlich „keine Einträge" zeigen, obwohl Daten da sind.
      try {
        await this.migrateIfNeeded(uid);
      } catch (migErr) {
        logError('Migration fehlgeschlagen, lese Legacy-Array als Fallback:', migErr);
        const parentSnap = await getDocFromServer(doc(db, 'schiessnachweis_data', uid));
        const legacy = parentSnap.exists() ? ((parentSnap.data() as any)?.einträge || []) : [];
        return (legacy as any[]).map((e) => this.fromRaw(e));
      }

      const subRef = collection(db, 'schiessnachweis_data', uid, 'eintraege');
      // Postausgang VOR der Serverabfrage lesen: Wird währenddessen nachgereicht, steckt der Eintrag
      // dann entweder in der Serverantwort oder in diesem Stand, nie in keinem von beiden.
      const ausstehendVorher = ladeAusstehende(uid);
      const snap = await getDocsRobust(subRef);

      const einträge = snap.docs.map((d) => this.fromRaw({ ...d.data(), id: d.id }));
      // Noch nicht übertragene Einträge dieses Geräts einmischen, damit nichts "verschwunden" aussieht
      for (const a of ausstehendVorher) {
        const vorhanden = einträge.findIndex(e => e.id === a.id);
        // Eine Änderung zu einem Eintrag, den der Server nicht (mehr) kennt, nicht als Eintrag zeigen
        if (vorhanden < 0 && a.art !== 'neu') continue;
        const lokal = this.fromRaw({ ...(vorhanden >= 0 ? einträge[vorhanden] : {}), ...ausAblage(a.daten), id: a.id, ausstehend: true });
        if (vorhanden >= 0) einträge[vorhanden] = lokal; else einträge.push(lokal);
      }
      logDebug(`✅ ${einträge.length} Einträge aus Datenbank geladen`);
      return einträge;
    }
  }

  // Liefert die Referenz auf die Einträge-Subcollection des angemeldeten Users
  // und stellt sicher, dass eine evtl. nötige Legacy-Migration gelaufen ist.
  private static async requireSubcollection() {
    const uid = await this.waitForUid();
    if (!uid) {
      throw new Error('❌ Sie müssen angemeldet sein, um Einträge zu speichern.\n\nBitte melden Sie sich an unter /schiessnachweis/login');
    }
    await this.migrateIfNeeded(uid);
    const { db } = await import('@/lib/firebase/config');
    const { collection } = await import('firebase/firestore');
    return { uid, db, subRef: collection(db, 'schiessnachweis_data', uid, 'eintraege') };
  }

  /** Neue, eindeutige Eintrags-ID. Einmal je Formular erzeugen und bei Wiederholungen weiterverwenden. */
  static neueId(): string {
    return Date.now().toString() + '_' + Math.random().toString(36).substring(2, 11);
  }

  /**
   * Speichert einen neuen Eintrag: erst auf dem Gerät sichern, dann übertragen (mit Zeitlimit).
   * Ohne Bestätigung bleibt er gesichert und wird automatisch nachgereicht (uebertragen = false).
   */
  static async saveEintrag(eintrag: Omit<SchießEintrag, 'id' | 'createdAt'>, id: string = this.neueId()): Promise<SpeicherErgebnis> {
    const neuerEintrag: SchießEintrag = { ...eintrag, id, createdAt: new Date() };
    const uid = await this.waitForUid();
    if (!uid) {
      throw new Error('Du musst angemeldet sein, um Einträge zu speichern. Bitte unter /schiessnachweis/login anmelden.');
    }
    const gesichert = merkeAusstehend(uid, id, 'neu', this.clean(neuerEintrag));
    try {
      const start = Date.now();
      const rest = () => Math.max(5000, SCHREIB_ZEITLIMIT_MS - (Date.now() - start));
      const { subRef } = await mitZeitlimit(this.requireSubcollection(), SCHREIB_ZEITLIMIT_MS);
      const { doc, setDoc } = await import('firebase/firestore');
      // Ein Dokument pro Eintrag – umgeht das 1-MB-Limit und vermeidet Lost Updates.
      await mitZeitlimit(setDoc(doc(subRef, id), this.clean(neuerEintrag)), rest());
      entferneAusstehend(uid, id);
      laufendesLaden = null;
      logDebug('💾 Schießnachweis-Eintrag gespeichert');
      return { eintrag: neuerEintrag, uebertragen: true };
    } catch (fehler) {
      if (!istWiederholbar(fehler) || !gesichert) {
        entferneAusstehend(uid, id);
        throw fehler;
      }
      logWarn('Schießnachweis: Übertragung ausstehend, auf dem Gerät gesichert', fehler instanceof Error ? fehler.message : String(fehler));
      laufendesLaden = null;
      return { eintrag: { ...neuerEintrag, ausstehend: true }, uebertragen: false };
    }
  }

  /** Ändert einen Eintrag (sichern, übertragen, sonst nachreichen). Legt gelöschte Einträge nicht neu an. */
  static async updateEintrag(id: string, updates: Partial<Omit<SchießEintrag, 'id' | 'createdAt'>>, bisher?: SchießEintrag): Promise<SpeicherErgebnis> {
    const uid = await this.waitForUid();
    if (!uid) {
      throw new Error('Du musst angemeldet sein, um Einträge zu ändern.');
    }
    const daten = this.clean(updates);
    const gesichert = merkeAusstehend(uid, id, 'aenderung', daten);
    const eintrag = ladeAusstehende(uid).find(a => a.id === id);
    const ergebnis = this.fromRaw({ ...(bisher ?? {}), ...daten, id });
    laufendesLaden = null;
    try {
      await mitZeitlimit(this.requireSubcollection(), SCHREIB_ZEITLIMIT_MS); // Migration sicherstellen
      // Liegt der Eintrag noch ungesendet als "neu" vor, enthält er die Änderung schon und wird angelegt
      const ok = await this.sendeAusstehenden(uid, id, eintrag?.art ?? 'aenderung', eintrag?.daten ?? daten);
      entferneAusstehend(uid, id, undefined, eintrag?.gesichertAm);
      if (!ok) throw Object.assign(new Error('Dieser Eintrag existiert nicht mehr (wurde er auf einem anderen Gerät gelöscht?).'), { code: 'not-found' });
      return { eintrag: ergebnis, uebertragen: true };
    } catch (fehler) {
      if (!istWiederholbar(fehler) || !gesichert) {
        // Dauerhafter Fehler: Die Änderung nicht still weiter nachreichen (ein ungesendeter "neu"-Eintrag bleibt)
        if (eintrag?.art !== 'neu') entferneAusstehend(uid, id);
        throw fehler;
      }
      logWarn('Schießnachweis: Änderung ausstehend, auf dem Gerät gesichert', fehler instanceof Error ? fehler.message : String(fehler));
      return { eintrag: { ...ergebnis, ausstehend: true }, uebertragen: false };
    }
  }

  static async deleteEintrag(id: string): Promise<void> {
    const uid = await this.waitForUid();
    if (!uid) throw new Error('Du musst angemeldet sein, um Einträge zu löschen.');
    // Zuerst aus dem Postausgang nehmen, damit ein späteres Nachreichen den Eintrag nicht wieder anlegt
    const nurLokal = ladeAusstehende(uid).some(a => a.id === id && a.art === 'neu');
    entferneAusstehend(uid, id);
    laufendesLaden = null;
    const { db } = await import('@/lib/firebase/config');
    const { doc, deleteDoc } = await import('firebase/firestore');
    const loeschen = deleteDoc(doc(db, 'schiessnachweis_data', uid, 'eintraege', id));
    if (nurLokal) {
      // War nie auf dem Server (oder wird gerade erst angelegt): Löschen läuft im Hintergrund mit
      loeschen.catch(() => undefined);
      return;
    }
    try {
      await mitZeitlimit(loeschen, SCHREIB_ZEITLIMIT_MS);
    } catch (fehler) {
      if (fehler instanceof Error && (fehler as { code?: string }).code === 'timeout') {
        throw new Error('Das Löschen wurde vom Server noch nicht bestätigt (schwache Verbindung). Es wird übertragen, solange die Seite geöffnet bleibt; bitte die Liste später prüfen.');
      }
      throw fehler;
    }
  }

  static async getStatistik(): Promise<SchießStatistik> {
    // Wirft bei Ladefehlern; Nullen nur, wenn wirklich keine Einträge vorhanden sind.
    const einträge = await this.getEinträge();
    if (einträge.length === 0) {
      return { totalSchüsse: 0, totalTrainings: 0, totalWettkämpfe: 0, durchschnittErgebnis: 0, bestesErgebnis: 0, letzteAktivität: null, schiesstage: 0 };
    }
    const totalSchüsse = einträge.reduce((sum, e) => sum + (e.schussAnzahl > 0 ? e.schussAnzahl : 0), 0);
    const totalTrainings = einträge.filter(e => e.typ === 'training').length;
    const totalWettkämpfe = einträge.filter(e => e.typ === 'wettkampf').length;
    // Ringe pro Schuss (vergleichbar über Disziplinen/Schusszahlen); Einträge ohne Schusszahl zählen nicht
    const jeSchuss = einträge
      .map(e => proSchuss(vergleichswert(leseErgebnis(e)), e.schussAnzahl))
      .filter((v): v is number => v !== null && v > 0);
    const durchschnittErgebnis = jeSchuss.length ? jeSchuss.reduce((a, b) => a + b, 0) / jeSchuss.length : 0;
    const bestesErgebnis = jeSchuss.length ? Math.max(...jeSchuss) : 0;
    const letzteAktivität = new Date(Math.max(...einträge.map(e => e.datum.getTime())));
    return {
      totalSchüsse,
      totalTrainings,
      totalWettkämpfe,
      durchschnittErgebnis: Math.round(durchschnittErgebnis * 100) / 100,
      bestesErgebnis: Math.round(bestesErgebnis * 100) / 100,
      letzteAktivität,
      schiesstage: anzahlSchiesstage(einträge.map(e => e.datum)),
    };
  }

  /** Vollständige Sicherung als JSON (mit Serien und Zehnteln, verlustfrei wieder einlesbar). */
  static async exportData(): Promise<string | null> {
    const einträge = await this.getEinträge();
    if (einträge.length === 0) return null;
    return JSON.stringify({ format: 'rwk-schiessnachweis', version: 1, exportiertAm: new Date().toISOString(), einträge: einträge.map(e => this.clean(e)) }, null, 2);
  }

  /** Schlüssel zur Erkennung doppelter Einträge: Kalendertag + Disziplin + Schusszahl + ganze Ringe + Art. */
  private static doppelSchluessel(e: { datum: Date; disziplin?: string; schussAnzahl?: number; typ?: string } & Record<string, unknown>): string {
    const w = leseErgebnis(e as Record<string, unknown>);
    const text = (v: unknown) => String(v ?? '').trim().toLowerCase();
    return [tagSchluessel(e.datum), text(e.disziplin), e.schussAnzahl || 0, w.ganz, w.zehntel ?? '', e.typ || '', text(e.standort), text(e.notizen)].join('|');
  }

  /**
   * Importiert eine eigene Sicherung (JSON) oder CSV (Format des eigenen Exports, Semikolon).
   * Fehlerhafte Zeilen werden nicht importiert, sondern mit Zeilennummer gemeldet; doppelte übersprungen.
   */
  static async importData(rawData: string): Promise<ImportErgebnis> {
    const data = rawData.replace(/^\uFEFF/, '').trim();
    if (!data) throw new Error('Die Datei ist leer.');

    let roh: Array<Record<string, unknown>>;
    const fehlerhaft: string[] = [];
    if (data.startsWith('[') || data.startsWith('{')) {
      let json: unknown;
      try { json = JSON.parse(data); } catch { throw new Error('Die JSON-Datei ist beschädigt und kann nicht gelesen werden.'); }
      const liste = Array.isArray(json) ? json : (json as { einträge?: unknown })?.einträge;
      if (!Array.isArray(liste)) throw new Error('Keine Einträge in der Datei gefunden.');
      roh = liste as Array<Record<string, unknown>>;
    } else {
      const { eintraege, fehler } = this.parseCSV(data);
      roh = eintraege;
      fehlerhaft.push(...fehler);
    }

    // Einträge prüfen und vereinheitlichen
    const kandidaten: Array<Record<string, unknown> & { datum: Date }> = [];
    roh.forEach((r, i) => {
      const zeile = typeof r.__zeile === 'number' ? r.__zeile : i + 1;
      const datum = r.datum instanceof Date ? r.datum : datumAusDeutsch(String(r.datum ?? ''));
      const schussAnzahl = Number(r.schussAnzahl);
      const disziplin = String(r.disziplin ?? '').trim();
      const w = leseErgebnis(r);
      if (!datum) { fehlerhaft.push(`Eintrag ${zeile}: Datum fehlt oder ist ungültig`); return; }
      if (!disziplin) { fehlerhaft.push(`Eintrag ${zeile}: Disziplin fehlt`); return; }
      if (!Number.isFinite(schussAnzahl) || schussAnzahl <= 0) { fehlerhaft.push(`Eintrag ${zeile}: Schusszahl fehlt`); return; }
      if (w.ganz <= 0) { fehlerhaft.push(w.zehntel !== null ? `Eintrag ${zeile}: Ganze Ringe fehlen (aus der Zehntel-Summe ${zahlDe(w.zehntel, 1)} nicht berechenbar)` : `Eintrag ${zeile}: Ergebnis fehlt`); return; }
      const { __zeile, id: altId, ausstehend: _a, ...rest } = r as Record<string, unknown>;
      void __zeile; void _a;
      kandidaten.push({
        ...rest,
        __id: typeof altId === 'string' ? altId : undefined,
        datum,
        disziplin,
        schussAnzahl,
        typ: r.typ === 'wettkampf' ? 'wettkampf' : 'training',
        standort: typeof r.standort === 'string' ? r.standort : '',
        createdAt: r.createdAt ? new Date(String(r.createdAt)) : new Date(),
        ...schreibeErgebnis(w),
      });
    });

    const { db, subRef } = await this.requireSubcollection();
    const { doc, writeBatch } = await import('firebase/firestore');
    const bestand = await this.getEinträge();
    const vorhanden = new Set(bestand.map(e => this.doppelSchluessel(e as any)));
    const vorhandeneIds = new Set(bestand.map(e => e.id));
    const neu: Array<Record<string, unknown>> = [];
    let doppelt = 0;
    for (const k of kandidaten) {
      // Eigene JSON-Sicherung: gleiche Kennung = derselbe Eintrag
      if (typeof k.__id === 'string' && vorhandeneIds.has(k.__id)) { doppelt++; continue; }
      // Mit Kennung (eigene JSON-Sicherung) entscheidet nur die Kennung: zwei gleiche Trainings am selben
      // Tag sind zwei echte Einträge und dürfen nicht als "doppelt" verloren gehen.
      if (typeof k.__id === 'string' && /^[\w-]{6,80}$/.test(k.__id)) {
        vorhandeneIds.add(k.__id);
        vorhanden.add(this.doppelSchluessel(k as any));
        neu.push(k);
        continue;
      }
      const schluessel = this.doppelSchluessel(k as any);
      if (vorhanden.has(schluessel)) { doppelt++; continue; }
      vorhanden.add(schluessel); // auch Doppel innerhalb der Datei
      neu.push(k);
    }

    let geschrieben = 0;
    try {
      for (let i = 0; i < neu.length; i += 450) {
        const batch = writeBatch(db);
        for (const e of neu.slice(i, i + 450)) {
          // Kennung aus der Sicherung übernehmen (erneuter Import erkennt ihn dann sicher als doppelt)
          const { __id, ...daten } = e as Record<string, unknown>;
          const id = typeof __id === 'string' && /^[\w-]{6,80}$/.test(__id) ? __id : this.neueId();
          const createdAt = daten.createdAt instanceof Date && !isNaN(daten.createdAt.getTime()) ? daten.createdAt : new Date();
          batch.set(doc(subRef, id), this.clean({ ...daten, id, createdAt }));
        }
        await mitZeitlimit(batch.commit(), 30000);
        geschrieben += Math.min(450, neu.length - i);
      }
    } catch (fehler) {
      logError('Fehler beim Importieren der Daten:', fehler);
      throw new Error(`Import abgebrochen nach ${geschrieben} von ${neu.length} Einträgen (${fehler instanceof Error ? fehler.message : 'Verbindung'}). Einfach erneut importieren: Bereits übernommene werden als doppelt erkannt.`);
    } finally {
      laufendesLaden = null;
    }
    return { neu: geschrieben, doppelt, fehlerhaft };
  }

  /** CSV in Felder zerlegen: Semikolon, Anführungszeichen, Zeilenumbrüche innerhalb von Anführungszeichen. */
  static zerlegeCSV(csv: string): string[][] {
    const zeilen: string[][] = [];
    let feld = '';
    let zeile: string[] = [];
    let inQuotes = false;
    for (let i = 0; i < csv.length; i++) {
      const z = csv[i];
      if (inQuotes) {
        if (z === '"') {
          if (csv[i + 1] === '"') { feld += '"'; i++; } else inQuotes = false;
        } else feld += z;
      } else if (z === '"') inQuotes = true;
      else if (z === ';') { zeile.push(feld.trim()); feld = ''; }
      else if (z === '\n' || z === '\r') {
        if (z === '\r' && csv[i + 1] === '\n') i++;
        zeile.push(feld.trim()); feld = '';
        if (zeile.some(f => f !== '')) zeilen.push(zeile);
        zeile = [];
      } else feld += z;
    }
    zeile.push(feld.trim());
    if (zeile.some(f => f !== '')) zeilen.push(zeile);
    return zeilen;
  }

  /** Zahl aus CSV: "98,5", "1.234,5" (deutsch) oder "98.5" (englisch). Leer/ungültig -> null. */
  static leseCsvZahl(wert: string): number | null {
    const t = (wert || '').replace(/^'/, '').trim();
    if (!t) return null;
    let n: number;
    if (t.includes(',')) n = Number(t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) n = Number(t.replace(/\./g, ''));
    else n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  /** Liest eine CSV im Format des eigenen Exports. Liefert Einträge (mit Zeilennummer) und Fehlermeldungen. */
  private static parseCSV(csv: string): { eintraege: Array<Record<string, unknown>>; fehler: string[] } {
    const zeilen = this.zerlegeCSV(csv);
    if (zeilen.length < 2) throw new Error('Die CSV-Datei enthält keine Datenzeilen.');
    const kopf = zeilen[0].map(h => h.replace(/^'/, '').toLowerCase());
    const spalte = (name: string) => kopf.indexOf(name.toLowerCase());
    const idx = {
      datum: spalte('Datum'), typ: spalte('Typ'), disziplin: spalte('Disziplin'), schuss: spalte('Schussanzahl'),
      ganz: spalte('Ergebnis_Ganze_Ringe'), gesamt: spalte('Ergebnis_Gesamt'), zehntel: spalte('Ergebnis_Zehntel'),
      standort: spalte('Standort'), schiessstand: spalte('Schießstand'), wetter: spalte('Wetter'),
      munition: spalte('Munition'), waffe: spalte('Waffe'), notizen: spalte('Notizen'),
    };
    if (idx.datum === -1 || idx.disziplin === -1) {
      throw new Error('CSV-Format nicht erkannt (Spalten "Datum" und "Disziplin" fehlen). Bitte eine Datei aus „CSV exportieren“ verwenden.');
    }
    const fehler: string[] = [];
    const text = (f: string[], i: number) => (i >= 0 && i < f.length ? f[i].replace(/^'(?=[=+\-@])/, '') : '');
    const eintraege = zeilen.slice(1).map((f, n) => {
      const zeile = n + 2; // Zeile in der Datei (Kopf = 1)
      const datum = datumAusDeutsch(text(f, idx.datum));
      if (!datum) fehler.push(`Zeile ${zeile}: Datum "${text(f, idx.datum)}" ungültig`);
      const ganz = this.leseCsvZahl(text(f, idx.ganz));
      const zehntelSpalte = this.leseCsvZahl(text(f, idx.zehntel));
      const gesamt = this.leseCsvZahl(text(f, idx.gesamt));
      return {
        __zeile: zeile,
        datum: datum ?? '',
        typ: text(f, idx.typ).toLowerCase() === 'wettkampf' ? 'wettkampf' : 'training',
        disziplin: text(f, idx.disziplin),
        schussAnzahl: this.leseCsvZahl(text(f, idx.schuss)) ?? 0,
        ergebnisGanzeRinge: ganz ?? undefined,
        // Gesamt mit Nachkommastellen = Zehntel (ganze Ringe daraus nicht berechenbar); sonst ganze Ringe
        ergebnis: ganz ?? (gesamt !== null && Number.isInteger(gesamt) ? gesamt : undefined),
        // Zehntel: eigene Spalte (eigener Export), sonst "Gesamt" mit Nachkommastelle
        ergebnisZehntel: zehntelSpalte !== null && zehntelSpalte > 0 ? zehntelSpalte : (gesamt !== null && !Number.isInteger(gesamt) ? gesamt : undefined),
        standort: text(f, idx.standort),
        schiessstand: text(f, idx.schiessstand) || undefined,
        wetter: text(f, idx.wetter) || undefined,
        munition: text(f, idx.munition) || undefined,
        waffe: text(f, idx.waffe) || undefined,
        notizen: text(f, idx.notizen) || undefined,
      } as Record<string, unknown>;
    }).filter(e => e.datum !== '');
    return { eintraege, fehler };
  }

  static async refreshData(): Promise<SchießEintrag[]> {
    return await this.getEinträge();
  }

  /** CSV zum Ansehen in Excel (Semikolon, deutsche Zahlen). Null = keine Einträge. */
  static async exportToCSV(): Promise<string | null> {
    const einträge = await this.getEinträge();
    if (einträge.length === 0) return null;
    const headers = ['Datum', 'Typ', 'Disziplin', 'Schussanzahl', 'Ergebnis_Ganze_Ringe', 'Ergebnis_Zehntel', 'Ergebnis_Gesamt',
      'Durchschnitt_pro_Schuss', 'Standort', 'Schießstand', 'Wetter', 'Munition', 'Waffe', 'Serien', 'Notizen'];
    // Excel führt Zellen, die mit = + - @ beginnen, als Formel aus: mit ' entschärfen (der Import entfernt es wieder)
    const zelle = (v: unknown) => {
      let t = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@]/.test(t)) t = "'" + t;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const sortiert = [...einträge].sort((a, b) => a.datum.getTime() - b.datum.getTime());
    const rows = sortiert.map(e => {
      const w = leseErgebnis(e);
      const js = proSchuss(w.zehntel ?? w.ganz, e.schussAnzahl);
      const serien = e.serien && e.serien.length > 0
        ? e.serien.map(sr => `Serie ${sr.serienNummer}: ${zahlDe(runde1(sr.summe || 0))}`).join('; ')
        : '';
      return [
        e.datum.toLocaleDateString('de-DE'),
        e.typ,
        e.disziplin,
        e.schussAnzahl,
        w.ganz,
        w.zehntel !== null ? zahlDe(w.zehntel, 1) : '',
        w.zehntel !== null ? zahlDe(w.zehntel, 1) : String(w.ganz),
        js !== null ? zahlDe(js, 2) : '',
        e.standort || '',
        e.schiessstand || '',
        e.wetter || '',
        e.munition || '',
        e.waffe || '',
        serien,
        e.notizen || '',
      ].map(zelle);
    });
    // CRLF und UTF-8-BOM: Excel zeigt Umlaute richtig
    return '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
  }

}