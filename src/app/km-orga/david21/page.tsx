"use client";

// Abgeschaltet: David21 wird nicht mehr genutzt. Die alte Seite steht in der Git-Historie.
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function David21Page() {
  return (
    <div className="container py-8 max-w-3xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/km-orga">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold text-primary">David21</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>David21 ist abgeschaltet</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground" role="status">
            David21 ist abgeschaltet. Export und Import von Dateien gibt es in der App nicht mehr.
            Das Ergebnis der Vereinsmeisterschaft (VM) trägst du beim Melden ein.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}