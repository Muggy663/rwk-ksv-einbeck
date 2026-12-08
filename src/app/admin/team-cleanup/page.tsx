// src/app/admin/team-cleanup/page.tsx
"use client";
import { useState } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, Trash2, AlertTriangle, CheckCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { collection, writeBatch, doc, arrayRemove } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { AdminLadeFehler, ladeFehlerText } from '../_components/admin-lade-fehler';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { analysiereTeams, pruefeSchuetzenPlausibilitaet } from '@/lib/utils/team-cleanup-analysis';
import { inBloecke } from '@/lib/utils/batch-chunks';
import type { Team, Shooter } from '@/types/rwk';

interface TeamAnalysis {
  team: Team;
  totalShooters: number;
  validShooters: number;
  invalidShooterIds: string[];
  validShooterNames: string[];
}

export default function TeamCleanupPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [teamAnalysis, setTeamAnalysis] = useState<TeamAnalysis[]>([]);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Server-Stand der Teams zum Zeitpunkt der Analyse: nur daraus darf ein Backup entstehen
  const [serverTeams, setServerTeams] = useState<Team[] | null>(null);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [backupCreated, setBackupCreated] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [failedTeams, setFailedTeams] = useState<{ name: string; message: string }[]>([]);

  const analyzeTeams = async () => {
    if (!user) return;
    setIsAnalyzing(true);
    setLoadError(null);
    setFailedTeams([]);
    try {
      // Beide Sammlungen vom Server laden (kein leerer Cache-Treffer); bei Fehler wird nichts angezeigt
      const [teamsSnapshot, shootersSnapshot] = await Promise.all([
        getDocsRobust(collection(db, "rwk_teams")),
        getDocsRobust(collection(db, "shooters")),
      ]);
      const allTeams = teamsSnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Team & { id: string; leagueId?: string }));
      const allShooters = shootersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shooter));

      const problem = pruefeSchuetzenPlausibilitaet(allTeams, allShooters);
      if (problem) {
        setTeamAnalysis([]);
        setServerTeams(null);
        setBackupCreated(false);
        setHasAnalyzed(false);
        setLoadError(problem);
        toast({ title: "Analyse abgebrochen", description: problem, variant: "destructive" });
        return;
      }

      const analysis = analysiereTeams(allTeams, allShooters) as TeamAnalysis[];
      setServerTeams(allTeams);
      setBackupCreated(false);
      setTeamAnalysis(analysis);
      setHasAnalyzed(true);
      toast({ 
        title: `Analyse abgeschlossen`, 
        description: `${analysis.length} Teams mit ungültigen Schützen-IDs gefunden (${allTeams.length} Teams, ${allShooters.length} Schützen geladen).` 
      });
    } catch (error) {
      logError("Fehler bei Team-Analyse:", error);
      setTeamAnalysis([]);
      setServerTeams(null);
      setHasAnalyzed(false);
      setLoadError(ladeFehlerText(error));
      toast({ title: "Fehler bei Analyse", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const createBackup = async () => {
    if (!user || !serverTeams) return;
    setIsCreatingBackup(true);
    try {
      // Backup aus dem bei der Analyse vom Server geladenen Stand
      const backupJson = JSON.stringify(serverTeams, null, 2);
      const blob = new Blob([backupJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rwk_teams_backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setBackupCreated(true);
      toast({ title: "Backup erstellt", description: `Backup mit ${serverTeams.length} Teams (Serverstand der Analyse) wurde heruntergeladen.` });
    } catch (error) {
      logError("Fehler beim Backup:", error);
      toast({ title: "Backup-Fehler", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const cleanupTeams = async () => {
    if (!user || !backupCreated || teamAnalysis.length === 0) return;
    setIsCleaningUp(true);
    setConfirmOpen(false);
    setFailedTeams([]);
    try {
      let updatedCount = 0;
      const fehler: { name: string; message: string }[] = [];

      // Blöcke zu höchstens 400 Operationen; je Team nur die ungültigen IDs entfernen (arrayRemove)
      for (const block of inBloecke(teamAnalysis)) {
        const batch = writeBatch(db);
        for (const analysis of block) {
          const teamRef = doc(db, "rwk_teams", analysis.team.id);
          batch.update(teamRef, {
            shooterIds: arrayRemove(...analysis.invalidShooterIds),
            lastCleanupByUserId: user.uid,
            lastCleanupByUserName: user.displayName || user.email || "Unbekannt",
            lastCleanupTimestamp: new Date()
          });
        }
        try {
          await batch.commit();
          updatedCount += block.length;
        } catch (error) {
          logError("Fehler beim Bereinigen eines Blocks:", error);
          block.forEach(a => fehler.push({ name: a.team.name, message: (error as Error).message }));
        }
      }

      setFailedTeams(fehler);
      if (fehler.length === 0) {
        toast({ title: "Teams bereinigt", description: `${updatedCount} Teams wurden erfolgreich bereinigt.` });
      } else {
        toast({
          title: "Bereinigung teilweise fehlgeschlagen",
          description: `${updatedCount} Teams bereinigt, ${fehler.length} Teams nicht (siehe Liste).`,
          variant: "destructive",
        });
      }
      
      await analyzeTeams();
    } catch (error) {
      logError("Fehler beim Bereinigen:", error);
      toast({ title: "Bereinigung fehlgeschlagen", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsCleaningUp(false);
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-primary">Team-Bereinigung</h1>
      </div>

      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Dieses Tool entfernt ungültige Schützen-IDs aus Teams. RWK-Tabellen und Ergebnisse bleiben unverändert.
          <strong> Erstellen Sie zuerst ein Backup!</strong>
        </AlertDescription>
      </Alert>

      {loadError && <AdminLadeFehler titel="Analyse nicht möglich" meldung={loadError} onRetry={analyzeTeams} />}

      {failedTeams.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            Nicht bereinigt: {failedTeams.map(f => `${f.name} (${f.message})`).join('; ')}
          </AlertDescription>
        </Alert>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={cleanupTeams}
        title="Teams bereinigen?"
        description={`Bei ${teamAnalysis.length} Teams werden insgesamt ${teamAnalysis.reduce((s, a) => s + a.invalidShooterIds.length, 0)} ungültige Schützen-IDs entfernt. Gültige Einträge bleiben unverändert.`}
        confirmText="Jetzt bereinigen"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Teams analysieren</CardTitle>
          </CardHeader>
          <CardContent>
            <Button onClick={analyzeTeams} disabled={isAnalyzing} className="w-full">
              {isAnalyzing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Teams analysieren
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">2. Backup erstellen</CardTitle>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={createBackup} 
              disabled={isCreatingBackup || teamAnalysis.length === 0 || !serverTeams}
              className="w-full"
              variant={backupCreated ? "default" : "outline"}
            >
              {isCreatingBackup && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {backupCreated && <CheckCircle className="mr-2 h-4 w-4" />}
              <Download className="mr-2 h-4 w-4" />
              {backupCreated ? "Backup erstellt" : "Backup herunterladen"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">3. Teams bereinigen</CardTitle>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={() => setConfirmOpen(true)} 
              disabled={isCleaningUp || !backupCreated || teamAnalysis.length === 0}
              className="w-full"
              variant="destructive"
            >
              {isCleaningUp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Trash2 className="mr-2 h-4 w-4" />
              Teams bereinigen
            </Button>
          </CardContent>
        </Card>
      </div>

      {teamAnalysis.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Problematische Teams ({teamAnalysis.length})</CardTitle>
            <CardDescription>Teams mit ungültigen Schützen-IDs</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Team</TableHead>
                    <TableHead>Liga</TableHead>
                    <TableHead className="text-center">Gesamt</TableHead>
                    <TableHead className="text-center">Gültig</TableHead>
                    <TableHead className="text-center">Ungültig</TableHead>
                    <TableHead>Gültige Schützen</TableHead>
                    <TableHead>Ungültige IDs</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teamAnalysis.map((analysis) => (
                    <TableRow key={analysis.team.id}>
                      <TableCell className="font-medium">{analysis.team.name}</TableCell>
                      <TableCell>{analysis.team.leagueId}</TableCell>
                      <TableCell className="text-center">{analysis.totalShooters}</TableCell>
                      <TableCell className="text-center text-green-600">{analysis.validShooters}</TableCell>
                      <TableCell className="text-center text-red-600">{analysis.invalidShooterIds.length}</TableCell>
                      <TableCell className="text-sm">{analysis.validShooterNames.join(", ")}</TableCell>
                      <TableCell className="text-xs text-red-600 font-mono">
                        {analysis.invalidShooterIds.join(", ")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {teamAnalysis.length === 0 && !isAnalyzing && hasAnalyzed && !loadError && (
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground">
            <CheckCircle className="mx-auto h-10 w-10 mb-3 text-green-500" />
            <p>Keine Teams mit ungültigen Schützen-IDs gefunden.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
