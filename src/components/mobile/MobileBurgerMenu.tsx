"use client"

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X, Home, Users, Trophy, FileText, User, BarChart3, Calendar, BookOpen, MessageSquare, LogOut, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { APP_VERSION } from '@/lib/version'

interface NavItem {
  href: string
  icon: React.ComponentType<{ className?: string }>
  label: string
  requiresAuth?: boolean
}

// Hauptbereich
const mainNavItems: NavItem[] = [
  { href: '/', icon: Home, label: 'Startseite' },
  { href: '/rwk-tabellen', icon: Trophy, label: 'RWK Tabellen' },
  { href: '/statistik', icon: BarChart3, label: 'Statistiken' },
  { href: '/termine', icon: Calendar, label: 'Termine' },
  { href: '/ligalisten', icon: FileText, label: 'Ligalisten' },
  { href: '/vereine', icon: Users, label: 'Vereine' },
  { href: '/dokumente', icon: FileText, label: 'Dokumente' },
]

// Zusatz-Feature (kein Kern-RWK/KM) – im Menü bewusst abgesetzt
const extraNavItems: NavItem[] = [
  { href: '/schiessnachweis', icon: Target, label: 'Schießnachweis' },
]

// Hilfe & Support
const helpNavItems: NavItem[] = [
  { href: '/handbuch', icon: BookOpen, label: 'Handbuch' },
  { href: '/schiesssport-erklaerung', icon: BookOpen, label: 'Schießsport erklärt' },
  { href: '/support', icon: MessageSquare, label: 'Support' },
]

// Mein Bereich
const userNavItems: NavItem[] = [
  { href: '/dashboard-auswahl', icon: Users, label: 'Arbeitsbereich', requiresAuth: true },
  { href: '/login', icon: User, label: 'Anmelden' },
]

export function MobileBurgerMenu() {
  const [isOpen, setIsOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const pathname = usePathname()
  const { user, signOut } = useAuth()

  const filterItems = (items: NavItem[]) => items.filter(item => {
    if (item.requiresAuth && !user) return false
    if (item.href === '/login' && user) return false
    return true
  })

  const filteredMainItems = filterItems(mainNavItems)
  const filteredExtraItems = filterItems(extraNavItems)
  const filteredHelpItems = filterItems(helpNavItems)
  const filteredUserItems = filterItems(userNavItems)

  const toggleMenu = () => setIsOpen(!isOpen)
  const closeMenu = () => setIsOpen(false)

  return (
    <>
      {/* Burger Button */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleMenu}
        className="relative z-50"
      >
        {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      {/* Overlay und Panel per Portal an body: der Header hat backdrop-filter und wuerde sonst position: fixed einschliessen */}
      {mounted && isOpen && createPortal(<>
        <div 
          className="fixed inset-0 bg-black/50"
          style={{ zIndex: 100000 }}
          onClick={closeMenu}
        />

      {/* Menu Panel - Only render when open */}
      {(
        <div style={{ zIndex: 100001 }} className="fixed right-0 top-0 h-[100dvh] w-72 sm:w-80 max-w-[85vw] bg-background border-l shadow-lg transform transition-transform duration-300 ease-in-out pt-safe-area-top pb-safe-area-bottom translate-x-0 overflow-hidden">
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b">
            <h2 className="text-lg font-semibold">Menü</h2>
            <Button variant="ghost" size="icon" onClick={closeMenu}>
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Menu Items */}
          <div className="flex-1 overflow-y-auto p-3 pb-safe-area-bottom">
            <nav className="space-y-4">
              {/* Hauptbereich */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">Hauptbereich</h3>
                <div className="space-y-1">
                  {filteredMainItems.map((item) => {
                    const Icon = item.icon
                    const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))
                    return (
                      <Link key={item.href} href={item.href} onClick={closeMenu}
                        className={cn("flex items-center gap-3 px-3 py-3 rounded-lg transition-colors w-full min-w-0 text-sm font-medium overflow-hidden",
                          isActive ? "text-primary-foreground bg-primary dark:text-white dark:bg-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                      >
                        <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-primary-foreground dark:text-white" : "text-muted-foreground")} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>

              {/* Extra – abgesetztes Zusatz-Feature */}
              <div className="border-t pt-3">
                <h3 className="mb-2 flex items-center gap-1.5 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Extra
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium normal-case text-primary-foreground">Bonus</span>
                </h3>
                <div className="space-y-1">
                  {filteredExtraItems.map((item) => {
                    const Icon = item.icon
                    const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))
                    return (
                      <Link key={item.href} href={item.href} onClick={closeMenu}
                        className={cn("flex items-center gap-3 px-3 py-3 rounded-lg transition-colors w-full min-w-0 text-sm font-medium overflow-hidden",
                          isActive ? "text-primary-foreground bg-primary dark:text-white dark:bg-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                      >
                        <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-primary-foreground dark:text-white" : "text-muted-foreground")} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>

              {/* Mein Bereich */}
              {user && (
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">Mein Bereich</h3>
                  <div className="space-y-1">
                    {filteredUserItems.map((item) => {
                      const Icon = item.icon
                      const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))
                      return (
                        <Link key={item.href} href={item.href} onClick={closeMenu}
                          className={cn("flex items-center gap-3 px-3 py-3 rounded-lg transition-colors w-full min-w-0 text-sm font-medium overflow-hidden",
                            isActive ? "text-primary-foreground bg-primary dark:text-white dark:bg-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                        >
                          <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-primary-foreground dark:text-white" : "text-muted-foreground")} />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Hilfe & Support */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">Hilfe & Support</h3>
                <div className="space-y-1">
                  {filteredHelpItems.map((item) => {
                    const Icon = item.icon
                    const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))
                    return (
                      <Link key={item.href} href={item.href} onClick={closeMenu}
                        className={cn("flex items-center gap-3 px-3 py-3 rounded-lg transition-colors w-full min-w-0 text-sm font-medium overflow-hidden",
                          isActive ? "text-primary-foreground bg-primary dark:text-white dark:bg-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                      >
                        <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-primary-foreground dark:text-white" : "text-muted-foreground")} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
              
              {/* Logout Button for authenticated users */}
              {user && (
                <div className="pt-2 border-t">
                  <button
                    onClick={() => {
                      signOut()
                      closeMenu()
                    }}
                    className={cn(
                      "flex items-center gap-3 px-3 py-3 rounded-lg transition-colors w-full min-w-0",
                      "text-sm font-medium overflow-hidden",
                      "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    <LogOut className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
                    <span className="truncate">Abmelden</span>
                  </button>
                </div>
              )}
            </nav>
          </div>

          {/* Footer with safe area */}
          <div className="p-3 border-t pb-safe-area-bottom">
            <p className="text-xs text-muted-foreground text-center truncate">
              RWK KSV Einbeck v{APP_VERSION.web}
            </p>
          </div>
        </div>
        </div>
      )}
      </>, document.body)}
    </>
  )
}
