// src/components/ui/responsive-dialog.tsx
"use client";

import { ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ChevronLeft } from 'lucide-react';
import { useMobileDetection } from '@/hooks/use-mobile-detection';
import { cn } from '@/lib/utils';

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className
}: ResponsiveDialogProps) {
  const { isMobile, isTablet } = useMobileDetection();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Body-Scroll-Lock, solange der mobile Vollbild-Dialog offen ist –
  // verhindert, dass die Hintergrundseite scrollt ("Fenster springt nach oben").
  useEffect(() => {
    if (isMobile && open) {
      // Auch den Inhaltsbereich sperren: Das Dokument scrollt in der App-Hülle nicht, nur #app-scroll
      const bereich = document.getElementById('app-scroll');
      const prev = document.body.style.overflow;
      const prevBereich = bereich?.style.overflow ?? '';
      document.body.style.overflow = 'hidden';
      if (bereich) bereich.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
        if (bereich) bereich.style.overflow = prevBereich;
      };
    }
    return undefined;
  }, [isMobile, open]);

  if (isMobile) {
    if (!open || !mounted) return null;
    
    // Portal an body: Vorfahren mit transform/backdrop-filter wuerden position: fixed sonst einschliessen
    return createPortal(
      <>
        {/* Overlay */}
        <div 
          className="fixed inset-0 bg-black/50" 
          style={{ zIndex: 100000 }}
          onClick={() => onOpenChange(false)}
        />
        
        {/* Mobile Dialog */}
        <div style={{ zIndex: 100001 }} className={cn(
          "fixed inset-0 bg-background",
          "flex flex-col overflow-hidden",
          "pt-[env(safe-area-inset-top)]",
          className
        )}>
          {/* Mobile Header */}
          <div className="flex items-center justify-between p-4 border-b bg-background/95 backdrop-blur-sm shrink-0 z-10">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="h-9 w-9"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1 text-center">
              <h2 className="text-lg font-semibold truncate">{title}</h2>
              {description && (
                <div className="text-xs text-muted-foreground">
                  {description.split('. ').map((part, index) => (
                    <div key={index} className="truncate">{part}{index === 0 ? '' : ''}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="w-9" /> {/* Spacer for centering */}
          </div>

          {/* Mobile Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {children}
          </div>

          {/* Mobile Footer */}
          {footer && (
            <div className="border-t bg-background/95 backdrop-blur-sm p-4 pb-16 sticky bottom-0">
              {footer}
            </div>
          )}
        </div>
      </>,
      document.body
    );
  }

  if (isTablet) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent 
          className={cn(
            "max-w-2xl max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh] flex flex-col",
            className
          )}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto pr-2">
            {children}
          </div>
          
          {footer && (
            <div className="border-t pt-4 mt-4">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  // Desktop
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-4xl max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] flex flex-col", className)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        
        <div className="flex-1 overflow-y-auto pr-2">
          {children}
        </div>
        
        {footer && (
          <div className="border-t pt-6 mt-6">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
