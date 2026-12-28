'use client';

// src/components/members/MemberList.tsx
// Zentrale Mitgliederliste für RWK + KM.
// Datenquelle ausschließlich die abgesicherte API /api/members.
// Props steuern Modus (Spaltensatz) und übergeben die (Client-)Rechte für die UI.

import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { HelpTooltip } from '@/components/ui/help-tooltip';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler, grundAus } from '@/lib/ui/rueckmeldung';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PlusCircle,
  Edit,
  Trash2,
  Search,
  Loader2,
} from 'lucide-react';
import type { MemberPermissions } from '@/lib/permissions/memberPermissions';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';
import { aktivesSaisonJahr, berechneKmAltersklassen } from '@/lib/members/km-altersklasse';
import { istGueltigesGeburtsjahr, geburtsjahrHinweis, mitgliedsnummerAnzeige, mitgliedsnummerSpeichern } from '@/lib/members/stammdaten';

interface MemberListProps {
  permissions: MemberPermissions;
  /** Wenn gesetzt: nur Mitglieder dieses Vereins laden/anzeigen (Vereinsfilter). */
  activeClubId?: string | null;
  /** Vorbelegter Verein im Anlegen-Dialog. */
  defaultClubId?: string;
}

interface Member {
  id: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  gender?: 'male' | 'female' | 'unknown';
  birthYear?: number;
  clubId?: string;
  mitgliedsnummer?: string;
  /** Verbandsnummer vom Erstverein, nur bei Doppelmitgliedern */
  verbandsnummer?: string;
  /** Anmerkung, sichtbar in der Liste (z. B. "nicht in der Mitcom-Liste") */
  hinweis?: string;
  email?: string;
  telefon?: string;
  mobil?: string;
  strasse?: string;
  plz?: string;
  ort?: string;
  isActive?: boolean;
  [key: string]: any;
}

interface ClubOption {
  id: string;
  name?: string;
}

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  gender: 'male' as 'male' | 'female' | 'unknown',
  birthYear: '',
  clubId: '',
  mitgliedsnummer: '',
  verbandsnummer: '',
  hinweis: '',
  email: '',
  telefon: '',
  mobil: '',
  strasse: '',
  plz: '',
  ort: '',
};

type FormState = typeof EMPTY_FORM;

// Schlanker Select-Wrapper mit einheitlichem Styling (dynamische Optionen als children).
function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return (
    <select
      className={cn(
        'w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-background [&>option]:text-foreground',
        className
      )}
      {...rest}
    />
  );
}

async function getToken(): Promise<string | null> {
  const { auth } = await import('@/lib/firebase/config');
  // Auf Firebase-Auth-Initialisierung warten, falls currentUser beim ersten
  // Aufruf (direkt nach Seitenladen) noch nicht gesetzt ist.
  let user = auth.currentUser;
  if (!user) {
    user = await new Promise((resolve) => {
      const timeout = setTimeout(() => { unsubscribe(); resolve(auth.currentUser); }, 3000);
      const unsubscribe = auth.onAuthStateChanged((u) => {
        clearTimeout(timeout);
        unsubscribe();
        resolve(u);
      });
    });
  }
  if (!user) return null;
  return user.getIdToken();
}

export function MemberList({ permissions, activeClubId, defaultClubId }: MemberListProps) {
  const { toast } = useToast();

  const [members, setMembers] = useState<Member[]>([]);
  const [clubs, setClubs] = useState<ClubOption[]>([]);
  const [loading, setLoading] = useState(true);
  // KM-Altersklassen: Tabelle (km_altersklassen) und Jahr der aktiven KM-Saison.
  const [kmKlassen, setKmKlassen] = useState<KmAltersklasse[] | null>(null);
  const [kmSaisonJahr, setKmSaisonJahr] = useState<number | null>(null);
  const [kmLadeStatus, setKmLadeStatus] = useState<'laden' | 'ok' | 'fehler'>('laden');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string>('lastName');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Formular-Dialog
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'new' | 'edit'>('new');
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Löschen-Dialog
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const clubName = useCallback(
    (clubId?: string) => clubs.find((c) => c.id === clubId)?.name || '—',
    [clubs]
  );

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        toast({ title: 'Nicht angemeldet', description: 'Bitte neu einloggen.', variant: 'destructive' });
        setMembers([]);
        return;
      }

      // Bei gesetztem Vereinsfilter nur diesen Verein laden (kein gemischtes Ergebnis).
      const membersUrl = activeClubId
        ? `/api/members?clubId=${encodeURIComponent(activeClubId)}`
        : '/api/members';

      // Vereine (für Namen/Dropdown) parallel laden – Lesezugriff clientseitig unkritisch.
      const [membersRes, clubsSnap] = await Promise.all([
        fetch(membersUrl, { headers: { Authorization: `Bearer ${token}` } }),
        getDocs(collection(db, 'clubs')),
      ]);

      const clubList = clubsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ClubOption[];
      setClubs(clubList);

      const json = await membersRes.json();
      if (!membersRes.ok || !json.success) {
        throw new Error(json.error || 'Laden fehlgeschlagen');
      }
      setMembers(json.data as Member[]);
    } catch (error: any) {
      toast(fehler('Mitglieder nicht geladen', grundAus(error?.message, 'Mitglieder konnten nicht geladen werden.'), 'Bitte lade die Seite neu.'));
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, [toast, activeClubId]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  // KM-Altersklassen und aktive KM-Saison laden (öffentliche Leseaufrufe der KM-API).
  useEffect(() => {
    let abgebrochen = false;
    (async () => {
      try {
        const [klassenRes, saisonRes] = await Promise.all([
          fetch('/api/km/altersklassen'),
          fetch('/api/km/saisons', { cache: 'no-store' }),
        ]);
        const klassenJson = await klassenRes.json();
        const saisonJson = await saisonRes.json();
        if (abgebrochen) return;
        const klassen = klassenJson?.data;
        if (!klassenRes.ok || !klassenJson?.success || !Array.isArray(klassen) || klassen.length === 0) {
          throw new Error('Altersklassen nicht geladen');
        }
        if (!saisonRes.ok || !saisonJson?.success || !Array.isArray(saisonJson.data)) {
          throw new Error('Saisons nicht geladen');
        }
        setKmKlassen(klassen as KmAltersklasse[]);
        setKmSaisonJahr(aktivesSaisonJahr(saisonJson.data));
        setKmLadeStatus('ok');
      } catch {
        if (abgebrochen) return;
        setKmKlassen(null);
        setKmSaisonJahr(null);
        setKmLadeStatus('fehler');
      }
    })();
    return () => {
      abgebrochen = true;
    };
  }, []);

  // Vereins-Optionen fürs Formular je nach Rechten.
  const clubOptions = useMemo(() => {
    if (permissions.canViewAllClubs) return clubs;
    return clubs.filter((c) => permissions.allowedClubIds.includes(c.id));
  }, [clubs, permissions]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortIcon = (field: string) => {
    if (sortField !== field) return <ArrowUpDown className="h-4 w-4" />;
    return sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />;
  };

  const filteredSorted = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const filtered = members.filter((m) => {
      if (!term) return true;
      const hay = `${m.name || ''} ${m.firstName || ''} ${m.lastName || ''} ${m.mitgliedsnummer || ''} ${mitgliedsnummerAnzeige(m.mitgliedsnummer)} ${m.verbandsnummer || ''} ${mitgliedsnummerAnzeige(m.verbandsnummer)}`.toLowerCase();
      return hay.includes(term);
    });

    const sorted = [...filtered].sort((a, b) => {
      let aVal: any = a[sortField] ?? '';
      let bVal: any = b[sortField] ?? '';
      if (sortField === 'clubName') {
        aVal = clubName(a.clubId);
        bVal = clubName(b.clubId);
      }
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }
      const cmp = String(aVal).localeCompare(String(bVal), 'de');
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [members, searchTerm, sortField, sortDirection, clubName]);

  // KM-Altersklasse für Freihand und Auflage (Saisonjahr der aktiven KM-Saison).
  const ageClasses = useCallback(
    (m: Member) => {
      if (kmLadeStatus === 'laden') return { auflage: '…', freihand: '…' };
      if (kmLadeStatus === 'fehler' || !kmKlassen) {
        return { auflage: 'Altersklasse nicht verfügbar', freihand: 'Altersklasse nicht verfügbar' };
      }
      if (kmSaisonJahr === null) {
        return { auflage: 'keine aktive KM-Saison', freihand: 'keine aktive KM-Saison' };
      }
      return berechneKmAltersklassen(m, kmKlassen, kmSaisonJahr);
    },
    [kmLadeStatus, kmKlassen, kmSaisonJahr]
  );

  // Erklärung unter der Liste
  const altersklassenHinweis =
    kmLadeStatus === 'fehler'
      ? 'Die KM-Altersklassen konnten nicht geladen werden. Deshalb wird keine Altersklasse angezeigt. Bitte lade die Seite später neu.'
      : kmLadeStatus === 'ok' && kmSaisonJahr === null
        ? 'Es gibt keine aktive KM-Saison. Deshalb wird keine Altersklasse berechnet.'
        : kmLadeStatus === 'ok'
          ? `KM-Altersklassen für die Saison ${kmSaisonJahr}`
          : '';

  // ---- Formular öffnen ----
  const openNew = () => {
    setFormMode('new');
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      clubId: defaultClubId || (clubOptions.length === 1 ? clubOptions[0].id : ''),
    });
    setIsFormOpen(true);
  };

  const openEdit = (m: Member) => {
    setFormMode('edit');
    setEditingId(m.id);
    setForm({
      firstName: m.firstName || '',
      lastName: m.lastName || '',
      gender: (m.gender as any) || 'male',
      birthYear: m.birthYear ? String(m.birthYear) : '',
      clubId: m.clubId || '',
      mitgliedsnummer: mitgliedsnummerAnzeige(m.mitgliedsnummer),
      verbandsnummer: mitgliedsnummerAnzeige(m.verbandsnummer),
      hinweis: m.hinweis || '',
      email: m.email || '',
      telefon: m.telefon || m.phone || '',
      mobil: m.mobil || '',
      strasse: m.strasse || '',
      plz: m.plz || '',
      ort: m.ort || '',
    });
    setIsFormOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast({ title: 'Pflichtfeld', description: 'Vor- und Nachname sind erforderlich.', variant: 'destructive' });
      return;
    }
    if (form.birthYear !== '' && !istGueltigesGeburtsjahr(Number(form.birthYear))) {
      toast({ title: 'Geburtsjahr prüfen', description: geburtsjahrHinweis(), variant: 'destructive' });
      return;
    }
    if (!form.clubId) {
      toast({ title: 'Pflichtfeld', description: 'Bitte einen Verein auswählen.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Nicht angemeldet');

      const payload: Record<string, any> = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        gender: form.gender,
        birthYear: form.birthYear === '' ? null : Number(form.birthYear),
        clubId: form.clubId,
        mitgliedsnummer: mitgliedsnummerSpeichern(form.mitgliedsnummer),
        verbandsnummer: mitgliedsnummerSpeichern(form.verbandsnummer),
        hinweis: form.hinweis.trim().slice(0, 300),
        email: form.email.trim(),
        telefon: form.telefon.trim(),
        mobil: form.mobil.trim(),
        strasse: form.strasse.trim(),
        plz: form.plz.trim(),
        ort: form.ort.trim(),
      };

      const url = formMode === 'new' ? '/api/members' : `/api/members/${editingId}`;
      const method = formMode === 'new' ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Speichern fehlgeschlagen');

      const memberName = `${payload.firstName} ${payload.lastName}`;
      const vereinsName = clubs.find((cl) => cl.id === form.clubId)?.name;
      toast(
        formMode === 'new'
          ? erfolg('Mitglied angelegt', `${memberName}${vereinsName ? ` ist jetzt im Verein ${vereinsName} eingetragen.` : ' ist jetzt eingetragen.'}`)
          : erfolg('Mitglied gespeichert', `Die Änderungen an ${memberName} sind gespeichert.`)
      );
      // Hinweise zur KM-Altersklasse (kommen nur, wenn Geburtsjahr oder Geschlecht geändert wurde)
      const ak = json.altersklassen as { geaendert?: number; teamsBetroffen?: { teamId: string; name: string }[] } | undefined;
      if (ak && (ak.geaendert || 0) > 0) {
        toast({
          title: 'KM-Altersklasse angepasst',
          description: `Die KM-Altersklasse von ${memberName} wurde in ${ak.geaendert} Meldung(en) angepasst.`,
        });
      }
      for (const t of ak?.teamsBetroffen ?? []) {
        toast({
          title: 'Bitte prüfen',
          description: `Achtung: ${memberName} passt jetzt nicht mehr zur Mannschaft ${t.name}. Bitte in der Mannschaftsverwaltung prüfen.`,
          variant: 'destructive',
        });
      }
      setIsFormOpen(false);
      await loadMembers();
    } catch (error: any) {
      toast(fehler('Mitglied nicht gespeichert', grundAus(error?.message, 'Speichern fehlgeschlagen.'), 'Bitte prüfe deine Eingaben und versuche es noch einmal.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!memberToDelete) return;
    setIsDeleting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Nicht angemeldet');
      const res = await fetch(`/api/members/${memberToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Löschen fehlgeschlagen');
      toast(erfolg('Mitglied entfernt', `${memberToDelete.name || 'Das Mitglied'} wurde aus der Liste entfernt.`));
      setMemberToDelete(null);
      await loadMembers();
    } catch (error: any) {
      toast(fehler('Mitglied nicht entfernt', grundAus(error?.message, 'Löschen fehlgeschlagen.'), 'Bitte versuche es noch einmal.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const canEdit = permissions.canEdit;
  // Einheitliche Liste: Mitgliedsnummer und Altersklassen immer anzeigen.
  const showMitgliedsnummer = true;

  return (
    <div className="space-y-4">
      {/* Anzahl-Anzeige oben */}
      {!loading && (
        <div className="flex items-center gap-2 text-sm">
          <span className="inline-flex items-center rounded-full bg-primary px-3 py-1 font-semibold text-primary-foreground">
            {filteredSorted.length}
          </span>
          <span className="text-muted-foreground">
            {filteredSorted.length === 1 ? 'Mitglied' : 'Mitglieder'}
            {searchTerm && members.length !== filteredSorted.length ? ` (von ${members.length})` : ''}
          </span>
        </div>
      )}

      {/* Kopfzeile: Suche + Anlegen */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Name oder Mitgliedsnummer…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8"
          />
        </div>
        {canEdit && (
          <Button onClick={openNew} className="w-full sm:w-auto">
            <PlusCircle className="mr-2 h-4 w-4" /> Mitglied anlegen
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Lade Mitglieder…
        </div>
      ) : filteredSorted.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {searchTerm ? 'Keine Treffer für die Suche.' : 'Noch keine Mitglieder vorhanden.'}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop: Tabelle */}
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="cursor-pointer px-3 py-2 text-left" onClick={() => handleSort('lastName')}>
                    <span className="inline-flex items-center gap-1">Name {sortIcon('lastName')}</span>
                  </th>
                  {showMitgliedsnummer && (
                    <th className="cursor-pointer px-3 py-2 text-left" onClick={() => handleSort('mitgliedsnummer')}>
                      <span className="inline-flex items-center gap-1">Mitgl.-Nr. {sortIcon('mitgliedsnummer')}</span>
                    </th>
                  )}
                  <th className="cursor-pointer px-3 py-2 text-left" onClick={() => handleSort('birthYear')}>
                    <span className="inline-flex items-center gap-1">Jg. {sortIcon('birthYear')}</span>
                  </th>
                  <th className="px-3 py-2 text-left">Geschl.</th>
                  <th className="cursor-pointer px-3 py-2 text-left" onClick={() => handleSort('clubName')}>
                    <span className="inline-flex items-center gap-1">Verein {sortIcon('clubName')}</span>
                  </th>
                  <th className="px-3 py-2 text-left">KM-AK Freihand</th>
                  <th className="px-3 py-2 text-left">KM-AK Auflage</th>
                  <th className="px-3 py-2 text-left">E-Mail</th>
                  <th className="px-3 py-2 text-left">Telefon</th>
                  <th className="px-3 py-2 text-left">Ort</th>
                  {canEdit && <th className="px-3 py-2 text-right">Aktionen</th>}
                </tr>
              </thead>
              <tbody>
                {filteredSorted.map((m) => {
                  const ak = ageClasses(m);
                  return (
                    <tr key={m.id} className="border-t hover:bg-muted/30">
                      <td className="px-3 py-2 font-medium">
                        {m.name || `${m.firstName || ''} ${m.lastName || ''}`.trim()}
                        {m.hinweis && (
                          <div className="text-xs font-normal text-amber-700 dark:text-amber-400 flex items-start gap-1 mt-0.5">
                            <span>⚠ {m.hinweis}</span>
                            <HelpTooltip iconClassName="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" text="Anmerkung zu diesem Mitglied. Du kannst sie über „Bearbeiten“ ändern oder löschen, zum Beispiel wenn geklärt ist, warum das Mitglied nicht in der Mitcom-Liste steht." />
                          </div>
                        )}
                      </td>
                      {showMitgliedsnummer && (
                        <td className="px-3 py-2">
                          {mitgliedsnummerAnzeige(m.mitgliedsnummer) || '—'}
                          {m.verbandsnummer && (
                            <div className="text-xs text-muted-foreground" title="Verbandsnummer vom Erstverein (Doppelmitglied)">
                              Verband: {mitgliedsnummerAnzeige(m.verbandsnummer)}
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-3 py-2">{m.birthYear || '—'}</td>
                      <td className="px-3 py-2">{m.gender === 'male' ? 'm' : m.gender === 'female' ? 'w' : '—'}</td>
                      <td className="px-3 py-2">{clubName(m.clubId)}</td>
                      <td className="px-3 py-2">{ak.freihand}</td>
                      <td className="px-3 py-2">{ak.auflage}</td>
                      <td className="px-3 py-2">{m.email || '—'}</td>
                      <td className="px-3 py-2">{m.telefon || m.mobil || m.phone || '—'}</td>
                      <td className="px-3 py-2">{m.ort ? `${m.plz || ''} ${m.ort}`.trim() : '—'}</td>
                      {canEdit && (
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(m)} aria-label="Bearbeiten">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setMemberToDelete(m)}
                              aria-label="Löschen"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobil: Karten */}
          <div className="space-y-3 md:hidden">
            {filteredSorted.map((m) => {
              const ak = ageClasses(m);
              return (
                <Card key={m.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {m.name || `${m.firstName || ''} ${m.lastName || ''}`.trim()}
                        </div>
                        <div className="text-sm text-muted-foreground">{clubName(m.clubId)}</div>
                        {m.hinweis && (
                          <div className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">⚠ {m.hinweis}</div>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(m)} aria-label="Bearbeiten">
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setMemberToDelete(m)} aria-label="Löschen">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                      <div>
                        <span className="text-muted-foreground">Jahrgang: </span>
                        {m.birthYear || '—'}
                      </div>
                      <div>
                        <span className="text-muted-foreground">Geschl.: </span>
                        {m.gender === 'male' ? 'm' : m.gender === 'female' ? 'w' : '—'}
                      </div>
                      {showMitgliedsnummer && (
                        <div className="col-span-2">
                          <span className="text-muted-foreground">Mitgl.-Nr.: </span>
                          {mitgliedsnummerAnzeige(m.mitgliedsnummer) || '—'}
                          {m.verbandsnummer && (
                            <span className="text-muted-foreground"> · Verband: {mitgliedsnummerAnzeige(m.verbandsnummer)}</span>
                          )}
                        </div>
                      )}
                      <div className="col-span-2">
                        <span className="text-muted-foreground">KM-Altersklasse: </span>
                        Freihand: {ak.freihand} · Auflage: {ak.auflage}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <p className="text-xs text-muted-foreground">
            {filteredSorted.length} {filteredSorted.length === 1 ? 'Mitglied' : 'Mitglieder'}
            {altersklassenHinweis ? ` · ${altersklassenHinweis}` : ''}
          </p>
        </>
      )}

      {/* Anlegen/Bearbeiten-Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{formMode === 'new' ? 'Mitglied anlegen' : 'Mitglied bearbeiten'}</DialogTitle>
            <DialogDescription>
              Name, Geburtsjahr und die übrigen Stammdaten gelten für RWK und Kreismeisterschaft gemeinsam.
              Ändern sich Geburtsjahr oder Geschlecht, wird die KM-Altersklasse in den bestehenden Meldungen
              der aktiven KM-Saisons angepasst. Meldungen aus anderen Saisons behalten ihre gespeicherte Altersklasse.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="firstName">Vorname *</Label>
                <Input
                  id="firstName"
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lastName">Nachname *</Label>
                <Input
                  id="lastName"
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="gender">Geschlecht *</Label>
                <Select
                  id="gender"
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as any })}
                >
                  <option value="male">männlich</option>
                  <option value="female">weiblich</option>
                  <option value="unknown">unbekannt</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="birthYear">Geburtsjahr</Label>
                <Input
                  id="birthYear"
                  type="number"
                  inputMode="numeric"
                  value={form.birthYear}
                  onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="clubId">Verein *</Label>
              <Select
                id="clubId"
                value={form.clubId}
                onChange={(e) => setForm({ ...form, clubId: e.target.value })}
              >
                <option value="">— Verein wählen —</option>
                {clubOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.id}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="mitgliedsnummer">Mitgliedsnummer</Label>
              <Input
                id="mitgliedsnummer"
                value={form.mitgliedsnummer}
                onChange={(e) => setForm({ ...form, mitgliedsnummer: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="verbandsnummer" className="inline-flex items-center gap-1">
                Verbandsnummer (nur bei Doppelmitgliedern)
                <HelpTooltip text="Wer in zwei Vereinen Mitglied ist, hat in Mitcom zwei Nummern: die Verbandsnummer vom Erstverein und die Mitgliedsnummer im eigenen Verein. Oben steht immer die Nummer deines Vereins, hier die vom Erstverein. Bei allen anderen bleibt das Feld leer." />
              </Label>
              <Input
                id="verbandsnummer"
                value={form.verbandsnummer}
                placeholder="Nummer vom Erstverein, sonst leer lassen"
                onChange={(e) => setForm({ ...form, verbandsnummer: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="hinweis" className="inline-flex items-center gap-1">
                Anmerkung
                <HelpTooltip text="Freier Hinweis zum Mitglied, er steht in der Liste unter dem Namen. Zum Beispiel: gekündigt zum 31.12., Startrecht für anderen Verein. Leer lassen, wenn es nichts zu vermerken gibt." />
              </Label>
              <Input
                id="hinweis"
                value={form.hinweis}
                maxLength={300}
                placeholder="optional"
                onChange={(e) => setForm({ ...form, hinweis: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="email">E-Mail</Label>
                <Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="telefon">Telefon</Label>
                <Input id="telefon" value={form.telefon} onChange={(e) => setForm({ ...form, telefon: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="mobil">Mobil</Label>
                <Input id="mobil" value={form.mobil} onChange={(e) => setForm({ ...form, mobil: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="strasse">Straße</Label>
                <Input id="strasse" value={form.strasse} onChange={(e) => setForm({ ...form, strasse: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="plz">PLZ</Label>
                <Input id="plz" value={form.plz} onChange={(e) => setForm({ ...form, plz: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ort">Ort</Label>
                <Input id="ort" value={form.ort} onChange={(e) => setForm({ ...form, ort: e.target.value })} />
              </div>
            </div>

            {formMode === 'new' && (
              <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
                Hinweis: Die Zuordnung zu einer RWK-Mannschaft erfolgt über die
                Mannschaftsverwaltung. Hier werden nur die Stammdaten angelegt.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFormOpen(false)} disabled={isSubmitting}>
              Abbrechen
            </Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Löschen-Dialog (Soft-Delete) */}
      <AlertDialog open={!!memberToDelete} onOpenChange={(open) => !open && setMemberToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mitglied entfernen?</AlertDialogTitle>
            <AlertDialogDescription>
              {memberToDelete?.name || 'Dieses Mitglied'} wird deaktiviert und aus allen RWK-Mannschaften
              und KM-Mannschaften entfernt, in denen es eingetragen ist. Bereits erfasste Ergebnisse und
              Meldungen bleiben erhalten. Wird das Mitglied später wieder aktiviert, kommt es nicht
              automatisch zurück in die Mannschaften. Der Vorgang wird protokolliert.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Entfernen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default MemberList;
