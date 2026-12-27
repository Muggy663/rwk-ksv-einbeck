"use client";

import { useState } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HelpTooltipProps {
  text: string;
  className?: string;
  iconClassName?: string;
}

export function HelpTooltip({ text, className, iconClassName }: HelpTooltipProps) {
  // Gesteuert, damit auch ein Fingertipp den Hinweis öffnet und wieder schließt:
  // Handy und App haben keinen Mauszeiger, Radix-Tooltips öffnen sonst nur beim Darüberfahren.
  const [offen, setOffen] = useState(false);
  return (
    <TooltipProvider>
      <Tooltip delayDuration={300} open={offen} onOpenChange={setOffen}>
        <TooltipTrigger asChild>
          <button 
            className={cn("inline-flex focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 rounded-full", className)} 
            type="button"
            aria-label="Hilfe"
            // Nicht an ein umgebendes Label/Formular weitergeben (sonst würde z. B. eine Checkbox umgeschaltet)
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOffen((o) => !o); }}
          >
            <HelpCircle className={cn("h-4 w-4 text-muted-foreground", iconClassName)} />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <p>{text}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
