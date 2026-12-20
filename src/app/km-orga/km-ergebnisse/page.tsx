"use client";

// Schreibgeschützt: KM-Ergebnisse werden in der App nicht mehr erfasst.
// Die Seite zeigt nur die Meldungen mit dem VM-Ergebnis (Vereinsmeisterschaft) und bietet eine PDF-Liste.
import { speicherePdf } from '@/lib/utils/share-or-download';
import { useState, useEffect } from 'react';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { getShooterClubId, ermittleEinzelklasse } from '@/lib/utils/altersklassen';
import { formatRingen } from '@/lib/km/vm-ergebnis';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { authFetch } from '@/lib/auth/authFetch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useKMAuth } from '@/hooks/useKMAuth';
import Link from 'next/link';

interface Meldung {
  id: string;
  schuetzenName: string;
  vereinsname: string;
  disziplin: string;
  altersklasse?: string;
  vmRinge: number | null;
}

interface SaisonEintrag {
  id: string;
  name: string;
  jahr?: number;
}

/** VM-Ringe aus { ringe } (neu) oder einer einzelnen Zahl (alte Daten); sonst null. */
function leseVmRinge(vmErgebnis: any): number | null {
  const roh = typeof vmErgebnis === 'number' ? vmErgebnis : vmErgebnis?.ringe;
  const zahl = Number(roh);
  return Number.isFinite(zahl) && zahl > 0 ? zahl : null;
}

const sanitizeText = (text: string): string => {
  if (!text) return '';
  return String(text).replace(/[<>"'&]/g, '');
};

export default function KMErgebnissePage() {
  const { toast } = useToast();
  const { hasKMAccess, loading: authLoading } = useKMAuth();
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);
  const [selectedDisziplin, setSelectedDisziplin] = useState<string>('');
  const [disziplinen, setDisziplinen] = useState<string[]>([]);
  const [searchName, setSearchName] = useState<string>('');
  const [selectedSaisonId, setSelectedSaisonId] = useState<string>('');
  const [saisons, setSaisons] = useState<SaisonEintrag[]>([]);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [ladeVersuch, setLadeVersuch] = useState(0);
  const [loading, setLoading] = useState(false);

  // Saisons laden: neueste zuerst
  useEffect(() => {
    const loadSaisons = async () => {
      try {
        const response = await fetch('/api/km/saisons');
        if (response.ok) {
          const data = await response.json();
          const liste: SaisonEintrag[] = (data.data || []).map((saison: any) => ({
            id: saison.id,
            name: saison.name,
            jahr: saison.jahr
          }));
          liste.sort((a, b) => {
            const jahrDiff = (b.jahr || 0) - (a.jahr || 0);
            if (jahrDiff !== 0) return jahrDiff;
            return (a.name || '').localeCompare(b.name || '');
          });
          setSaisons(liste);
        }
      } catch (error) {
        logError('Fehler beim Laden der Saisons:', error);
      }
    };
    loadSaisons();
  }, []);

  useEffect(() => {
    if (!hasKMAccess || authLoading || !selectedSaisonId) return;

    setLoading(true);
    setLadeFehler(null);
    const loadData = async () => {
      try {
        const { collection, query, orderBy } = await import('firebase/firestore');
        const { db } = await import('@/lib/firebase/config');
        const { getDocsRobust } = await import('@/lib/firebase/get-docs-robust');

        const [meldungenRes, shootersSnapshot, disziplinenRes, clubsRes, altersklassenRes] = await Promise.all([
          authFetch(`/api/km/meldungen?saison=${encodeURIComponent(selectedSaisonId)}`),
          getDocsRobust(query(collection(db, 'shooters'), orderBy('lastName', 'asc'))),
          fetch('/api/km/disziplinen'),
          fetch('/api/clubs'),
          fetch('/api/km/altersklassen')
        ]);

        if (!meldungenRes.ok || !disziplinenRes.ok || !clubsRes.ok || !altersklassenRes.ok) {
          throw new Error('Antwort der API unvollständig');
        }
        const meldungenData = (await meldungenRes.json()).data || [];
        const altersklassenData = (await altersklassenRes.json()).data || [];
        const disziplinenData = (await disziplinenRes.json()).data || [];
        const clubsData = (await clubsRes.json()).data || [];

        if (meldungenData.length === 0) {
          logWarn('Keine Meldungen gefunden für Saison:', selectedSaisonId);
        }

        const schuetzenMap = new Map<string, { name: string; clubId: string | null | undefined; birthYear: any; gender: any }>();
        shootersSnapshot.docs.forEach(doc => {
          const schuetze = { id: doc.id, ...doc.data() } as { id: string; [key: string]: any };
          const fullName = schuetze.firstName && schuetze.lastName
            ? `${schuetze.firstName} ${schuetze.lastName}`
            : schuetze.name || 'Unbekannt';
          schuetzenMap.set(schuetze.id, {
            name: fullName,
            clubId: getShooterClubId(schuetze as any),
            birthYear: schuetze.birthYear,
            gender: schuetze.gender
          });
        });
        const clubsMap = new Map<string, string>();
        clubsData.forEach((club: any) => clubsMap.set(club.id, club.name));

        const saisonJahr = Number(saisons.find(s => s.id === selectedSaisonId)?.jahr);
        const verarbeitet: Meldung[] = [];
        const disziplinenSet = new Set<string>();

        meldungenData.forEach((meldung: any) => {
          const schuetze = schuetzenMap.get(meldung.schuetzeId);
          const disziplinObj = disziplinenData.find((d: any) => d.id === meldung.disziplinId);
          const disziplinName = disziplinObj?.name || 'Unbekannte Disziplin';

          // Altersklasse: bei der Meldung gespeichert, sonst aus den Stammdaten berechnet
          const altersklasseName: string =
            meldung.altersklasse ||
            (schuetze && saisonJahr
              ? ermittleEinzelklasse({
                  birthYear: schuetze.birthYear,
                  gender: schuetze.gender,
                  auflage: !!disziplinObj?.auflage,
                  spoNummer: disziplinObj?.spoNummer,
                  saisonJahr,
                  altersklassen: altersklassenData
                })
              : null) ||
            'Unbekannt';

          let vereinsname = meldung.vereinsname || 'Unbekannter Verein';
          if (!meldung.vereinsname && schuetze?.clubId) {
            vereinsname = clubsMap.get(schuetze.clubId) || 'Unbekannter Verein';
          }

          verarbeitet.push({
            id: meldung.id,
            schuetzenName: schuetze ? schuetze.name : 'Unbekannter Schütze',
            vereinsname,
            disziplin: disziplinName,
            altersklasse: altersklasseName,
            vmRinge: leseVmRinge(meldung.vmErgebnis)
          });
          disziplinenSet.add(disziplinName);
        });

        setMeldungen(verarbeitet);
        setDisziplinen(Array.from(disziplinenSet).sort());
      } catch (error) {
        logError('Fehler beim Laden:', error);
        setLadeFehler('Meldungen oder Schützen konnten nicht geladen werden.');
      } finally {
        setLoading(false);
      }
    };
    loadData();
    // saisons bewusst nicht als Abhängigkeit: das Jahr wird nur zur Altersklassen-Berechnung gelesen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasKMAccess, authLoading, selectedSaisonId, ladeVersuch]);

  const filteredMeldungen = meldungen.filter(m => {
    if (selectedDisziplin && selectedDisziplin !== 'ALL_DISCIPLINES' && m.disziplin !== selectedDisziplin) return false;
    if (searchName && !m.schuetzenName.toLowerCase().includes(searchName.toLowerCase())) return false;
    return true;
  });

  const exportToPDF = async () => {
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF();
      const aktuelleSaison = saisons.find(s => s.id === selectedSaisonId);
      doc.setFontSize(16);
      doc.text(`Kreismeisterschaft ${sanitizeText(aktuelleSaison?.name || '')}`.trim(), 20, 20);
      doc.setFontSize(12);
      doc.text('Meldungen mit VM-Ergebnis', 20, 28);
      doc.setFontSize(10);
      doc.text(`Erstellt am: ${new Date().toLocaleDateString('de-DE')}`, 20, 35);

      const nachDisziplin = new Map<string, Meldung[]>();
      filteredMeldungen.forEach(m => {
        const liste = nachDisziplin.get(m.disziplin) || [];
        liste.push(m);
        nachDisziplin.set(m.disziplin, liste);
      });

      let yPosition = 45;
      Array.from(nachDisziplin.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([disziplin, liste]) => {
          if (yPosition > 240) {
            doc.addPage();
            yPosition = 20;
          }
          doc.setFontSize(12);
          doc.text(`${sanitizeText(disziplin)} (${liste.length})`, 20, yPosition);
          autoTable(doc, {
            startY: yPosition + 4,
            head: [['Nr.', 'Name', 'Verein', 'Klasse', 'VM-Ringe']],
            body: liste
              .sort((a, b) => a.schuetzenName.localeCompare(b.schuetzenName))
              .map((m, index) => [
                String(index + 1),
                sanitizeText(m.schuetzenName),
                sanitizeText(m.vereinsname),
                sanitizeText(m.altersklasse || ''),
                m.vmRinge !== null ? formatRingen(m.vmRinge) : '-'
              ]),
            styles: { fontSize: 9 },
            headStyles: { fillColor: [66, 139, 202] }
          });
          yPosition = (doc as any).lastAutoTable.finalY + 15;
        });

      const fileName = `Meldungen_VM_${sanitizeText(aktuelleSaison?.name?.replace(/\s+/g, '_') || 'KM')}_${new Date().toISOString().split('T')[0]}.pdf`;
      void speicherePdf(doc, fileName);
      toast({ title: 'PDF erstellt', description: `${fileName} wurde heruntergeladen.` });
    } catch (error) {
      logError('PDF-Export Fehler:', error);
      toast({ title: 'Fehler', description: 'PDF konnte nicht erstellt werden.', variant: 'destructive' });
    }
  };

  if ((loading && selectedSaisonId) || authLoading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex items-center justify-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mr-3"></div>
          <p>Lade Meldungen...</p>
        </div>
      </div>
    );
  }

  if (ladeFehler && hasKMAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <FehlerKarte meldung={ladeFehler} onRetry={() => setLadeVersuch(v => v + 1)} />
      </div>
    );
  }
  if (!hasKMAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <Link href="/km-orga" className="text-primary hover:text-primary/80">← Zurück</Link>
        </div>
      </div>
    );
  }

  const mitVm = meldungen.filter(m => m.vmRinge !== null).length;

  return (
    <div className="px-2 md:px-4 py-8 max-w-6xl mx-auto">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-center gap-4">
          <Link href="/km-orga">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-xl md:text-3xl font-bold text-primary">🏆 Meldungen mit VM-Ergebnis</h1>
            <p className="text-sm md:text-base text-muted-foreground">
              Hier siehst du die gemeldeten Schützen mit ihrem VM-Ergebnis.
            </p>
          </div>
        </div>
      </div>

      <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900" role="status">
        KM-Ergebnisse werden in der App nicht mehr erfasst. Das VM-Ergebnis trägst du beim Melden ein.
      </div>

      <Card className="mb-6 border-2 border-primary dark:border-gray-600 bg-white dark:bg-gray-800">
        <CardHeader>
          <CardTitle>🎯 Saison & Filter</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-base font-semibold text-gray-800 dark:text-gray-200">🎯 Saison auswählen</Label>
              <select
                value={selectedSaisonId}
                onChange={(e) => setSelectedSaisonId(e.target.value)}
                className="w-full mt-2 px-4 py-3 text-lg border-2 border-primary rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
              >
                <option value="">🔽 Bitte Saison wählen...</option>
                {saisons.map(saison => (
                  <option key={saison.id} value={saison.id}>
                    {sanitizeText(saison.name)}
                  </option>
                ))}
              </select>
            </div>
            {selectedSaisonId && (
              <>
                <div>
                  <Label>Disziplin</Label>
                  <Select value={selectedDisziplin} onValueChange={setSelectedDisziplin}>
                    <SelectTrigger>
                      <SelectValue placeholder="Alle Disziplinen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL_DISCIPLINES">Alle Disziplinen</SelectItem>
                      {disziplinen.map(d => (
                        <SelectItem key={d} value={d}>{sanitizeText(d)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Schütze suchen</Label>
                  <Input
                    type="text"
                    placeholder="Name eingeben..."
                    value={searchName}
                    onChange={(e) => setSearchName(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {!selectedSaisonId && (
        <Card className="mb-6 border-orange-200 bg-orange-50">
          <CardContent className="pt-6">
            <div className="text-center py-4">
              <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wähle zuerst eine Saison aus</p>
              <p className="text-sm text-orange-600">Die Meldungen werden erst nach der Saisonauswahl angezeigt.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedSaisonId && (
        <>
          <Card className="mb-6">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>📋 Übersicht</CardTitle>
                <Button variant="outline" size="sm" onClick={exportToPDF} disabled={filteredMeldungen.length === 0}>
                  <Download className="h-4 w-4 mr-2" />
                  PDF-Liste
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                <div className="bg-white dark:bg-gray-800 p-3 rounded border dark:border-gray-700">
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{meldungen.length}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-300">Meldungen</div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded border dark:border-gray-700">
                  <div className="text-2xl font-bold text-green-600 dark:text-green-400">{mitVm}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-300">Mit VM-Ergebnis</div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded border dark:border-gray-700">
                  <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{disziplinen.length}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-300">Disziplinen</div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded border dark:border-gray-700">
                  <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">{new Set(meldungen.map(m => m.vereinsname)).size}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-300">Vereine</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Meldungen ({filteredMeldungen.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {filteredMeldungen.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Meldungen gefunden.</p>
              ) : (
                <div className="space-y-2">
                  {filteredMeldungen.map(meldung => (
                    <div key={meldung.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">
                      <div>
                        <div className="font-medium">{sanitizeText(meldung.schuetzenName)}</div>
                        <div className="text-sm text-muted-foreground">{sanitizeText(meldung.vereinsname)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {sanitizeText(meldung.disziplin)}{meldung.altersklasse ? ` - ${sanitizeText(meldung.altersklasse)}` : ''}
                        </Badge>
                        <Badge variant={meldung.vmRinge !== null ? 'secondary' : 'outline'}>
                          {meldung.vmRinge !== null ? `VM: ${formatRingen(meldung.vmRinge)} Ringe` : 'Kein VM-Ergebnis'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
