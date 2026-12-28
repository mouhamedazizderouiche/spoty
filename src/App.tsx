import { useState } from 'react';
import type { ViewRoute } from './types/music';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { PlayerProvider } from './context/PlayerContext';
import { AppShell } from './components/AppShell';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { Toast } from './components/Toast';
import { HomeView } from './views/HomeView';
import { SearchView } from './views/SearchView';
import { LibraryView } from './views/LibraryView';
import { DetailView } from './views/DetailView';

function SpotyContent() {
  const { offlineMode, youtubeApiKey, userCountry, recordPlay, showToast, toast } = useLibrary();
  const [stack, setStack] = useState<ViewRoute[]>([{ kind: 'home' }]);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [nowPlayingPanel, setNowPlayingPanel] = useState<'none' | 'lyrics' | 'queue'>('none');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  const current = stack[stack.length - 1];
  const activeTab: 'home' | 'search' | 'library' =
    current.kind === 'search'
      ? 'search'
      : current.kind === 'library'
        ? 'library'
        : 'home';

  const selectTab = (tab: 'home' | 'search' | 'library') => {
    setStack([{ kind: tab }]);
  };

  const navigate = (route: ViewRoute) => {
    setStack((prev) => [...prev, route]);
  };

  const goBack = () => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ kind: 'home' }]));
  };

  return (
    <PlayerProvider
      offlineMode={offlineMode}
      youtubeApiKey={youtubeApiKey}
      userCountry={userCountry}
      onTrackPlayed={recordPlay}
      onPlayerError={(msg) => showToast(msg, 'error')}
    >
      <AppShell
        activeTab={activeTab}
        canGoBack={stack.length > 1}
        onGoBack={goBack}
        onSelectTab={selectTab}
        onNavigate={navigate}
        globalSearchQuery={globalSearchQuery}
        onGlobalSearch={setGlobalSearchQuery}
        onOpenNowPlaying={(initialPanel = 'none') => {
          setNowPlayingPanel(initialPanel);
          setNowPlayingOpen(true);
        }}
        miniPlayer={
          <MiniPlayer
            onOpenNowPlaying={() => {
              setNowPlayingPanel('none');
              setNowPlayingOpen(true);
            }}
          />
        }
      >
        {current.kind === 'home' && <HomeView onNavigate={navigate} />}
        {current.kind === 'search' && (
          <SearchView
            onNavigate={navigate}
            externalQuery={globalSearchQuery}
            onExternalQueryChange={setGlobalSearchQuery}
          />
        )}
        {current.kind === 'library' && <LibraryView onNavigate={navigate} />}
        {current.kind !== 'home' && current.kind !== 'search' && current.kind !== 'library' && (
          <DetailView route={current} onBack={goBack} />
        )}
      </AppShell>

      <NowPlayingSheet
        isOpen={nowPlayingOpen}
        initialPanel={nowPlayingPanel}
        onClose={() => {
          setNowPlayingOpen(false);
          setNowPlayingPanel('none');
        }}
        onNavigate={navigate}
      />

      <Toast toast={toast} />
    </PlayerProvider>
  );
}

export function App() {
  return (
    <LibraryProvider>
      <SpotyContent />
    </LibraryProvider>
  );
}

export default App;
