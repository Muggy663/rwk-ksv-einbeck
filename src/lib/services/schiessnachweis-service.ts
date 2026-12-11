import { SchießEintrag, SchießStatistik } from '@/types/schiessnachweis';
import { logError, logDebug, logWarn } from '@/lib/utils/secure-logger';
import { mitZeitlimit, mitWiederholung, istWiederholbar } from '@/lib/utils/retry';
import { ladeAusstehende, merkeAusstehend, entferneAusstehend, ausAblage } from '@/lib/schiessnachweis/ausstehend';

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
    return { ...raw, datum, createdAt } as SchießEintrag;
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
          // Dauerhafter Fehler (z. B. Rechte): diesen Eintrag überspringen, die übrigen trotzdem senden
          logError('Schießnachweis: gesicherter Eintrag kann nicht übertragen werden:', fehler);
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
    {
      // Wirft bei Ladefehlern; Nullen nur, wenn wirklich keine Einträge vorhanden sind.
      const einträge = await this.getEinträge();
      
      if (einträge.length === 0) {
        return {
          totalSchüsse: 0,
          totalTrainings: 0,
          totalWettkämpfe: 0,
          durchschnittErgebnis: 0,
          bestesErgebnis: 0,
          letzteAktivität: null
        };
      }

      const totalSchüsse = einträge.reduce((sum, e) => sum + e.schussAnzahl, 0);
      const totalTrainings = einträge.filter(e => e.typ === 'training').length;
      const totalWettkämpfe = einträge.filter(e => e.typ === 'wettkampf').length;

      // Durchschnitt pro Eintrag (Ringe pro Schuss, für Vergleichbarkeit)
      const ergebnisse = einträge.map(e => e.ergebnis / e.schussAnzahl); // Ringe pro Schuss
      const durchschnittErgebnis = ergebnisse.reduce((sum, e) => sum + e, 0) / ergebnisse.length;
      const bestesErgebnis = Math.max(...ergebnisse);
      const letzteAktivität = new Date(Math.max(...einträge.map(e => e.datum.getTime())));

      return {
        totalSchüsse,
        totalTrainings,
        totalWettkämpfe,
        durchschnittErgebnis: Math.round(durchschnittErgebnis * 10) / 10,
        bestesErgebnis,
        letzteAktivität
      };
    }
  }

  static async exportData(): Promise<string> {
    const einträge = await this.getEinträge();
    return JSON.stringify(einträge.map(e => this.clean(e)), null, 2);
  }

  static async importData(rawData: string): Promise<number> {
    try {
      // BOM entfernen, falls vorhanden
      const data = rawData.replace(/^\uFEFF/, '').trim();

      if (!data) {
        throw new Error('Die Datei ist leer.');
      }

      // Format automatisch erkennen: JSON (beginnt mit [ oder {) oder CSV
      const isJson = data.startsWith('[') || data.startsWith('{');
      const importedEinträge = isJson ? JSON.parse(data) : this.parseCSV(data);

      if (!Array.isArray(importedEinträge)) {
        throw new Error('Kein gültiges Datenformat erkannt.');
      }

      const { db, subRef } = await this.requireSubcollection();
      const { doc, writeBatch } = await import('firebase/firestore');

      // Vorhandene Einträge zur Duplikat-Erkennung laden.
      const vorhandene = await this.getEinträge();

      // Neue (nicht-doppelte) Einträge sammeln.
      const neue = importedEinträge.filter((imported: any) => {
        const importDatum = new Date(imported.datum);
        return !vorhandene.some(existing =>
          existing.datum.getTime() === importDatum.getTime() &&
          existing.disziplin === imported.disziplin &&
          existing.ergebnis === imported.ergebnis
        );
      });

      // In Firestore-Batches (max. 500 Operationen) schreiben.
      for (let i = 0; i < neue.length; i += 450) {
        const batch = writeBatch(db);
        for (const imported of neue.slice(i, i + 450)) {
          const id = Date.now().toString() + '_' + Math.random().toString(36).substring(2, 9);
          const eintrag = this.clean({
            ...imported,
            id,
            datum: new Date(imported.datum),
            createdAt: new Date(imported.createdAt || imported.datum),
          });
          batch.set(doc(subRef, id), eintrag);
        }
        await batch.commit();
      }

      return neue.length;
    } catch (error) {
      logError('Fehler beim Importieren der Daten:', error);
      const errorMessage = error instanceof Error ? error.message : 'Ungültiges Datenformat';
      throw new Error(`Import fehlgeschlagen: ${errorMessage}`);
    }
  }

  /**
   * Parst eine CSV-Datei im Format des eigenen Exports (Semikolon-getrennt,
   * Werte in Anführungszeichen, deutsche Zahlenformatierung mit Komma).
   */
  private static parseCSV(csv: string): Partial<SchießEintrag>[] {
    const lines = csv.split(/\r?\n/).filter(line => line.trim().length > 0);

    if (lines.length < 2) {
      throw new Error('CSV enthält keine Datenzeilen.');
    }

    const parseLine = (line: string): string[] => {
      const fields: string[] = [];
      let current = '';
      let inQuotes = false;

      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"'; // Escapetes Anführungszeichen
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ';' && !inQuotes) {
          fields.push(current);
          current = '';
        } else {
          current += char;
        }
      }
      fields.push(current);
      return fields.map(f => f.trim());
    };

    const headers = parseLine(lines[0]);
    const colIndex = (name: string) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

    const idxDatum = colIndex('Datum');
    const idxTyp = colIndex('Typ');
    const idxDisziplin = colIndex('Disziplin');
    const idxSchuss = colIndex('Schussanzahl');
    const idxGanzeRinge = colIndex('Ergebnis_Ganze_Ringe');
    const idxGesamt = colIndex('Ergebnis_Gesamt');
    const idxStandort = colIndex('Standort');
    const idxSchiessstand = colIndex('Schießstand');
    const idxWetter = colIndex('Wetter');
    const idxMunition = colIndex('Munition');
    const idxWaffe = colIndex('Waffe');
    const idxNotizen = colIndex('Notizen');

    if (idxDatum === -1 || idxDisziplin === -1) {
      throw new Error('CSV-Format nicht erkannt (Spalten "Datum"/"Disziplin" fehlen).');
    }

    // Deutsches Datum (dd.MM.yyyy) in Date umwandeln
    const parseDate = (value: string): Date => {
      const match = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
      if (match) {
        const [, d, m, y] = match;
        const year = y.length === 2 ? 2000 + parseInt(y) : parseInt(y);
        return new Date(year, parseInt(m) - 1, parseInt(d));
      }
      const fallback = new Date(value);
      return isNaN(fallback.getTime()) ? new Date() : fallback;
    };

    // Deutsche Zahl (Komma als Dezimaltrenner) in number umwandeln
    const parseNum = (value: string): number => {
      if (!value) return 0;
      const n = parseFloat(value.replace(/\./g, '').replace(',', '.'));
      return isNaN(n) ? 0 : n;
    };

    const get = (fields: string[], idx: number) => (idx >= 0 && idx < fields.length ? fields[idx] : '');

    return lines.slice(1).map(line => {
      const fields = parseLine(line);
      const typRaw = get(fields, idxTyp).toLowerCase();
      const ganzeRinge = parseNum(get(fields, idxGanzeRinge));
      const gesamt = parseNum(get(fields, idxGesamt));

      return {
        datum: parseDate(get(fields, idxDatum)),
        typ: typRaw === 'wettkampf' ? 'wettkampf' : 'training',
        disziplin: get(fields, idxDisziplin),
        schussAnzahl: parseNum(get(fields, idxSchuss)),
        ergebnis: gesamt || ganzeRinge,
        ergebnisGanzeRinge: ganzeRinge || undefined,
        standort: get(fields, idxStandort),
        schiessstand: get(fields, idxSchiessstand) || undefined,
        wetter: get(fields, idxWetter) || undefined,
        munition: get(fields, idxMunition) || undefined,
        waffe: get(fields, idxWaffe) || undefined,
        notizen: get(fields, idxNotizen) || undefined,
      } as Partial<SchießEintrag>;
    });
  }
  
  static async refreshData(): Promise<SchießEintrag[]> {
    return await this.getEinträge();
  }
  
  static async exportToCSV(): Promise<string> {
    const einträge = await this.getEinträge();
    
    if (einträge.length === 0) {
      return 'Keine Daten zum Exportieren vorhanden';
    }
    
    // CSV Header mit deutscher Formatierung
    const headers = [
      'Datum',
      'Typ',
      'Disziplin',
      'Schussanzahl',
      'Ergebnis_Ganze_Ringe',
      'Ergebnis_Zehntel_Ringe',
      'Ergebnis_Gesamt',
      'Durchschnitt_pro_Schuss',
      'Standort',
      'Schießstand',
      'Wetter',
      'Munition',
      'Waffe',
      'Serien',
      'Notizen'
    ];
    
    const sanitizeRegex = /[<>"'&]/g;
    
    // CSV Zeilen erstellen
    const rows = einträge.map(eintrag => {
      const zehntelRinge = eintrag.ergebnis && eintrag.ergebnisGanzeRinge ? 
        (eintrag.ergebnis - eintrag.ergebnisGanzeRinge) : 0;
      
      const durchschnitt = eintrag.ergebnis && eintrag.schussAnzahl ? 
        (eintrag.ergebnis / eintrag.schussAnzahl) : 0;
      
      // Serien-Information formatieren
      const serienInfo = eintrag.serien && eintrag.serien.length > 0 ? 
        eintrag.serien.map(s => `Serie ${s.serienNummer}: ${s.summe.toLocaleString('de-DE')}`).join('; ') : 
        'Keine Serien';
      
      return [
        eintrag.datum.toLocaleDateString('de-DE'),
        eintrag.typ,
        eintrag.disziplin,
        eintrag.schussAnzahl.toString(),
        (eintrag.ergebnisGanzeRinge || 0).toString(),
        zehntelRinge.toString().replace('.', ','), // Deutsche Formatierung mit Komma
        (eintrag.ergebnis || 0).toString().replace('.', ','), // Deutsche Formatierung
        durchschnitt.toString().replace('.', ','),
        (eintrag.standort || '').replace(sanitizeRegex, ''),
        (eintrag.schiessstand || '').replace(sanitizeRegex, ''),
        (eintrag.wetter || '').replace(sanitizeRegex, ''),
        (eintrag.munition || '').replace(sanitizeRegex, ''),
        (eintrag.waffe || '').replace(sanitizeRegex, ''),
        serienInfo.replace(sanitizeRegex, ''),
        (eintrag.notizen || '').replace(sanitizeRegex, '')
      ].map(field => `"${field.toString().replace(/"/g, '""')}"`); // CSV-Escaping
    });
    
    // CSV zusammenfügen (CRLF für maximale Excel-Kompatibilität)
    const csvContent = [headers.join(';'), ...rows.map(row => row.join(';'))].join('\r\n');
    
    // UTF-8 BOM voranstellen, damit Excel Umlaute (ä, ö, ü, ß) korrekt darstellt
    return '\uFEFF' + csvContent;
  }

}