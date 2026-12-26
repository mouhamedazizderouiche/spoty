import React from 'react';
import { Home, Library, Search, WifiOff } from 'lucide-react';
import type { ViewRoute } from '../types/music';
import { useLibrary } from '../context/LibraryContext';

interface AppShellProps {
  activeTab: 'home' | 'search' | 'library';
  onSelectTab: (tab: 'home' | 'search' | 'library') => void;
  onNavigate: (route: ViewRoute) => void;
  miniPlayer: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  onNavigate,
  miniPlayer,
  children,
}: AppShellProps) {
  const { offlineMode, playlists, downloadedTracks, likedTracks } = useLibrary();

  const navItems: { id: 'home' | 'search' | 'library'; label: string; Icon: typeof Home }[] = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'search', label: 'Search', Icon: Search },
    { id: 'library', label: 'Your Library', Icon: Library },
  ];

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#121212] text-white overflow-hidden">
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Spotify Left Sidebar */}
        <aside className="hidden md:flex md:flex-col w-64 shrink-0 bg-black p-2 gap-2">
          <div className="bg-[#121212] rounded-[8px] p-3 space-y-1">
            <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
              <img src="/icons/icon-192.png" alt="Spoty" className="w-7 h-7 rounded-full" />
              <span className="text-lg font-bold tracking-tight">Spoty</span>
              {offlineMode && (
                <span className="ml-auto text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#1ed760]/15 text-[#1ed760]">
                  Offline
                </span>
              )}
            </div>
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-[6px] text-sm font-bold transition ${
                  activeTab === id
                    ? 'text-white bg-[#1f1f1f]'
                    : 'text-[#b3b3b3] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 bg-[#121212] rounded-[8px] p-3 overflow-y-auto space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#b3b3b3] px-2">
              Quick Access
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'collection', collection: 'liked' })}
              className="w-full text-left px-2 py-2 rounded-[6px] hover:bg-[#1f1f1f] text-sm flex items-center justify-between"
            >
              <span className="font-medium truncate">Liked Songs</span>
              <span className="text-xs text-[#b3b3b3]">{likedTracks.length}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'collection', collection: 'downloads' })}
              className="w-full text-left px-2 py-2 rounded-[6px] hover:bg-[#1f1f1f] text-sm flex items-center justify-between"
            >
              <span className="font-medium truncate text-[#1ed760]">Downloads</span>
              <span className="text-xs text-[#b3b3b3]">{downloadedTracks.length}</span>
            </button>
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() =>
                  onNavigate({ kind: 'playlist', playlistId: pl.id, isLocal: true, initialPlaylist: pl })
                }
                className="w-full text-left px-2 py-2 rounded-[6px] hover:bg-[#1f1f1f] text-sm text-[#b3b3b3] hover:text-white truncate"
              >
                {pl.name}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-[#121212] relative">
          {offlineMode && (
            <div className="sticky top-0 z-20 bg-[#1ed760] text-black px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 pt-safe">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline Mode — Playing downloaded &amp; imported songs</span>
            </div>
          )}
          <div className="pb-36 md:pb-24">{children}</div>
        </main>
      </div>

      {/* Bottom Dock: Mini-Player + Mobile Spotify Tab Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 md:static pointer-events-none md:pointer-events-auto">
        <div className="pointer-events-auto mb-1 md:mb-0">{miniPlayer}</div>

        <nav
          aria-label="Primary"
          className="md:hidden pointer-events-auto bg-gradient-to-t from-black via-black/95 to-black/85 backdrop-blur-md border-t border-white/5 pb-safe"
        >
          <div className="grid grid-cols-3 h-14">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 transition ${
                    active ? 'text-white' : 'text-[#b3b3b3]'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={active ? 2.4 : 1.8} />
                  <span className="text-[11px] font-medium">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
