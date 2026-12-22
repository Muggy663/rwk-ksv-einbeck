// src/lib/km/mannschaftsregeln-daten.ts
// Mannschaftsregeln der Kreismeisterschaft laut Ausschreibung.
// EINZIGE Quelle: wird von der Seite /km-orga/mannschaftsregeln angezeigt UND
// von der automatischen Mannschaftsbildung (api/km/mannschaften/generate) benutzt.

export interface MannschaftsRegelGruppe {
  name: string;
  erlaubteKlassen: string[];
  regel: string;
}

export interface MannschaftsRegelDisziplin {
  name: string;
  spoNummer: string;
  mannschaften: MannschaftsRegelGruppe[];
}

export const mannschaftsregeln: Record<string, MannschaftsRegelDisziplin> = {
    "lichtpunktgewehr_auflage": {
      name: "🚫 Lichtpunktgewehr Auflage",
      spoNummer: "11.10",
      mannschaften: [
        {
          name: "KEINE MANNSCHAFTSWERTUNG",
          erlaubteKlassen: [],
          regel: "Achtung: Keine Mannschaftswertung bei Lichtpunktgewehr!"
        }
      ]
    },
    "lg_auflage_kreisintern": {
      name: "🎯 LG Auflage (kreisintern)",
      spoNummer: "1.11",
      mannschaften: [
        {
          name: "Schüler gemischt",
          erlaubteKlassen: ["Schüler männl.", "Schüler weibl."],
          regel: "Schüler männlich und weiblich dürfen zusammen"
        },
        {
          name: "Jugend gemischt",
          erlaubteKlassen: ["Jugend männl.", "Jugend weibl."],
          regel: "Jugend männlich und weiblich dürfen zusammen"
        },
        {
          name: "Junioren I gemischt",
          erlaubteKlassen: ["Junioren I männl.", "Junioren I weibl."],
          regel: "Junioren und Juniorinnen I dürfen zusammen"
        },
        {
          name: "Junioren II gemischt",
          erlaubteKlassen: ["Junioren II männl.", "Junioren II weibl."],
          regel: "Junioren und Juniorinnen II dürfen zusammen"
        },
        {
          name: "Schützen I / Damen I",
          erlaubteKlassen: ["Herren I", "Damen I"],
          regel: "Herren I und Damen I dürfen zusammen"
        }
      ]
    },
    "lg_freihand": {
      name: "🏹 LG Freihand",
      spoNummer: "1.10",
      mannschaften: [
        {
          name: "Schüler gemischt",
          erlaubteKlassen: ["Schüler männl.", "Schüler weibl."],
          regel: "Schüler männlich und weiblich dürfen zusammen"
        },
        {
          name: "Jugend gemischt",
          erlaubteKlassen: ["Jugend männl.", "Jugend weibl."],
          regel: "Jugend männlich und weiblich dürfen zusammen"
        },
        {
          name: "Junioren männlich",
          erlaubteKlassen: ["Junioren I männl.", "Junioren II männl."],
          regel: "Junioren I+II männlich dürfen zusammen"
        },
        {
          name: "Juniorinnen",
          erlaubteKlassen: ["Junioren I weibl.", "Junioren II weibl."],
          regel: "Juniorinnen I+II dürfen zusammen"
        },
        {
          name: "Herren I",
          erlaubteKlassen: ["Herren I"],
          regel: "Nur Herren I untereinander"
        },
        {
          name: "Damen I",
          erlaubteKlassen: ["Damen I"],
          regel: "Nur Damen I untereinander"
        },
        {
          name: "Herren II",
          erlaubteKlassen: ["Herren II"],
          regel: "Nur Herren II untereinander"
        },
        {
          name: "Damen II",
          erlaubteKlassen: ["Damen II"],
          regel: "Nur Damen II untereinander"
        },
        {
          name: "Herren III",
          erlaubteKlassen: ["Herren III"],
          regel: "Nur Herren III untereinander"
        },
        {
          name: "Damen III",
          erlaubteKlassen: ["Damen III"],
          regel: "Nur Damen III untereinander"
        },
        {
          name: "Herren IV",
          erlaubteKlassen: ["Herren IV"],
          regel: "Nur Herren IV untereinander"
        },
        {
          name: "Damen IV",
          erlaubteKlassen: ["Damen IV"],
          regel: "Nur Damen IV untereinander"
        },
        {
          name: "Herren V",
          erlaubteKlassen: ["Herren V"],
          regel: "Nur Herren V untereinander"
        },
        {
          name: "Damen V",
          erlaubteKlassen: ["Damen V"],
          regel: "Nur Damen V untereinander"
        }
      ]
    },
    "lg_auflage_senioren": {
      name: "🎯 LG Auflage (Senioren)",
      spoNummer: "1.11",
      mannschaften: [
        {
          name: "Senioren 0 gemischt",
          erlaubteKlassen: ["Senioren 0", "Seniorinnen 0"],
          regel: "Senioren 0 männlich und weiblich dürfen zusammen"
        },
        {
          name: "Senioren I-II gemischt",
          erlaubteKlassen: ["Senioren I männl.", "Senioren I weibl.", "Senioren II männl.", "Senioren II weibl."],
          regel: "Senioren I und II (männlich/weiblich) dürfen zusammen"
        },
        {
          name: "Senioren III-VI gemischt",
          erlaubteKlassen: ["Senioren III männl.", "Senioren III weibl.", "Senioren IV männl.", "Senioren IV weibl.", "Senioren V männl.", "Senioren V weibl.", "Senioren VI männl.", "Senioren VI weibl."],
          regel: "Senioren III-VI (männlich/weiblich) dürfen zusammen"
        }
      ]
    },
    "lp_freihand": {
      name: "🔫 Luftpistole",
      spoNummer: "2.10",
      mannschaften: [
        {
          name: "Schüler gemischt",
          erlaubteKlassen: ["Schüler männl.", "Schüler weibl."],
          regel: "Schüler männlich und weiblich dürfen zusammen"
        },
        {
          name: "Jugend gemischt",
          erlaubteKlassen: ["Jugend männl.", "Jugend weibl."],
          regel: "Jugend männlich und weiblich dürfen zusammen"
        },
        {
          name: "Junioren männlich",
          erlaubteKlassen: ["Junioren I männl.", "Junioren II männl."],
          regel: "Junioren I+II männlich dürfen zusammen"
        },
        {
          name: "Juniorinnen",
          erlaubteKlassen: ["Junioren I weibl.", "Junioren II weibl."],
          regel: "Juniorinnen I+II dürfen zusammen"
        },
        {
          name: "Herren I",
          erlaubteKlassen: ["Herren I"],
          regel: "Nur Herren I untereinander"
        },
        {
          name: "Damen I",
          erlaubteKlassen: ["Damen I"],
          regel: "Nur Damen I untereinander"
        },
        {
          name: "Herren II",
          erlaubteKlassen: ["Herren II"],
          regel: "Nur Herren II untereinander"
        },
        {
          name: "Damen II",
          erlaubteKlassen: ["Damen II"],
          regel: "Nur Damen II untereinander"
        },
        {
          name: "Herren III",
          erlaubteKlassen: ["Herren III"],
          regel: "Nur Herren III untereinander"
        },
        {
          name: "Damen III",
          erlaubteKlassen: ["Damen III"],
          regel: "Nur Damen III untereinander"
        },
        {
          name: "Herren IV",
          erlaubteKlassen: ["Herren IV"],
          regel: "Nur Herren IV untereinander"
        },
        {
          name: "Damen IV",
          erlaubteKlassen: ["Damen IV"],
          regel: "Nur Damen IV untereinander"
        }
      ]
    },
    "lp_auflage": {
      name: "🔫 Luftpistole Auflage",
      spoNummer: "2.11",
      mannschaften: [
        {
          name: "Senioren 0 gemischt",
          erlaubteKlassen: ["Senioren 0", "Seniorinnen 0"],
          regel: "Senioren 0 männlich und weiblich dürfen zusammen"
        },
        {
          name: "Senioren I-II gemischt",
          erlaubteKlassen: ["Senioren I männl.", "Senioren I weibl.", "Senioren II männl.", "Senioren II weibl."],
          regel: "Senioren I und II (männlich/weiblich) dürfen zusammen"
        },
        {
          name: "Senioren III-VI gemischt",
          erlaubteKlassen: ["Senioren III männl.", "Senioren III weibl.", "Senioren IV männl.", "Senioren IV weibl.", "Senioren V männl.", "Senioren V weibl.", "Senioren VI männl.", "Senioren VI weibl."],
          regel: "Senioren III-VI (männlich/weiblich) dürfen zusammen"
        }
      ]
    },
    "schnellfeuer_pistole": {
      name: "⚡ Olympische Schnellfeuerpistole",
      spoNummer: "2.30",
      mannschaften: [
        {
          name: "Herren I-V",
          erlaubteKlassen: ["Junioren I m", "Junioren II m", "Herren I", "Herren II", "Herren III", "Herren IV", "Herren V"],
          regel: "Herren I-V (inkl. Junioren männlich) dürfen zusammen"
        },
        {
          name: "Damen I-V",
          erlaubteKlassen: ["Damen I", "Damen II", "Damen III", "Damen IV", "Damen V"],
          regel: "Damen I-V dürfen zusammen"
        }
      ]
    },
    "kk_sportpistole": {
      name: "🎯 KK-Sportpistole",
      spoNummer: "2.40",
      mannschaften: [
        {
          name: "Herren I-V",
          erlaubteKlassen: ["Herren I", "Herren II", "Herren III", "Herren IV", "Herren V"],
          regel: "Herren I-V dürfen zusammen"
        },
        {
          name: "Damen I-V",
          erlaubteKlassen: ["Damen I", "Damen II", "Damen III", "Damen IV", "Damen V"],
          regel: "Damen I-V dürfen zusammen"
        },
        {
          name: "Jugend",
          erlaubteKlassen: ["Jugend m", "Jugend w"],
          regel: "Jugend männlich und weiblich dürfen zusammen"
        },
        {
          name: "Juniorinnen",
          erlaubteKlassen: ["Juniorinnen I", "Juniorinnen II"],
          regel: "Nur Juniorinnen I+II"
        }
      ]
    },
    "standardpistole": {
      name: "🎯 Standardpistole",
      spoNummer: "2.60",
      mannschaften: [
        {
          name: "Herren I-V",
          erlaubteKlassen: ["Herren I", "Herren II", "Herren III", "Herren IV", "Herren V"],
          regel: "Herren I-V dürfen zusammen"
        },
        {
          name: "Damen I-V",
          erlaubteKlassen: ["Damen I", "Damen II", "Damen III", "Damen IV", "Damen V"],
          regel: "Damen I-V dürfen zusammen"
        }
      ]
    },
    "blasrohr": {
      name: "💨 Blasrohr",
      spoNummer: "12.10",
      mannschaften: [
        {
          name: "Keine Mannschaftswertung",
          erlaubteKlassen: [],
          regel: "Keine Mannschaftswertung in der Ausschreibung erwähnt"
        }
      ]
    }
};
