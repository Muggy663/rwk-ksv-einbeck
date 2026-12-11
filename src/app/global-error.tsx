"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { istChunkFehler, neuLadenWennErreichbar } from "@/lib/utils/chunk-fehler";

// Letzte Rettung, wenn sogar das Layout abstürzt. Früher stand hier nur die leere
// Standardseite von Next.js ohne Knopf; in der Homescreen-App kam man nicht mehr weiter.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
    if (istChunkFehler(error)) void neuLadenWennErreichbar();
  }, [error]);

  return (
    <html lang="de">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "40px 20px", background: "#f0fdf4", color: "#14532d" }}>
        <div style={{ maxWidth: 480, margin: "0 auto", textAlign: "center" }}>
          <h1 style={{ fontSize: 22, marginBottom: 12 }}>Die App konnte nicht geladen werden</h1>
          <p style={{ fontSize: 15, lineHeight: 1.5 }}>
            Das passiert meist bei einer schlechten Verbindung oder direkt nach einem Update.
            Bereits gespeicherte Daten sind davon nicht betroffen.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ marginTop: 20, padding: "12px 24px", fontSize: 16, borderRadius: 8, border: "none", background: "#16a34a", color: "#fff", cursor: "pointer" }}
          >
            Neu laden
          </button>
        </div>
      </body>
    </html>
  );
}
