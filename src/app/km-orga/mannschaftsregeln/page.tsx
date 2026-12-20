"use client";

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react';
import { useKMAuth } from '@/hooks/useKMAuth';
import { mannschaftsregeln } from '@/lib/km/mannschaftsregeln-daten';

export default function KMMannschaftsregeln() {
  const { hasFullAccess, loading: authLoading } = useKMAuth();
  const [loading, setLoading] = useState(true);
  const [expandedDisziplinen, setExpandedDisziplinen] = useState<string[]>([]);

  const toggleDisziplin = (disziplin: string) => {
    setExpandedDisziplinen(prev => 
      prev.includes(disziplin) 
        ? prev.filter(d => d !== disziplin)
        : [...prev, disziplin]
    );
  };

  // Regeln liegen zentral in src/lib/km/mannschaftsregeln-daten.ts (auch vom Generator genutzt)
  useEffect(() => {
    setLoading(false);
  }, []);

  if (loading || authLoading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
          <p className="text-lg text-gray-600">Lade Mannschaftsregeln...</p>
        </div>
      </div>
    );
  }

  if (!hasFullAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <Link href="/km-orga" className="text-primary hover:text-primary/80">← Zurück</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/km-orga">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-primary">⚖️ Mannschaftsregeln KVM</h1>
          <p className="text-muted-foreground">Klicke auf eine Disziplin, um die Mannschaftsregeln zu sehen</p>
          <p className="text-sm text-muted-foreground mt-1">Diese Seite zeigt die Regeln. Sie sind im Programm hinterlegt und gelten für automatisches Bilden und Bearbeiten.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {Object.entries(mannschaftsregeln).map(([key, disziplin]) => (
          <Card key={key} className="border-2">
            <CardHeader 
              className="cursor-pointer hover:bg-gray-50" 
              onClick={() => toggleDisziplin(key)}
            >
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    {disziplin.name}
                    <span className="text-sm font-normal text-gray-500">SpO {disziplin.spoNummer}</span>
                  </CardTitle>
                </div>
                {expandedDisziplinen.includes(key) ? 
                  <ChevronDown className="h-5 w-5" /> : 
                  <ChevronRight className="h-5 w-5" />
                }
              </div>
            </CardHeader>
            
            {expandedDisziplinen.includes(key) && (
              <CardContent>
                <div className="space-y-3">
                  {disziplin.mannschaften.map((mannschaft, index) => (
                    <div key={index} className="p-3 border rounded-lg bg-gray-50">
                      <div className="font-medium text-gray-800 mb-1">
                        👥 {mannschaft.name}
                      </div>
                      <div className="text-sm text-gray-600 mb-2">
                        <strong>Erlaubte Klassen:</strong> {mannschaft.erlaubteKlassen.join(", ")}
                      </div>
                      <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded">
                        📋 {mannschaft.regel}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}