"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { UserCog, Loader2, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Club, UserPermission } from '@/types/rwk';
import { db } from '@/lib/firebase/config';
import { collection, query, orderBy, doc, setDoc, updateDoc, getDocFromServer, Timestamp } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { AdminLadeFehler, ladeFehlerText } from '../_components/admin-lade-fehler';
import { buildPermissionChanges, formFieldsFromPermission, NO_CLUB_ROLE, type ExistingPermission } from '@/lib/utils/user-permission-update';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { UserList } from './user-list';
import { UserTroubleshooting } from './user-troubleshooting';
import Link from 'next/link';

const CLUBS_COLLECTION = "clubs";
const USER_PERMISSIONS_COLLECTION = "user_permissions";

// Neue 3-Tier-Architektur
const PLATFORM_ROLES = [
  { value: 'SUPER_ADMIN', label: '🔥 Super Admin (Vollzugriff)' },
  { value: 'NO_PLATFORM_ROLE', label: 'Keine Platform-Rolle' },
];

const KV_ROLES = [
  { value: 'KV_WETTKAMPFLEITER', label: '🏆 KV-Wettkampfleiter (RWK + KM Vollzugriff)' },
  { value: 'KV_KM_ORGA', label: '📋 KV-KM-Orga (nur KM-System)' },
  { value: 'NO_KV_ROLE', label: 'Keine KV-Rolle' },
];

const CLUB_ROLES = [
  { value: 'SPORTLEITER', label: '🎯 Sportleiter (RWK + KM Vollzugriff)' },
  { value: 'MANNSCHAFTSFUEHRER', label: '🏹 Mannschaftsführer (Ergebnisse eingeben)' },
  { value: 'NO_CLUB_ROLE', label: 'Keine Club-Rolle' },
];

interface UserPermissionFormData {
  uid: string;
  email: string;
  displayName: string;
  platformRole: string;
  kvRole: string;
  selectedClubId: string;
  clubRole: string;
  selectedClubIds: string[];
  /** Rolle je Verein (clubId -> Rolle) */
  clubRolesByClub: Record<string, string>;
  emailVerifiedByAdmin: boolean;
}

export default function AdminUserManagementPage() {
  const { user: adminUser } = useAuth();
  const { toast } = useToast();

  const [formData, setFormData] = useState<UserPermissionFormData>({
    uid: '',
    email: '',
    displayName: '',
    platformRole: 'NO_PLATFORM_ROLE',
    kvRole: 'NO_KV_ROLE',
    selectedClubId: '',
    clubRole: 'NO_CLUB_ROLE',
    selectedClubIds: [],
    clubRolesByClub: {},
    emailVerifiedByAdmin: false,
  });
  
  const [allClubs, setAllClubs] = useState<Club[]>([]);
  const [isLoadingClubs, setIsLoadingClubs] = useState(true);
  const [clubsError, setClubsError] = useState<string | null>(null);
  const [clubsReloadKey, setClubsReloadKey] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [activeTab, setActiveTab] = useState("list");
  // UID, für die der bestehende Stand sicher vom Server geladen wurde (Speichern nur dann erlaubt)
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  useEffect(() => {
    const fetchClubs = async () => {
      setIsLoadingClubs(true);
      setClubsError(null);
      try {
        const clubsSnapshot = await getDocsRobust(query(collection(db, CLUBS_COLLECTION), orderBy("name", "asc")));
        const fetchedClubs = clubsSnapshot.docs.map(docData => ({ id: docData.id, ...docData.data() } as Club));
        setAllClubs(fetchedClubs.filter(c => c.id && typeof c.id === 'string' && c.id.trim() !== ""));
      } catch (error) {
        logError("Error fetching clubs for user management:", error);
        setClubsError(ladeFehlerText(error));
      } finally {
        setIsLoadingClubs(false);
      }
    };
    fetchClubs();
  }, [clubsReloadKey]);

  const fetchAndSetExistingPermissions = useCallback(async (uidToFetch: string) => {
    if (!uidToFetch.trim()) {
      setFormData(prev => ({
        ...prev, email: '', displayName: '', platformRole: 'NO_PLATFORM_ROLE', kvRole: 'NO_KV_ROLE', clubRole: 'NO_CLUB_ROLE', selectedClubId: '',
      }));
      return;
    }
    setIsFetchingDetails(true);
    setDetailsError(null);
    try {
      const userPermDocRef = doc(db, USER_PERMISSIONS_COLLECTION, uidToFetch.trim());
      // Vom Server lesen: ein Cache-Treffer "nicht vorhanden" würde sonst zum Überschreiben führen
      const docSnap = await getDocFromServer(userPermDocRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as UserPermission;
        const felder = formFieldsFromPermission(data as unknown as ExistingPermission);
        
        setFormData({
          uid: uidToFetch.trim(),
          email: data.email || '',
          displayName: data.displayName || '',
          platformRole: felder.platformRole,
          kvRole: felder.kvRole,
          clubRole: NO_CLUB_ROLE, // Standardrolle für neu gewählte Vereine
          selectedClubId: data.clubId || felder.selectedClubIds[0] || '',
          selectedClubIds: felder.selectedClubIds,
          clubRolesByClub: felder.clubRolesByClub,
          emailVerifiedByAdmin: felder.emailVerifiedByAdmin,
        });
        setLoadedUid(uidToFetch.trim());
        toast({title: "Benutzerdaten geladen", description: `Berechtigungen für UID ${uidToFetch.trim()} geladen.`});
      } else {
        setFormData(prev => ({
          ...prev, uid: uidToFetch.trim(), email: '', displayName: '', platformRole: 'NO_PLATFORM_ROLE', kvRole: 'NO_KV_ROLE', clubRole: 'NO_CLUB_ROLE', selectedClubId: '',
          selectedClubIds: [], clubRolesByClub: {}, emailVerifiedByAdmin: false,
        }));
        setLoadedUid(uidToFetch.trim());
        toast({title: "Neuer Benutzer?", description: `Keine Berechtigungen für UID ${uidToFetch.trim()} gefunden. Bitte E-Mail und Anzeigenamen eintragen.`, variant: "default"});
      }
    } catch (error) {
      logError("Error fetching existing user permissions:", error);
      setLoadedUid(null);
      setDetailsError(ladeFehlerText(error));
      toast({ title: "Fehler", description: "Konnte bestehende Berechtigungen nicht vom Server laden. Speichern ist gesperrt.", variant: "destructive"});
    } finally {
      setIsFetchingDetails(false);
    }
  }, [toast]);
  
  useEffect(() => {
    if (formData.uid.trim().length >= 20) { 
      fetchAndSetExistingPermissions(formData.uid);
    } else if (formData.uid.trim().length === 0) {
        setFormData(prev => ({
        ...prev, email: '', displayName: '', platformRole: 'NO_PLATFORM_ROLE', kvRole: 'NO_KV_ROLE', clubRole: 'NO_CLUB_ROLE', selectedClubId: '',
      }));
    }
  }, [formData.uid, fetchAndSetExistingPermissions]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmitPermissions = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adminUser || adminUser.email !== "admin@rwk-einbeck.de") {
      toast({ title: "Nicht autorisiert", variant: "destructive" }); return;
    }
    if (!formData.uid.trim()) {
      toast({ title: "UID fehlt", description: "Bitte User-ID (UID) eingeben.", variant: "destructive" }); return;
    }
    if (!formData.email.trim()) {
      toast({ title: "E-Mail fehlt", description: "Bitte E-Mail des Benutzers eingeben.", variant: "destructive" }); return;
    }

    const uid = formData.uid.trim();
    if (loadedUid !== uid) {
      toast({ title: "Bestehende Daten nicht geladen", description: "Die vorhandenen Berechtigungen dieser UID wurden noch nicht vom Server geladen. Bitte warten oder die UID erneut eingeben.", variant: "destructive" }); return;
    }

    // Validierung: Club-Rollen oder KV-Rollen mit Vereinen benötigen Vereinszuweisung
    const hasClubRole = formData.selectedClubIds.some(id => (formData.clubRolesByClub[id] || NO_CLUB_ROLE) !== NO_CLUB_ROLE);
    const hasKvRole = formData.kvRole !== 'NO_KV_ROLE';
    const hasSelectedClubs = formData.selectedClubIds.length > 0;
    
    if ((hasClubRole || hasKvRole) && !hasSelectedClubs) {
      const roleType = hasClubRole ? 'Club-Rolle' : `KV-Rolle '${formData.kvRole}'`;
      toast({ title: "Fehlende Vereinszuweisung", description: `${roleType} benötigt mindestens einen Verein.`, variant: "destructive" }); return;
    }

    setIsSubmitting(true);
    try {
      const userPermissionRef = doc(db, USER_PERMISSIONS_COLLECTION, uid);

      // Bestehenden Stand frisch vom Server lesen (nicht aus dem Cache)
      const existingDoc = await getDocFromServer(userPermissionRef);
      const existing = existingDoc.exists() ? (existingDoc.data() as ExistingPermission) : null;

      const { changes, setEmailVerifiedAt } = buildPermissionChanges({
        uid,
        email: formData.email.trim(),
        displayName: formData.displayName.trim(),
        form: {
          platformRole: formData.platformRole,
          kvRole: formData.kvRole,
          clubRolesByClub: formData.clubRolesByClub,
          selectedClubIds: formData.selectedClubIds,
          emailVerifiedByAdmin: formData.emailVerifiedByAdmin,
        },
        existing,
      });

      if (existing && Object.keys(changes).length === 0) {
        toast({ title: "Keine Änderungen", description: "Es gab nichts zu speichern." });
        return;
      }

      const now = Timestamp.now();
      const writeData: Record<string, any> = { ...changes, lastUpdated: now, updatedAt: now };
      if (setEmailVerifiedAt) writeData.emailVerifiedAt = now;

      if (existing) {
        // updateDoc ersetzt nur die genannten Felder (Maps wie clubRoles komplett, damit abgewählte Vereine entfallen)
        await updateDoc(userPermissionRef, writeData);
      } else {
        await setDoc(userPermissionRef, { ...writeData, migrationVersion: '1.5.9' }, { merge: true });
      }
            toast({ title: "✅ Berechtigungen gespeichert", description: `3-Tier-Rollen für ${formData.email} erfolgreich gespeichert.` });
      
      // Form zurücksetzen
      setFormData({
        uid: '', email: '', displayName: '', 
        platformRole: 'NO_PLATFORM_ROLE', kvRole: 'NO_KV_ROLE', clubRole: 'NO_CLUB_ROLE',
        selectedClubId: '', selectedClubIds: [], clubRolesByClub: {}, emailVerifiedByAdmin: false,
      });
      setLoadedUid(null);
      
      setRefreshTrigger(prev => prev + 1);

    } catch (error: any) {
      logError("Error saving permissions:", error);
      toast({ title: "Fehler beim Speichern", description: error.message || "Unbekannter Fehler.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const handleEditUser = (user: UserPermission) => {
    const felder = formFieldsFromPermission(user as unknown as ExistingPermission);
    
    setFormData({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      platformRole: felder.platformRole,
      kvRole: felder.kvRole,
      clubRole: NO_CLUB_ROLE,
      selectedClubId: user.clubId || felder.selectedClubIds[0] || '',
      selectedClubIds: felder.selectedClubIds,
      clubRolesByClub: felder.clubRolesByClub,
      emailVerifiedByAdmin: felder.emailVerifiedByAdmin,
    });
    // Der Stand stammt aus der Liste; gespeichert wird erst, wenn der Server-Stand der UID geladen ist
    // (der Effekt auf formData.uid lädt ihn).
    setActiveTab("edit");
  };
  
  if (!adminUser) { // Einfache Ladeanzeige, bis Admin-User geladen ist
    return <div className="flex justify-center items-center py-12"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>;
  }

  return (
    <div className="px-2 md:px-4 space-y-8">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <UserCog className="h-6 md:h-8 w-6 md:w-8 text-primary" />
          <h1 className="text-xl md:text-3xl font-bold text-primary">Benutzerverwaltung</h1>
        </div>
        <Link href="/admin">
          <Button variant="outline" className="w-full md:w-auto">
            Zurück zum Dashboard
          </Button>
        </Link>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-6">
          <TabsTrigger value="list" className="text-xs md:text-sm">Übersicht</TabsTrigger>
          <TabsTrigger value="edit" className="text-xs md:text-sm">🎯 Benutzer verwalten</TabsTrigger>
          <TabsTrigger value="troubleshooting" className="text-xs md:text-sm">🔧 Troubleshooting</TabsTrigger>
        </TabsList>

        <TabsContent value="troubleshooting" className="space-y-4">
          <UserTroubleshooting />
        </TabsContent>

        <TabsContent value="edit" className="space-y-4">
          {clubsError && <AdminLadeFehler titel="Vereine konnten nicht geladen werden" meldung={clubsError} onRetry={() => setClubsReloadKey(k => k + 1)} />}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl text-primary">🎯 Benutzerverwaltung</CardTitle>
              <CardDescription>
                Benutzer anlegen und Rollen zuweisen. Kombiniert Erstellung und Rollenverwaltung in einem Formular.<br/>
                <strong>Platform-Rollen:</strong> System-weite Berechtigungen (SUPER_ADMIN)<br/>
                <strong>KV-Rollen:</strong> Kreisverband-Berechtigungen (KV_WETTKAMPFLEITER)<br/>
                <strong>Club-Rollen:</strong> Vereins-spezifische Rollen (SPORTLEITER, MANNSCHAFTSFÜHRER)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitPermissions} className="space-y-6">
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="uid">User-ID (UID) des Benutzers</Label>
                    <Input id="uid" name="uid" type="text" placeholder="UID aus Firebase Authentication" value={formData.uid} onChange={handleInputChange} required className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">E-Mail des Benutzers</Label>
                    <Input id="email" name="email" type="email" placeholder="E-Mail (aus Firebase Auth)" value={formData.email} onChange={handleInputChange} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="displayName">Anzeigename (Optional)</Label>
                    <Input id="displayName" name="displayName" type="text" placeholder="Vorname Nachname" value={formData.displayName} onChange={handleInputChange} />
                  </div>
                </div>
                
                {isFetchingDetails && <div className="flex items-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Lade bestehende Berechtigungen...</div>}

                {/* 3-Tier-Rollen-System */}
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="platformRoleSelect">🌐 Platform-Rolle</Label>
                    <Select 
                      value={formData.platformRole} 
                      onValueChange={(value) => setFormData(prev => ({ ...prev, platformRole: value }))}
                    >
                      <SelectTrigger id="platformRoleSelect"><SelectValue placeholder="Platform-Rolle" /></SelectTrigger>
                      <SelectContent>
                        {PLATFORM_ROLES.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-1.5">
                    <Label htmlFor="kvRoleSelect">🏆 KV-Rolle</Label>
                    <Select 
                      value={formData.kvRole} 
                      onValueChange={(value) => setFormData(prev => ({ ...prev, kvRole: value }))}
                    >
                      <SelectTrigger id="kvRoleSelect"><SelectValue placeholder="KV-Rolle" /></SelectTrigger>
                      <SelectContent>
                        {KV_ROLES.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-1.5">
                    <Label htmlFor="clubRoleSelect">🎯 Standard-Club-Rolle für neu gewählte Vereine</Label>
                    <Select 
                      value={formData.clubRole} 
                      onValueChange={(value) => setFormData(prev => ({ ...prev, clubRole: value }))}
                    >
                      <SelectTrigger id="clubRoleSelect"><SelectValue placeholder="Club-Rolle" /></SelectTrigger>
                      <SelectContent>
                        {CLUB_ROLES.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label>🏠 Vereine auswählen (Multi-Verein)</Label>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const allClubIds = allClubs.map(club => club.id);
                            setFormData(prev => ({
                              ...prev,
                              selectedClubIds: allClubIds,
                              clubRolesByClub: Object.fromEntries(allClubIds.map(id => [id, prev.clubRolesByClub[id] ?? prev.clubRole])),
                              selectedClubId: allClubIds.length > 0 ? allClubIds[0] : ''
                            }));
                          }}
                          className="text-xs"
                        >
                          Alle auswählen
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFormData(prev => ({
                              ...prev,
                              selectedClubIds: [],
                              selectedClubId: ''
                            }));
                          }}
                          className="text-xs"
                        >
                          Alle abwählen
                        </Button>
                      </div>
                    </div>
                    <div className="border rounded-md p-3 max-h-40 overflow-y-auto">
                      {allClubs.map(club => (
                        <div key={club.id} className="flex items-center space-x-2 py-1">
                          <input 
                            type="checkbox" 
                            id={`club-${club.id}`}
                            checked={formData.selectedClubIds.includes(club.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormData(prev => ({ 
                                  ...prev, 
                                  selectedClubIds: [...prev.selectedClubIds, club.id],
                                  clubRolesByClub: { ...prev.clubRolesByClub, [club.id]: prev.clubRolesByClub[club.id] ?? prev.clubRole },
                                  selectedClubId: prev.selectedClubIds.length === 0 ? club.id : prev.selectedClubId
                                }));
                              } else {
                                const newIds = formData.selectedClubIds.filter(id => id !== club.id);
                                setFormData(prev => ({ 
                                  ...prev, 
                                  selectedClubIds: newIds,
                                  selectedClubId: newIds.length > 0 ? newIds[0] : ''
                                }));
                              }
                            }}
                            className="rounded"
                          />
                          <Label htmlFor={`club-${club.id}`} className="text-sm cursor-pointer">
                            {club.name}
                          </Label>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Club-Rollen und KV-Rollen benötigen mindestens einen Verein. Erster Verein = Hauptverein.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="emailVerifiedByAdmin" checked={formData.emailVerifiedByAdmin} onChange={(e) => setFormData(prev => ({ ...prev, emailVerifiedByAdmin: e.target.checked }))} className="rounded" />
                  <Label htmlFor="emailVerifiedByAdmin" className="text-sm cursor-pointer">E-Mail durch Admin als verifiziert markieren</Label>
                </div>
                {detailsError && <AdminLadeFehler titel="Bestehende Berechtigungen nicht geladen" meldung={detailsError} onRetry={() => fetchAndSetExistingPermissions(formData.uid)} />}
                
                <Button type="submit" className="w-full" disabled={isSubmitting || isLoadingClubs || !!clubsError || !formData.uid.trim() || isFetchingDetails || loadedUid !== formData.uid.trim()}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Berechtigungen speichern
                </Button>
              </form>
            </CardContent>
            <CardFooter>
              <p className="text-xs text-muted-foreground">
                Stellen Sie sicher, dass die UID, E-Mail und der Anzeigename mit den Daten des Benutzers in Firebase Authentication übereinstimmen, um Verwirrung zu vermeiden.
                Die hier gespeicherten E-Mail/Namen dienen nur der einfacheren Identifizierung in der `user_permissions`-Tabelle und überschreiben nicht die Auth-Daten.
              </p>
            </CardFooter>
          </Card>
        </TabsContent>
        
        <TabsContent value="list">
          <UserList 
            clubs={allClubs} 
            onEditUser={handleEditUser} 
            refreshTrigger={refreshTrigger} 
          />
        </TabsContent>
        

      </Tabs>

      <Accordion type="single" collapsible className="w-full" defaultValue="anleitung-benutzeranlage">
        <AccordionItem value="anleitung-benutzeranlage">
          <AccordionTrigger className="text-lg font-semibold text-primary hover:no-underline">
            <HelpCircle className="mr-2 h-5 w-5" /> Anleitung: Benutzer anlegen & Berechtigungen zuweisen
          </AccordionTrigger>
          <AccordionContent>
            <div className="p-4 bg-muted/30 rounded-md space-y-3 text-sm">
              <p className="font-semibold">Workflow zur Benutzerverwaltung:</p>
              <ol className="list-decimal list-inside space-y-2 pl-4">
                <li>
                  <strong>Schritt 1: Benutzer in Firebase Authentication anlegen (Manuell durch Super-Admin):</strong>
                  <ul className="list-disc list-inside pl-6 text-xs text-muted-foreground space-y-1">
                    <li>Gehe zur <a href="https://console.firebase.google.com/" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">Firebase Konsole</a> deines Projekts.</li>
                    <li>Navigiere zu "Authentication" → Tab "Users".</li>
                    <li>Klicke auf "Add user".</li>
                    <li>Gib die E-Mail-Adresse und ein initiales Passwort für den neuen Benutzer ein. Lege optional einen Anzeigenamen fest.</li>
                    <li>Nach dem Erstellen: <strong>Kopiere die User-ID (UID)</strong> dieses neuen Benutzers. Diese ist entscheidend.</li>
                  </ul>
                </li>
                <li>
                  <strong>Schritt 2: Berechtigungen in dieser App zuweisen:</strong>
                  <ul className="list-disc list-inside pl-6 text-xs text-muted-foreground space-y-1">
                    <li>Wechsle zum Tab "Neuen Benutzer erstellen".</li>
                    <li>Gib die kopierte <strong>User-ID (UID)</strong> in das entsprechende Feld ein.</li>
                    <li>Gib die <strong>E-Mail</strong> und den <strong>Anzeigenamen</strong> des Benutzers ein.</li>
                    <li>Wähle die gewünschte Rolle (z.B. "Vereinsvertreter", "Mannschaftsführer").</li>
                    <li>Wähle den Verein aus, den der Benutzer verwalten darf.</li>
                    <li>Klicke auf "Berechtigungen speichern".</li>
                  </ul>
                </li>
                <li>
                  <strong>Schritt 3: Benutzer informieren:</strong> Teile dem Benutzer seine Anmeldedaten (E-Mail und initiales Passwort) mit und weise ihn darauf hin, sein Passwort nach dem ersten Login zu ändern.
                </li>
              </ol>
              <p className="mt-4 text-amber-700 font-medium">
                <strong>Hinweis:</strong> Da Sie den kostenlosen Spark-Plan verwenden, ist die automatische Benutzererstellung nicht verfügbar. Sie müssen Benutzer manuell in der Firebase Console erstellen und dann hier die Berechtigungen zuweisen.
              </p>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
