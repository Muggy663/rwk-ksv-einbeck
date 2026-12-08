// src/components/admin/SubstitutionDialog.tsx
"use client";

import { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { collection, query, where, serverTimestamp, doc, writeBatch, arrayRemove, arrayUnion } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import type { Team, Shooter, TeamSubstitution, UserPermission, FirestoreLeagueSpecificDiscipline } from '@/types/rwk';
import { UserCircle, Users, AlertCircle, Search } from 'lucide-react';

interface SubstitutionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  team: Team;
  userPermission: UserPermission;
  onSubstitutionCreated: () => void;
}

export function SubstitutionDialog({ 
  isOpen, 
  onClose, 
  team, 
  userPermission, 
  onSubstitutionCreated 
}: SubstitutionDialogProps) {
  const { toast } = useToast();
  
  const [currentShooters, setCurrentShooters] = useState<Shooter[]>([]);
  const [availableShooters, setAvailableShooters] = useState<Shooter[]>([]);
  const [selectedOriginalShooter, setSelectedOriginalShooter] = useState<string>('');
  const [selectedReplacementShooter, setSelectedReplacementShooter] = useState<string>('');
  const [fromRound, setFromRound] = useState<number>(1);
  const [substitutionType, setSubstitutionType] = useState<'individual_to_team' | 'new_shooter'>('new_shooter');
  const [reason, setReason] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  // Ladefehler: Speichern bleibt gesperrt, nie mit leerer Schützenliste weitermachen
  const [loadError, setLoadError] = useState<string | null>(null);
  const [replacementSearchTerm, setReplacementSearchTerm] = useState('');

  // Lade aktuelle Mannschaftsschützen und verfügbare Ersatzschützen
  useEffect(() => {
    if (isOpen && team.id) {
      loadShootersData();
    }
  }, [isOpen, team.id]);

  const loadShootersData = async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      // Lade aktuelle Mannschaftsschützen
      if (team.shooterIds && team.shooterIds.length > 0) {
        const shootersQuery = query(
          collection(db, 'shooters'),
          where('__name__', 'in', team.shooterIds)
        );
        const shootersSnapshot = await getDocsRobust(shootersQuery);
        const teamShooters = shootersSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as Shooter));
        setCurrentShooters(teamShooters);
      }

      // Lade verfügbare Schützen (alle Schützen des Vereins, die nicht in der Mannschaft sind)
      const allShootersQuery = query(
        collection(db, 'shooters'),
        where('clubId', '==', team.clubId)
      );
      const allShootersSnapshot = await getDocsRobust(allShootersQuery);
      const allShooters = allShootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Shooter));

      // Filtere Schützen, die nicht bereits in der Mannschaft sind
      const available = allShooters.filter(shooter => 
        !team.shooterIds.includes(shooter.id)
      );
      setAvailableShooters(available);

    } catch (error) {
      logError('Fehler beim Laden der Schützen:', error);
      setCurrentShooters([]);
      setAvailableShooters([]);
      setLoadError('Schützen konnten nicht geladen werden.');
      toast({
        title: 'Fehler',
        description: 'Schützen konnten nicht geladen werden.',
        variant: 'destructive'
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedOriginalShooter || !selectedReplacementShooter || !fromRound || !reason.trim()) {
      toast({
        title: 'Fehlende Angaben',
        description: 'Bitte füllen Sie alle Pflichtfelder aus.',
        variant: 'destructive'
      });
      return;
    }

    if (selectedOriginalShooter === selectedReplacementShooter) {
      toast({
        title: 'Ungültige Auswahl',
        description: 'Ursprünglicher und Ersatzschütze können nicht identisch sein.',
        variant: 'destructive'
      });
      return;
    }

    setIsLoading(true);
    try {
      const originalShooter = currentShooters.find(s => s.id === selectedOriginalShooter);
      const replacementShooter = availableShooters.find(s => s.id === selectedReplacementShooter);

      if (!originalShooter || !replacementShooter) {
        throw new Error('Schützen nicht gefunden');
      }

      // Erstelle Substitution-Eintrag
      const substitution: Omit<TeamSubstitution, 'id'> = {
        teamId: team.id,
        teamName: team.name,
        leagueId: team.leagueId || '',
        competitionYear: team.competitionYear,
        originalShooterId: selectedOriginalShooter,
        originalShooterName: originalShooter.name,
        replacementShooterId: selectedReplacementShooter,
        replacementShooterName: replacementShooter.name,
        substitutionDate: new Date(),
        fromRound: fromRound,
        type: substitutionType,
        reason: reason.trim(),
        createdByUserId: userPermission.uid,
        createdByUserName: userPermission.displayName || userPermission.email,
        createdAt: new Date()
      };

      // Alle Schreibvorgänge in EINEM Batch mit vorab erzeugten IDs
      // (bei Abbruch oder Wiederholung entsteht nichts doppelt, nichts bleibt halb geschrieben)
      const batch = writeBatch(db);
      const substitutionRef = doc(collection(db, 'team_substitutions'));
      let anzahlUebertragen = 0;

      // Bei Einzelschütze → Team: Ergebnisse übertragen (Einzelergebnisse liegen in rwk_scores_<Jahr>_<Disziplin>)
      if (substitutionType === 'individual_to_team') {
        if (!team.leagueType) {
          throw new Error('Die Disziplin der Mannschaft ist unbekannt. Ergebnisse können nicht übertragen werden.');
        }
        const scoresCollection = getSeasonSpecificScoresCollection(team.competitionYear, team.leagueType as FirestoreLeagueSpecificDiscipline);
        if (scoresCollection.endsWith('_UNKNOWN')) {
          throw new Error('Die Disziplin der Mannschaft ist unbekannt. Ergebnisse können nicht übertragen werden.');
        }
        // Lade Einzelschützen-Ergebnisse vor dem angegebenen Durchgang (Fehler brechen ab, kein leeres Ergebnis)
        const individualScoresSnapshot = await getDocsRobust(query(
          collection(db, scoresCollection),
          where('shooterId', '==', selectedReplacementShooter),
          where('competitionYear', '==', team.competitionYear)
          // Durchgang wird unten im Speicher gefiltert: "durchgang <" bräuchte einen eigenen Firestore-Index
        ));
        const transferredResults: any[] = [];
        individualScoresSnapshot.docs.forEach(scoreDoc => {
          const scoreData = scoreDoc.data();
          if (!(typeof scoreData.durchgang === 'number' && scoreData.durchgang < fromRound)) return;
          // Feste ID aus der Original-ID: gleiche Übertragung erzeugt nie ein zweites Dokument
          const newTeamScoreRef = doc(db, scoresCollection, `transfer_${team.id}_${scoreDoc.id}`);
          batch.set(newTeamScoreRef, {
            ...scoreData,
            teamId: team.id,
            teamName: team.name,
            leagueId: team.leagueId,
            originalIndividualScoreId: scoreDoc.id,
            transferredAt: serverTimestamp(),
            transferredBy: userPermission.uid,
            scoreInputType: 'transferred' // Markiere als übertragen
          });
          transferredResults.push({ id: scoreDoc.id, ...scoreData });
        });
        anzahlUebertragen = transferredResults.length;
        substitution.transferredResults = transferredResults;
      }

      // Substitution speichern
      batch.set(substitutionRef, {
        ...substitution,
        substitutionDate: serverTimestamp(),
        createdAt: serverTimestamp()
      });

      // Team aktualisieren: nur die betroffenen Schützen-IDs ändern (kein Überschreiben der ganzen Liste).
      // arrayUnion und arrayRemove auf demselben Feld gehen nicht in einem update, daher zwei Schreibvorgänge.
      const teamRef = doc(db, 'rwk_teams', team.id);
      batch.update(teamRef, {
        shooterIds: arrayUnion(selectedReplacementShooter),
        // Markiere Substitution für zukünftige Ergebnis-Eingaben
        substitutions: arrayUnion({
          originalShooterId: selectedOriginalShooter,
          replacementShooterId: selectedReplacementShooter,
          fromRound: fromRound,
          substitutionDate: new Date(),
          active: true
        })
      });
      batch.update(teamRef, { shooterIds: arrayRemove(selectedOriginalShooter) });

      // Schützen-teamIds aktualisieren
      batch.update(doc(db, 'shooters', selectedOriginalShooter), { teamIds: arrayRemove(team.id) });
      batch.update(doc(db, 'shooters', selectedReplacementShooter), { teamIds: arrayUnion(team.id) });

      await batch.commit();

      const successMessage = substitutionType === 'individual_to_team' && anzahlUebertragen > 0
        ? `${replacementShooter.name} ersetzt ${originalShooter.name} ab DG${fromRound}. ${anzahlUebertragen} Ergebnis(se) wurden übertragen.`
        : `${replacementShooter.name} ersetzt ${originalShooter.name} ab DG${fromRound}.`;
      
      toast({
        title: 'Ersatzschütze hinzugefügt',
        description: successMessage
      });
      if (substitutionType === 'individual_to_team' && anzahlUebertragen === 0) {
        toast({
          title: 'Warnung: keine Ergebnisse übertragen',
          description: `Für ${replacementShooter.name} wurden vor DG${fromRound} keine Einzelergebnisse gefunden. Es wurde nichts übertragen. Bitte prüfen.`,
          variant: 'destructive',
          duration: 15000
        });
      }

      onSubstitutionCreated();
      onClose();
      resetForm();

    } catch (error) {
      logError('Fehler beim Erstellen der Substitution:', error);
      toast({
        title: 'Fehler',
        description: error instanceof Error && error.message ? `Ersatzschütze konnte nicht hinzugefügt werden: ${error.message}` : 'Ersatzschütze konnte nicht hinzugefügt werden.',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedOriginalShooter('');
    setSelectedReplacementShooter('');
    setFromRound(1);
    setSubstitutionType('new_shooter');
    setReason('');
    setReplacementSearchTerm('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <Users className="mr-2 h-5 w-5" />
            Ersatzschütze hinzufügen
          </DialogTitle>
          <DialogDescription>
            Mannschaft: {team.name}
          </DialogDescription>
        </DialogHeader>

        {loadError && !isLoadingData ? (
          <div className="space-y-3 py-6 text-center">
            <p className="text-sm text-destructive">{loadError} Speichern ist gesperrt.</p>
            <Button type="button" onClick={() => loadShootersData()}>Erneut versuchen</Button>
          </div>
        ) : isLoadingData ? (
          <div className="flex justify-center py-8">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
              <p className="text-sm text-muted-foreground">Lade Schützen...</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="originalShooter">Ausfallender Schütze *</Label>
              <Select value={selectedOriginalShooter} onValueChange={setSelectedOriginalShooter}>
                <SelectTrigger>
                  <SelectValue placeholder="Schütze auswählen" />
                </SelectTrigger>
                <SelectContent>
                  {currentShooters.map(shooter => (
                    <SelectItem key={shooter.id} value={shooter.id}>
                      <div className="flex items-center">
                        <UserCircle className="mr-2 h-4 w-4" />
                        {shooter.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="replacementShooter">Ersatzschütze *</Label>
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Name suchen..."
                    value={replacementSearchTerm}
                    onChange={(e) => setReplacementSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={selectedReplacementShooter} onValueChange={setSelectedReplacementShooter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Ersatzschütze auswählen" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableShooters
                      .filter(s => {
                        if (!replacementSearchTerm) return true;
                        const term = replacementSearchTerm.toLowerCase();
                        return s.name?.toLowerCase().includes(term) ||
                          s.firstName?.toLowerCase().includes(term) ||
                          s.lastName?.toLowerCase().includes(term);
                      })
                      .map(shooter => (
                        <SelectItem key={shooter.id} value={shooter.id}>
                          <div className="flex items-center">
                            <UserCircle className="mr-2 h-4 w-4" />
                            {shooter.firstName && shooter.lastName
                              ? `${shooter.firstName} ${shooter.lastName}`
                              : shooter.name}
                          </div>
                        </SelectItem>
                      ))}
                    {availableShooters.filter(s => {
                      if (!replacementSearchTerm) return true;
                      const term = replacementSearchTerm.toLowerCase();
                      return s.name?.toLowerCase().includes(term) ||
                        s.firstName?.toLowerCase().includes(term) ||
                        s.lastName?.toLowerCase().includes(term);
                    }).length === 0 && (
                      <div className="px-3 py-2 text-sm text-muted-foreground">
                        Keine Schützen gefunden
                      </div>
                    )}
                  </SelectContent>
                </Select>
              </div>
              {availableShooters.length === 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  Keine verfügbaren Schützen im Verein gefunden.
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="fromRound">Ab Durchgang *</Label>
              <Input
                type="number"
                min="1"
                max="5"
                value={fromRound}
                onChange={(e) => setFromRound(parseInt(e.target.value) || 1)}
                placeholder="z.B. 3"
              />
            </div>

            <div>
              <Label>Ersatztyp *</Label>
              <RadioGroup value={substitutionType} onValueChange={(value) => setSubstitutionType(value as any)}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="new_shooter" id="new_shooter" />
                  <Label htmlFor="new_shooter" className="text-sm">
                    Neuer Schütze (alte Ergebnisse bleiben)
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="individual_to_team" id="individual_to_team" />
                  <Label htmlFor="individual_to_team" className="text-sm">
                    Einzelschütze → Mannschaft (Ergebnisse übertragen)
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <div>
              <Label htmlFor="reason">Grund *</Label>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="z.B. Krankheit, Umzug, etc."
                rows={2}
              />
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div className="flex items-start">
                <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 mr-2 flex-shrink-0" />
                <div className="text-xs text-amber-800">
                  <p className="font-medium mb-1">Wichtiger Hinweis:</p>
                  <p>
                    Der Ersatzschütze wird ab dem gewählten Durchgang in der Mannschaft geführt. 
                    Bereits vorhandene Ergebnisse werden je nach Typ behandelt.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-4">
              <Button variant="outline" onClick={handleClose} disabled={isLoading}>
                Abbrechen
              </Button>
              <Button onClick={handleSubmit} disabled={isLoading || isLoadingData || !!loadError}>
                {isLoading ? 'Wird hinzugefügt...' : 'Ersatzschütze hinzufügen'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
