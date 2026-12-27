"use client";

import { NurAngemeldet } from '@/components/schiessnachweis/NurAngemeldet';
import { authFetch } from '@/lib/auth/authFetch';
import { useState, useEffect, useMemo } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { ArrowLeft, FileText, Download, Calendar, User, Sparkles } from "lucide-react";
import Link from "next/link";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { SchießEintrag } from "@/types/schiessnachweis";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { shareOrDownloadBlob } from '@/lib/utils/share-or-download';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { leseErgebnis, vergleichswert, proSchuss, zahlDe } from '@/lib/schiessnachweis/ergebnis';
import { anzahlSchiesstage } from '@/lib/schiessnachweis/datum';
import {
  PDF_ZEITRAUM_OPTIONEN,
  PDF_ZEITRAUM_STANDARD,
  berechnePdfZeitraum,
  imPdfZeitraum,
  type PdfZeitraumVoreinstellung,
} from '@/lib/schiessnachweis/pdf-zeitraum';
import {
  BEGLEITTEXT_MAX,
  begleitbrief,
  bereinigeFuerPdf,
  formatGeburtsdatum,
  pdfDateiname,
  standardBegleittext,
  summeSchuesse,
} from '@/lib/schiessnachweis/pdf-text';

declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
    lastAutoTable?: { finalY: number };
  }
}

const S = bereinigeFuerPdf;
const KI_ZEITLIMIT_MS = 25000;

function PDFExportPageInhalt() {
  const { toast } = useToast();
  const [einträge, setEinträge] = useState<SchießEintrag[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);

  // Filter-Optionen
  const [zeitraumArt, setZeitraumArt] = useState<PdfZeitraumVoreinstellung>(PDF_ZEITRAUM_STANDARD);
  const [eigenVon, setEigenVon] = useState<string>('');
  const [eigenBis, setEigenBis] = useState<string>('');
  const [filterDisziplin, setFilterDisziplin] = useState<string>("alle");
  const [filterTyp, setFilterTyp] = useState<string>("alle");
  const [mitNotizen, setMitNotizen] = useState<boolean>(false);

  // KI-Begleittext
  const [includeAIText, setIncludeAIText] = useState<boolean>(false);
  const [begleittext, setBegleittext] = useState<string>('');
  const [textStand, setTextStand] = useState<string>('');
  const [textLaedt, setTextLaedt] = useState<boolean>(false);

  // Persönliche Daten für Behörden-Nachweis
  const [personalData, setPersonalData] = useState({
    name: '',
    vorname: '',
    geburtsdatum: '',
    adresse: '',
    plz: '',
    ort: '',
    vereinsname: '',
    waffenbesitzkarte: ''
  });

  // Empfänger-/Behördendaten (Adressblock im PDF)
  const [behoerdenData, setBehoerdenData] = useState({
    name: '',
    adresse: '',
    plz: '',
    ort: '',
  });

  useEffect(() => {
    loadData();
    loadPersonalData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setLadeFehler(null);
    try {
      const data = await SchießnachweisService.getEinträge();
      setEinträge(data);
    } catch (error) {
      logError('Fehler beim Laden der Daten:', error);
      setLadeFehler(error instanceof Error && (error as any).code === 'auth-timeout' ? error.message : behandleLadefehler(error));
    } finally {
      setIsLoading(false);
    }
  };

  const loadPersonalData = () => {
    try {
      const saved = localStorage.getItem('rwk_personal_data');
      if (saved) {
        setPersonalData(prev => ({ ...prev, ...JSON.parse(saved) }));
      }
      const savedBehoerde = localStorage.getItem('rwk_behoerden_data');
      if (savedBehoerde) {
        setBehoerdenData(prev => ({ ...prev, ...JSON.parse(savedBehoerde) }));
      }
    } catch (error) {
      logError('Fehler beim Laden der persönlichen Daten:', error);
    }
  };

  const savePersonalData = (still = false): boolean => {
    try {
      localStorage.setItem('rwk_personal_data', JSON.stringify(personalData));
      localStorage.setItem('rwk_behoerden_data', JSON.stringify(behoerdenData));
      if (!still) {
        toast({ title: "Gespeichert", description: "Persönliche Daten wurden auf diesem Gerät gespeichert." });
      }
      return true;
    } catch (error) {
      if (!still) {
        toast({ title: "Fehler", description: "Daten konnten nicht gespeichert werden.", variant: "destructive" });
      }
      return false;
    }
  };

  const zeitraum = useMemo(
    () => berechnePdfZeitraum(zeitraumArt, eigenVon, eigenBis),
    [zeitraumArt, eigenVon, eigenBis]
  );

  const waehleZeitraumArt = (wert: string) => {
    const art = wert as PdfZeitraumVoreinstellung;
    if (art === 'eigen' && !eigenVon && !eigenBis) {
      const aktuell = berechnePdfZeitraum(zeitraumArt, '', '');
      if (!aktuell.fehler) {
        setEigenVon(aktuell.von);
        setEigenBis(aktuell.bis);
      }
    }
    setZeitraumArt(art);
  };

  // Einträge im Zeitraum (Basis für die Disziplin-Auswahl)
  const imZeitraum = useMemo(() => imPdfZeitraum(einträge, zeitraum), [einträge, zeitraum]);
  const disziplinen = useMemo(() => [...new Set(imZeitraum.map(e => e.disziplin))].sort((a, b) => a.localeCompare(b, 'de')), [imZeitraum]);
  const aktiveDisziplin = filterDisziplin !== "alle" && disziplinen.includes(filterDisziplin) ? filterDisziplin : "alle";

  const filteredData = useMemo(() => {
    let liste = imZeitraum;
    if (aktiveDisziplin !== "alle") liste = liste.filter(e => e.disziplin === aktiveDisziplin);
    if (filterTyp !== "alle") liste = liste.filter(e => e.typ === filterTyp);
    const angelegt = (e: { createdAt?: unknown }) => { const c: any = e.createdAt; const d = c instanceof Date ? c : typeof c?.toDate === 'function' ? c.toDate() : new Date(c ?? ''); return Number.isNaN(d.getTime()) ? 0 : d.getTime(); };
    // Gleicher Tag: in der Reihenfolge des Anlegens
    return [...liste].sort((a, b) => a.datum.getTime() - b.datum.getTime() || angelegt(a) - angelegt(b));
  }, [imZeitraum, aktiveDisziplin, filterTyp]);

  const kennzahlen = useMemo(() => ({
    eintraege: filteredData.length,
    schiesstage: anzahlSchiesstage(filteredData.map(e => e.datum)),
    trainings: filteredData.filter(e => e.typ === 'training').length,
    wettkaempfe: filteredData.filter(e => e.typ === 'wettkampf').length,
    schuesse: summeSchuesse(filteredData),
    erster: filteredData.length > 0 ? filteredData[0].datum : null,
    letzter: filteredData.length > 0 ? filteredData[filteredData.length - 1].datum : null,
  }), [filteredData]);

  const typText = filterTyp === 'training' ? 'Nur Training' : filterTyp === 'wettkampf' ? 'Nur Wettkampf' : 'Training und Wettkampf';

  // Stand der Auswahl: ändert er sich nach dem Erstellen des Textes, passen die Zahlen im Text evtl. nicht mehr
  const auswahlStand = `${zeitraum.von}|${zeitraum.bis}|${aktiveDisziplin}|${filterTyp}|${kennzahlen.eintraege}|${kennzahlen.schiesstage}|${kennzahlen.schuesse}`;
  const textVeraltet = begleittext.trim() !== '' && textStand !== '' && textStand !== auswahlStand;

  const textDaten = () => ({
    vorname: personalData.vorname.trim(),
    name: personalData.name.trim(),
    vereinsname: personalData.vereinsname.trim(),
    zeitraum: zeitraum.label,
    schiesstage: kennzahlen.schiesstage,
    eintraege: kennzahlen.eintraege,
    trainings: kennzahlen.trainings,
    wettkaempfe: kennzahlen.wettkaempfe,
    schuesse: kennzahlen.schuesse,
    disziplinen: aktiveDisziplin !== 'alle' ? [aktiveDisziplin] : disziplinen.slice(0, 10),
  });

  const erstelleBegleittext = async () => {
    if (!personalData.name.trim() || !personalData.vorname.trim()) {
      toast({ title: "Fehlende Daten", description: "Bitte fülle zuerst Name und Vorname aus.", variant: "destructive" });
      return;
    }
    if (kennzahlen.eintraege === 0) {
      toast({ title: "Keine Daten", description: "Für die gewählte Auswahl gibt es keine Einträge.", variant: "destructive" });
      return;
    }
    const daten = textDaten();
    setTextLaedt(true);
    let koerper = '';
    let ausKi = false;
    try {
      const response = await authFetch('/api/gemini/behoerdentext', {
        timeoutMs: KI_ZEITLIMIT_MS,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Bewusst ohne Waffenbesitzkarte, Adresse und Geburtsdatum
        body: JSON.stringify({
          personalData: { vorname: daten.vorname, name: daten.name, vereinsname: daten.vereinsname },
          stats: {
            zeitraum: daten.zeitraum,
            schiesstage: daten.schiesstage,
            eintraege: daten.eintraege,
            totalTrainings: daten.trainings,
            totalWettkämpfe: daten.wettkaempfe,
            totalSchüsse: daten.schuesse,
            disziplinen: daten.disziplinen,
          },
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data?.success || typeof data.text !== 'string' || !data.text.trim()) throw new Error('Antwort ohne Text');
      koerper = data.text;
      ausKi = !data.fallback;
    } catch (error) {
      logError('Fehler bei KI-Textgenerierung:', error);
    } finally {
      setTextLaedt(false);
    }
    if (!ausKi) {
      if (!koerper) koerper = standardBegleittext(daten);
      toast({ title: "KI nicht erreichbar – Standardtext eingesetzt, bitte prüfen", variant: "destructive" });
    }
    setBegleittext(begleitbrief(koerper, daten.vorname, daten.name));
    setTextStand(auswahlStand);
  };

  const generatePDF = async () => {
    if (!personalData.name.trim() || !personalData.vorname.trim()) {
      toast({ title: "Fehlende Daten", description: "Bitte fülle mindestens Name und Vorname aus.", variant: "destructive" });
      return;
    }
    if (zeitraum.fehler) {
      toast({ title: "Zeitraum prüfen", description: zeitraum.fehler, variant: "destructive" });
      return;
    }
    if (filteredData.length === 0) {
      toast({ title: "Keine Daten", description: "Keine Einträge für die gewählte Auswahl gefunden.", variant: "destructive" });
      return;
    }
    const druckText = includeAIText ? begleittext.trim() : '';
    if (includeAIText && !druckText) {
      toast({ title: "Begleittext fehlt", description: "Erstelle den Begleittext oder schalte ihn aus.", variant: "destructive" });
      return;
    }
    // Text wurde für eine andere Auswahl erstellt: Zeitraum und Zahlen darin stimmen evtl. nicht mehr
    if (druckText && textVeraltet && !window.confirm(
      'Der Begleittext wurde für eine andere Auswahl erstellt. Zeitraum und Zahlen darin stimmen eventuell nicht mehr mit der Aufstellung überein.\n\nAbbrechen = zurück, dann „Begleittext neu erstellen“\nOK = trotzdem so drucken'
    )) {
      return;
    }

    setIsGenerating(true);
    // Persönliche Daten beim Erstellen mitsichern (wie "Daten speichern")
    savePersonalData(true);

    try {
      const pdf = new jsPDF();
      const pageWidth = pdf.internal.pageSize.width;
      const pageHeight = pdf.internal.pageSize.height;
      const marginX = 18;
      const contentWidth = pageWidth - marginX * 2;
      const seitenTop = 20;
      const seitenUnten = pageHeight - 20; // Fußzeile liegt darunter

      // Farbschema (passend zum App-Blau)
      const accent: [number, number, number] = [37, 99, 235];
      const accentDark: [number, number, number] = [30, 58, 138];
      const lightBg: [number, number, number] = [239, 246, 255];
      const textMuted: [number, number, number] = [100, 116, 139];
      const textDark: [number, number, number] = [30, 41, 59];

      // Neue Seite, wenn der nächste Block nicht mehr passt
      let yPosition = 0;
      const sicherPlatz = (benötigt: number) => {
        if (yPosition + benötigt > seitenUnten) {
          pdf.addPage();
          yPosition = seitenTop;
        }
      };

      // ---- Briefkopf (nur mit Empfängeradresse im DIN-5008-Fensterbereich) ----
      const windowLeft = 20;
      const senderY = 45;
      const addressStartY = 50;

      const absenderZeile = [
        `${personalData.vorname} ${personalData.name}`.trim(),
        personalData.adresse,
        [personalData.plz, personalData.ort].filter(Boolean).join(' '),
      ].filter((z) => z && z.trim().length > 0).join(' · ');

      const behoerdeZeilen = [
        behoerdenData.name,
        behoerdenData.adresse,
        [behoerdenData.plz, behoerdenData.ort].filter(Boolean).join(' '),
      ].filter((z) => z && z.trim().length > 0);

      const mitAdresse = behoerdeZeilen.length > 0;

      if (mitAdresse) {
        if (absenderZeile) {
          pdf.setTextColor(...textMuted);
          pdf.setFontSize(7);
          pdf.setFont('helvetica', 'normal');
          pdf.text(S(absenderZeile), windowLeft, senderY);
          pdf.setDrawColor(...textMuted);
          pdf.setLineWidth(0.1);
          pdf.line(windowLeft, senderY + 1, windowLeft + 85, senderY + 1);
        }
        pdf.setTextColor(...textDark);
        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'normal');
        let addrY = addressStartY + 4;
        behoerdeZeilen.forEach((zeile) => {
          pdf.text(S(zeile), windowLeft, addrY);
          addrY += 5.5;
        });
      }

      // ---- Titelbereich ----
      yPosition = mitAdresse ? 92 : 26;
      pdf.setFillColor(...accent);
      pdf.rect(0, yPosition - 10, pageWidth, 20, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(17);
      pdf.setFont('helvetica', 'bold');
      pdf.text('Schießnachweis', marginX, yPosition);
      pdf.setFontSize(9.5);
      pdf.setFont('helvetica', 'normal');
      pdf.text('Nachweis über die Schießtätigkeit', marginX, yPosition + 6);
      pdf.setFontSize(8.5);
      pdf.text(`Erstellt am ${format(new Date(), 'dd.MM.yyyy', { locale: de })}`, pageWidth - marginX, yPosition, { align: 'right' });
      yPosition += 20;

      const sectionTitle = (title: string, mindestPlatz = 20) => {
        sicherPlatz(mindestPlatz);
        pdf.setFillColor(...accent);
        pdf.rect(marginX, yPosition - 4, 3, 5.5, 'F');
        pdf.setTextColor(...accentDark);
        pdf.setFontSize(12);
        pdf.setFont('helvetica', 'bold');
        pdf.text(S(title), marginX + 6, yPosition);
        yPosition += 8;
      };

      // ---- Optional: Begleittext (so, wie er im Textfeld steht) ----
      if (druckText) {
        pdf.setFontSize(9.5);
        pdf.setFont('helvetica', 'normal');
        const lines: string[] = pdf.splitTextToSize(S(druckText), contentWidth - 10);
        const boxHeight = lines.length * 5 + 8;
        sectionTitle('Begleitschreiben', boxHeight + 16);
        pdf.setFillColor(...lightBg);
        pdf.setDrawColor(...accent);
        pdf.roundedRect(marginX, yPosition - 4, contentWidth, boxHeight, 2, 2, 'FD');
        pdf.setTextColor(...textDark);
        pdf.setFontSize(9.5);
        pdf.setFont('helvetica', 'normal');
        let lineY = yPosition + 2;
        lines.forEach((line: string) => {
          pdf.text(line, marginX + 5, lineY);
          lineY += 5;
        });
        yPosition += boxHeight + 8;
      }

      // ---- Persönliche Daten + Schießtätigkeit (zwei Karten) ----
      const personalInfo = [
        ['Name', `${personalData.name}, ${personalData.vorname}`],
        personalData.geburtsdatum ? ['Geburtsdatum', formatGeburtsdatum(personalData.geburtsdatum)] : null,
        personalData.adresse ? ['Adresse', personalData.adresse] : null,
        personalData.plz || personalData.ort ? ['Ort', `${personalData.plz} ${personalData.ort}`.trim()] : null,
        personalData.vereinsname ? ['Verein', personalData.vereinsname] : null,
        personalData.waffenbesitzkarte ? ['WBK-Nr.', personalData.waffenbesitzkarte] : null
      ].filter(Boolean) as [string, string][];

      const datumLang = (d: Date | null) => (d ? format(d, 'dd.MM.yyyy', { locale: de }) : '-');
      const statsInfo: [string, string][] = [
        ['Zeitraum', zeitraum.label],
        ['Einträge von/bis', `${datumLang(kennzahlen.erster)} bis ${datumLang(kennzahlen.letzter)}`],
        ['Schießtage', String(kennzahlen.schiesstage)],
        ['Einträge', `${kennzahlen.eintraege} (Training ${kennzahlen.trainings}, Wettkampf ${kennzahlen.wettkaempfe})`],
        ['Schüsse', String(kennzahlen.schuesse)],
        ['Disziplin', aktiveDisziplin === 'alle' ? 'Alle Disziplinen' : aktiveDisziplin],
        ['Art', typText],
      ];

      const cardGap = 8;
      const cardWidth = (contentWidth - cardGap) / 2;
      const labelBreite = 27;
      const wertBreite = cardWidth - 10 - labelBreite;

      pdf.setFontSize(9);
      pdf.setFont('helvetica', 'bold');
      const messe = (eintraege: [string, string][]) =>
        eintraege.map(([label, wert]) => {
          const zeilen: string[] = pdf.splitTextToSize(S(wert), wertBreite);
          return { label: S(label), zeilen: zeilen.length > 0 ? zeilen : [''] };
        });
      const personalMess = messe(personalInfo);
      const statsMess = messe(statsInfo);
      const hoeheVon = (zeilen: Array<{ zeilen: string[] }>) => zeilen.reduce((s, z) => s + z.zeilen.length * 4 + 2.5, 0);
      const cardHeight = Math.max(hoeheVon(personalMess), hoeheVon(statsMess)) + 16;

      sicherPlatz(cardHeight + 4);
      const cardTop = yPosition;

      const drawCard = (x: number, heading: string, mess: Array<{ label: string; zeilen: string[] }>) => {
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(226, 232, 240);
        pdf.roundedRect(x, cardTop, cardWidth, cardHeight, 2, 2, 'FD');
        pdf.setTextColor(...accentDark);
        pdf.setFontSize(10.5);
        pdf.setFont('helvetica', 'bold');
        pdf.text(S(heading), x + 5, cardTop + 7);
        pdf.setDrawColor(...lightBg);
        pdf.line(x + 5, cardTop + 9.5, x + cardWidth - 5, cardTop + 9.5);
        let rowY = cardTop + 16;
        mess.forEach(({ label, zeilen }) => {
          pdf.setTextColor(...textMuted);
          pdf.setFontSize(8);
          pdf.setFont('helvetica', 'normal');
          pdf.text(label, x + 5, rowY);
          pdf.setTextColor(...textDark);
          pdf.setFontSize(9);
          pdf.setFont('helvetica', 'bold');
          zeilen.forEach((z, i) => pdf.text(z, x + 5 + labelBreite, rowY + i * 4));
          rowY += zeilen.length * 4 + 2.5;
        });
      };

      drawCard(marginX, 'Persönliche Daten', personalMess);
      drawCard(marginX + cardWidth + cardGap, 'Schießtätigkeit', statsMess);
      yPosition = cardTop + cardHeight + 10;

      // ---- Detaillierte Aufstellung ----
      // Titel, Tabellenkopf und mindestens ca. 3 Zeilen müssen auf die Seite passen, sonst neue Seite
      sectionTitle('Detaillierte Aufstellung', 8 + 10 + 3 * 9);

      const tableBody = filteredData.map((eintrag) => {
        const w = leseErgebnis(eintrag);
        const wert = vergleichswert(w);
        const rps = proSchuss(wert, eintrag.schussAnzahl);
        const ergebnisText = w.zehntel !== null ? zahlDe(w.zehntel, 1) : w.ganz > 0 ? zahlDe(w.ganz, 0) : '-';
        const ort = [eintrag.standort, eintrag.schiessstand].filter(s => s && String(s).trim()).join(' / ');
        const zeile = [
          eintrag.datum ? format(eintrag.datum, 'dd.MM.yy', { locale: de }) : '',
          eintrag.typ === 'training' ? 'Training' : 'Wettkampf',
          eintrag.disziplin ?? '',
          typeof eintrag.schussAnzahl === 'number' && eintrag.schussAnzahl > 0 ? String(eintrag.schussAnzahl) : '-',
          ergebnisText,
          wert > 0 && rps !== null ? zahlDe(rps, 2) : '-',
          ort,
        ];
        if (mitNotizen) zeile.push(eintrag.notizen ?? '');
        return zeile.map(S);
      });

      const kopf = ['Datum', 'Typ', 'Disziplin', 'Schüsse', 'Ergebnis', 'Ringe/Schuss', 'Schießstand/Ort'];
      if (mitNotizen) kopf.push('Notizen');

      pdf.autoTable({
        head: [kopf.map(S)],
        body: tableBody,
        startY: yPosition,
        margin: { left: marginX, right: marginX, top: seitenTop, bottom: 20 },
        theme: 'grid',
        rowPageBreak: 'avoid',
        styles: {
          fontSize: mitNotizen ? 7.5 : 8,
          cellPadding: 2,
          textColor: textDark,
          lineColor: [226, 232, 240],
          lineWidth: 0.1,
          overflow: 'linebreak',
        },
        headStyles: { fillColor: accent, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'left' },
        alternateRowStyles: { fillColor: lightBg },
        columnStyles: mitNotizen
          ? {
              0: { cellWidth: 16 },
              1: { cellWidth: 18 },
              2: { cellWidth: 30 },
              3: { cellWidth: 13, halign: 'center' },
              4: { cellWidth: 17, halign: 'center' },
              5: { cellWidth: 16, halign: 'center' },
              6: { cellWidth: 28 },
              7: { cellWidth: 'auto' },
            }
          : {
              0: { cellWidth: 18 },
              1: { cellWidth: 22 },
              2: { cellWidth: 'auto' },
              3: { cellWidth: 16, halign: 'center' },
              4: { cellWidth: 20, halign: 'center' },
              5: { cellWidth: 20, halign: 'center' },
              6: { cellWidth: 36 },
            },
      });

      yPosition = (pdf.lastAutoTable?.finalY ?? yPosition) + 5;
      sicherPlatz(10);
      pdf.setTextColor(...textMuted);
      pdf.setFontSize(7.5);
      pdf.setFont('helvetica', 'normal');
      const fussnote: string[] = pdf.splitTextToSize(
        S('Ergebnis in Ringen. Mit Nachkommastelle: Zehntelwertung, sonst ganze Ringe. Ringe/Schuss = Ergebnis geteilt durch Schusszahl.'),
        contentWidth
      );
      fussnote.forEach((z: string) => {
        pdf.text(z, marginX, yPosition);
        yPosition += 3.8;
      });

      // ---- Unterschriften ----
      yPosition += 18;
      sicherPlatz(18);
      pdf.setDrawColor(...textMuted);
      pdf.setLineWidth(0.3);
      pdf.setTextColor(...textMuted);
      pdf.setFontSize(8.5);
      pdf.setFont('helvetica', 'normal');

      const lineWidth = 70;
      pdf.line(marginX, yPosition, marginX + lineWidth, yPosition);
      pdf.text('Ort, Datum, Unterschrift', marginX, yPosition + 5);

      const rightLineEnd = pageWidth - marginX;
      pdf.line(rightLineEnd - lineWidth, yPosition, rightLineEnd, yPosition);
      pdf.text('Stempel und Unterschrift', rightLineEnd, yPosition + 5, { align: 'right' });
      pdf.text('Vereinsschießsportleiter', rightLineEnd, yPosition + 9.5, { align: 'right' });

      // Fußzeile auf jeder Seite
      const pageCount = pdf.getNumberOfPages();
      for (let p = 1; p <= pageCount; p++) {
        pdf.setPage(p);
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.3);
        pdf.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);
        pdf.setTextColor(...textMuted);
        pdf.setFontSize(7.5);
        pdf.setFont('helvetica', 'normal');
        pdf.text('Digitaler Schießnachweis · RWK Einbeck App', marginX, pageHeight - 9);
        pdf.text(`Seite ${p} von ${pageCount}`, pageWidth - marginX, pageHeight - 9, { align: 'right' });
      }

      const fileName = pdfDateiname(personalData.name, personalData.vorname, zeitraum.dateiKuerzel);
      const pdfBlob = pdf.output('blob');
      const result = await shareOrDownloadBlob(pdfBlob, fileName, 'application/pdf');

      // 'shared' gilt auch, wenn das Teilen-Menü abgebrochen wurde: neutral formulieren
      toast({
        title: "PDF erstellt",
        description: result === 'shared'
          ? "Im Teilen-Menü speichern oder senden."
          : `${fileName} wurde heruntergeladen.`,
      });
    } catch (error) {
      logError('Fehler beim Erstellen des PDFs:', error);
      toast({ title: "Fehler", description: "PDF konnte nicht erstellt werden.", variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  };

  const kannPdf =
    !isGenerating && !isLoading && !ladeFehler && !zeitraum.fehler && filteredData.length > 0 &&
    !!personalData.name.trim() && !!personalData.vorname.trim() && (!includeAIText || begleittext.trim() !== '');

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-4xl">
      <div className="mb-6">
        <Button asChild variant="ghost" className="mb-4 -ml-3">
          <Link href="/schiessnachweis">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zum Schießnachweis
          </Link>
        </Button>

        <div className="flex items-center gap-3 mb-2">
          <FileText className="h-8 w-8 text-blue-600" />
          <h1 className="text-2xl font-bold">PDF-Export für Behörden</h1>
        </div>
        <p className="text-muted-foreground">
          Erstelle einen Nachweis deiner Schießtätigkeit
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Persönliche Daten */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Persönliche Daten
            </CardTitle>
            <CardDescription>
              Diese Daten stehen im PDF-Nachweis
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={personalData.name}
                  onChange={(e) => setPersonalData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Mustermann"
                />
              </div>
              <div>
                <Label htmlFor="vorname">Vorname *</Label>
                <Input
                  id="vorname"
                  value={personalData.vorname}
                  onChange={(e) => setPersonalData(prev => ({ ...prev, vorname: e.target.value }))}
                  placeholder="Max"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="geburtsdatum">Geburtsdatum</Label>
              <Input
                id="geburtsdatum"
                type="date"
                value={personalData.geburtsdatum}
                onChange={(e) => setPersonalData(prev => ({ ...prev, geburtsdatum: e.target.value }))}
              />
            </div>

            <div>
              <Label htmlFor="adresse">Adresse</Label>
              <Input
                id="adresse"
                value={personalData.adresse}
                onChange={(e) => setPersonalData(prev => ({ ...prev, adresse: e.target.value }))}
                placeholder="Musterstraße 123"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="plz">PLZ</Label>
                <Input
                  id="plz"
                  value={personalData.plz}
                  onChange={(e) => setPersonalData(prev => ({ ...prev, plz: e.target.value }))}
                  placeholder="12345"
                />
              </div>
              <div>
                <Label htmlFor="ort">Ort</Label>
                <Input
                  id="ort"
                  value={personalData.ort}
                  onChange={(e) => setPersonalData(prev => ({ ...prev, ort: e.target.value }))}
                  placeholder="Musterstadt"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="vereinsname">Vereinsname</Label>
              <Input
                id="vereinsname"
                value={personalData.vereinsname}
                onChange={(e) => setPersonalData(prev => ({ ...prev, vereinsname: e.target.value }))}
                placeholder="z.B. KSV Einbeck"
              />
            </div>

            <div>
              <Label htmlFor="waffenbesitzkarte">Waffenbesitzkarte Nr.</Label>
              <Input
                id="waffenbesitzkarte"
                value={personalData.waffenbesitzkarte}
                onChange={(e) => setPersonalData(prev => ({ ...prev, waffenbesitzkarte: e.target.value }))}
                placeholder="Optional"
              />
            </div>

            {/* Empfänger / Behörde */}
            <div className="mt-2 rounded-lg border border-dashed p-4">
              <div className="mb-3">
                <Label className="text-sm font-semibold">Empfänger (Behörde / Verband)</Label>
                <p className="text-xs text-muted-foreground">
                  Anschrift, an die der Nachweis gerichtet ist. Sie erscheint oben im Brieffenster (optional). Ohne Anschrift beginnt der Inhalt weiter oben auf der Seite.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="behoerdeName">Name der Stelle</Label>
                  <Input
                    id="behoerdeName"
                    value={behoerdenData.name}
                    onChange={(e) => setBehoerdenData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="z.B. Waffenbehörde Landkreis Northeim"
                  />
                </div>
                <div>
                  <Label htmlFor="behoerdeAdresse">Straße & Hausnr.</Label>
                  <Input
                    id="behoerdeAdresse"
                    value={behoerdenData.adresse}
                    onChange={(e) => setBehoerdenData(prev => ({ ...prev, adresse: e.target.value }))}
                    placeholder="Musterstraße 1"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="behoerdePlz">PLZ</Label>
                    <Input
                      id="behoerdePlz"
                      value={behoerdenData.plz}
                      onChange={(e) => setBehoerdenData(prev => ({ ...prev, plz: e.target.value }))}
                      placeholder="37154"
                    />
                  </div>
                  <div>
                    <Label htmlFor="behoerdeOrt">Ort</Label>
                    <Input
                      id="behoerdeOrt"
                      value={behoerdenData.ort}
                      onChange={(e) => setBehoerdenData(prev => ({ ...prev, ort: e.target.value }))}
                      placeholder="Northeim"
                    />
                  </div>
                </div>
              </div>
            </div>

            <Button onClick={() => savePersonalData()} variant="outline" className="w-full">
              Daten speichern
            </Button>
          </CardContent>
        </Card>

        {/* Filter und Vorschau */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Filter & Vorschau
            </CardTitle>
            <CardDescription>
              Wähle den Zeitraum für den Nachweis
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
            <div>
              <Label htmlFor="zeitraumArt">Zeitraum</Label>
              <NativeSelect
                id="zeitraumArt"
                value={zeitraumArt}
                onValueChange={waehleZeitraumArt}
                options={PDF_ZEITRAUM_OPTIONEN}
              />
              {zeitraumArt === 'eigen' ? (
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 mt-2">
                  <div>
                    <Label htmlFor="eigenVon" className="text-xs text-muted-foreground">Von</Label>
                    <Input id="eigenVon" type="date" value={eigenVon} onChange={(e) => setEigenVon(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="eigenBis" className="text-xs text-muted-foreground">Bis</Label>
                    <Input id="eigenBis" type="date" value={eigenBis} onChange={(e) => setEigenBis(e.target.value)} />
                  </div>
                </div>
              ) : null}
              {zeitraum.fehler ? (
                <p className="text-sm text-destructive mt-2" role="alert">{zeitraum.fehler}</p>
              ) : (
                <p className="text-xs text-muted-foreground mt-2">{zeitraum.label}</p>
              )}
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="disziplin">Disziplin</Label>
                <NativeSelect
                  id="disziplin"
                  value={aktiveDisziplin}
                  onValueChange={setFilterDisziplin}
                  options={[
                    { value: "alle", label: "Alle Disziplinen" },
                    ...disziplinen.map(d => ({ value: d, label: d })),
                  ]}
                />
              </div>
              <div>
                <Label htmlFor="typ">Aktivitätstyp</Label>
                <NativeSelect
                  id="typ"
                  value={filterTyp}
                  onValueChange={setFilterTyp}
                  options={[
                    { value: "alle", label: "Training & Wettkampf" },
                    { value: "training", label: "Nur Training" },
                    { value: "wettkampf", label: "Nur Wettkämpfe" }
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="mitNotizen"
                checked={mitNotizen}
                onChange={(e) => setMitNotizen(e.target.checked)}
                className="rounded h-4 w-4"
              />
              <Label htmlFor="mitNotizen" className="text-sm font-normal">
                Notizen mitdrucken
              </Label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="aiText"
                  checked={includeAIText}
                  onChange={(e) => setIncludeAIText(e.target.checked)}
                  className="rounded h-4 w-4"
                />
                <Label htmlFor="aiText" className="text-sm font-normal">
                  Begleittext mit KI-Vorschlag (Ich-Form)
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">
                {includeAIText
                  ? 'Zum Erstellen des Vorschlags werden dein Name, dein Verein und die Zahlen (Zeitraum, Schießtage, Einträge, Schüsse, Disziplinen) an Google Gemini gesendet. Waffenbesitzkarte, Adresse und Geburtsdatum werden nicht gesendet.'
                  : 'Ohne KI-Text verlässt nichts dein Gerät. Deine Einträge liegen in deinem Konto, die persönlichen Daten hier nur auf diesem Gerät.'}
              </p>
            </div>

            {includeAIText && (
              <div className="space-y-2 rounded-lg border p-3">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={erstelleBegleittext}
                  disabled={textLaedt || isLoading || !!ladeFehler || filteredData.length === 0}
                >
                  <Sparkles className="h-4 w-4 mr-2" />
                  {begleittext ? 'Begleittext neu erstellen' : 'Begleittext erstellen'}
                </Button>
                {textLaedt && (
                  <p className="text-sm text-muted-foreground" role="status">KI-Text wird erstellt …</p>
                )}
                <Label htmlFor="begleittext" className="text-sm">Begleittext (du kannst ihn bearbeiten)</Label>
                <Textarea
                  id="begleittext"
                  value={begleittext}
                  onChange={(e) => setBegleittext(e.target.value.slice(0, BEGLEITTEXT_MAX))}
                  maxLength={BEGLEITTEXT_MAX}
                  rows={9}
                  className="text-base"
                  placeholder="Erstelle den Begleittext oder schreibe ihn selbst."
                />
                <p className="text-xs text-muted-foreground text-right">{begleittext.length} / {BEGLEITTEXT_MAX} Zeichen</p>
                {textVeraltet && (
                  <p className="text-sm text-amber-700 dark:text-amber-400" role="status">
                    Zeitraum oder Filter haben sich seit dem Erstellen geändert. Prüfe die Zahlen im Text oder erstelle ihn neu.
                  </p>
                )}
              </div>
            )}

            {/* Vorschau-Statistik */}
            <div className="bg-muted/30 p-4 rounded-lg">
              <h4 className="font-semibold mb-2">Vorschau:</h4>
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Lade Daten...</p>
              ) : ladeFehler ? (
                <FehlerKarte
                  kompakt
                  titel="Einträge konnten nicht geladen werden"
                  meldung={ladeFehler}
                  onRetry={loadData}
                />
              ) : (
                <div className="space-y-1 text-sm">
                  <p><strong>Schießtage:</strong> {kennzahlen.schiesstage}</p>
                  <p><strong>Einträge:</strong> {kennzahlen.eintraege}</p>
                  <p><strong>Trainings:</strong> {kennzahlen.trainings}</p>
                  <p><strong>Wettkämpfe:</strong> {kennzahlen.wettkaempfe}</p>
                  <p><strong>Gesamtschüsse:</strong> {kennzahlen.schuesse}</p>
                  {kennzahlen.erster && kennzahlen.letzter && (
                    <p><strong>Einträge von/bis:</strong> {format(kennzahlen.erster, 'dd.MM.yyyy', { locale: de })} bis {format(kennzahlen.letzter, 'dd.MM.yyyy', { locale: de })}</p>
                  )}
                </div>
              )}
            </div>

            <Button
              onClick={generatePDF}
              disabled={!kannPdf}
              className="w-full"
            >
              <Download className="h-4 w-4 mr-2" />
              {isGenerating ? 'Erstelle PDF...' : 'PDF erstellen'}
            </Button>

            {includeAIText && begleittext.trim() === '' && !isLoading && (
              <p className="text-sm text-muted-foreground text-center">
                Erstelle zuerst den Begleittext oder schalte ihn aus.
              </p>
            )}

            {filteredData.length === 0 && !isLoading && !ladeFehler && !zeitraum.fehler && (
              <p className="text-sm text-muted-foreground text-center">
                Keine Einträge für die gewählte Auswahl gefunden.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Hinweise */}
      <Card className="mt-6">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle>Hinweise zum Behörden-Nachweis</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>• Der PDF-Nachweis enthält alle Einträge im gewählten Zeitraum und mit den gewählten Filtern</p>
            <p>• Deine persönlichen Daten werden beim Erstellen auf diesem Gerät gespeichert. Sie gehen nur an Google Gemini, wenn du den KI-Vorschlag nutzt (dann Name, Verein und Zahlen, ohne Waffenbesitzkarte und Adresse)</p>
            <p>• Prüfe den PDF-Inhalt vor der Abgabe. Das Dokument ist eine Zusammenstellung deiner Einträge</p>
            <p>• Bei Fragen wende dich an deinen Vereinsvorstand</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PDFExportPage() {
  return (
    <NurAngemeldet zielPfad="/schiessnachweis/pdf-export">
      <PDFExportPageInhalt />
    </NurAngemeldet>
  );
}
