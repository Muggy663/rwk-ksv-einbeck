// src/components/ui/mobile-enhancements.tsx
"use client";
import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronUp, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';

// Der Inhalt scrollt im Bereich #app-scroll (App-Hülle), nicht im Dokument.
// window.scrollY ist dort immer 0 und darf nicht mehr verwendet werden.
function scrollBereich(): HTMLElement | Window {
  if (typeof document === 'undefined') return window;
  return (document.getElementById('app-scroll') as HTMLElement | null) ?? window;
}
function scrollPosition(): number {
  const ziel = scrollBereich();
  return ziel instanceof Window ? ziel.scrollY : ziel.scrollTop;
}

// Pull-to-Refresh Hook
export function usePullToRefresh(onRefresh: () => Promise<void>) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  // Refs statt State: Der Listener bleibt registriert, die Geste wird nicht bei jeder Bewegung zurückgesetzt
  const startYRef = useRef(0);
  const distanzRef = useRef(0);
  const laeuftRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      startYRef.current = scrollPosition() <= 0 ? e.touches[0].clientY : 0;
      distanzRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!startYRef.current || scrollPosition() > 0) return;
      const distance = Math.max(0, e.touches[0].clientY - startYRef.current);
      distanzRef.current = distance;
      setPullDistance(Math.min(distance, 100));
    };

    const handleTouchEnd = async () => {
      const distanz = distanzRef.current;
      startYRef.current = 0;
      distanzRef.current = 0;
      setPullDistance(0);
      if (distanz > 80 && !laeuftRef.current) {
        laeuftRef.current = true;
        setIsRefreshing(true);
        try {
          await onRefreshRef.current();
        } finally {
          laeuftRef.current = false;
          setIsRefreshing(false);
        }
      }
    };

    // passive: Das Scrollen wird nie blockiert (früher preventDefault ab 80 px, das sperrte das Hochscrollen)
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('touchend', handleTouchEnd);

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, []);

  return { isRefreshing, pullDistance };
}

// Scroll-to-Top Button
export function ScrollToTopButton() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const ziel = scrollBereich();
    const toggleVisibility = () => {
      setIsVisible(scrollPosition() > 300);
    };

    ziel.addEventListener('scroll', toggleVisibility, { passive: true });
    return () => ziel.removeEventListener('scroll', toggleVisibility);
  }, []);

  const scrollToTop = () => {
    scrollBereich().scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  if (!isVisible) return null;

  return (
    <Button
      onClick={scrollToTop}
      size="sm"
      className="fixed bottom-20 right-4 z-50 rounded-full shadow-lg"
      aria-label="Nach oben scrollen"
    >
      <ChevronUp className="h-4 w-4" />
    </Button>
  );
}

// Touch-optimierte Tabelle
interface TouchTableProps {
  children: React.ReactNode;
  className?: string;
}

export function TouchTable({ children, className }: TouchTableProps) {
  return (
    <div className={cn(
      "overflow-x-auto -mx-4 px-4",
      "scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent",
      className
    )}>
      <div className="min-w-full">
        {children}
      </div>
    </div>
  );
}

// Swipe-to-Action Row
interface SwipeRowProps {
  children: React.ReactNode;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  leftAction?: React.ReactNode;
  rightAction?: React.ReactNode;
  className?: string;
}

export function SwipeRow({ 
  children, 
  onSwipeLeft, 
  onSwipeRight, 
  leftAction, 
  rightAction,
  className 
}: SwipeRowProps) {
  const [swipeX, setSwipeX] = useState(0);
  const [startX, setStartX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    setStartX(e.touches[0].clientX);
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const currentX = e.touches[0].clientX;
    const diff = currentX - startX;
    setSwipeX(Math.max(-100, Math.min(100, diff)));
  };

  const handleTouchEnd = () => {
    if (Math.abs(swipeX) > 50) {
      if (swipeX > 0 && onSwipeRight) {
        onSwipeRight();
      } else if (swipeX < 0 && onSwipeLeft) {
        onSwipeLeft();
      }
    }
    setSwipeX(0);
    setIsDragging(false);
  };

  return (
    <div className="relative overflow-hidden">
      {/* Left Action */}
      {leftAction && (
        <div className="absolute left-0 top-0 h-full flex items-center px-4 bg-green-500 text-white">
          {leftAction}
        </div>
      )}
      
      {/* Right Action */}
      {rightAction && (
        <div className="absolute right-0 top-0 h-full flex items-center px-4 bg-red-500 text-white">
          {rightAction}
        </div>
      )}
      
      {/* Main Content */}
      <div
        className={cn(
          "transition-transform duration-200 bg-background",
          className
        )}
        style={{ transform: `translateX(${swipeX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}

// Network Status Indicator
export function NetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-0 left-0 right-0 bg-red-500 text-white text-center py-2 text-sm z-50">
      <WifiOff className="inline h-4 w-4 mr-2" />
      Keine Internetverbindung
    </div>
  );
}

// Haptic Feedback (für native Apps)
export function useHapticFeedback() {
  const triggerHaptic = (type: 'light' | 'medium' | 'heavy' = 'light') => {
    if (typeof window !== 'undefined' && 'Capacitor' in window) {
      // @ts-ignore
      window.Capacitor?.Plugins?.Haptics?.impact({ style: type });
    }
  };

  return { triggerHaptic };
}