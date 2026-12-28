import { useRef, useState } from 'react';
import {
  ArrowDownCircle,
  FolderUp,
  Globe,
  HardDrive,
  Heart,
  KeyRound,
  ListMusic,
  Plus,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type { ViewRoute } from '../types/music';
import { useLibrary } from '../context/LibraryContext';
import { formatBytes } from '../utils/format';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import { getRegionProfile, SUPPORTED_REGIONS } from '../services/regionService';

interface LibraryViewProps {
  onNavigate: (route: ViewRoute) => void;
}

type FilterChip = 'all' | 'playlists' | 'downloads' | 'artists';

export function LibraryView({ onNavigate }: LibraryViewProps) {
  const {
    likedTracks,
    playlists,
    downloadedTracks,
    importedTracks,
    savedArtists,
    offlineMode,
    youtubeApiKey,
    userCountry,
    totalBytes,
    setOfflineMode,
    setYouTubeApiKey,
    setUserCountry,
    createPlaylist,
    generateSmartPlaylist,
    clearDownloads,
    importFiles,
  } = useLibrary();

  const region = getRegionProfile(userCountry);
  const [chip, setChip] = useState<FilterChip>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [smartSeed, setSmartSeed] = useState('');
  const [creatingSmart, setCreatingSmart] = useState(false);
  const [ytDraft, setYtDraft] = useState(youtubeApiKey);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCreate = async () => {
    if (smartSeed.trim()) {
      setCreatingSmart(true);
      try {
        const pl = await generateSmartPlaylist(playlistName || `${smartSeed} Mix`, smartSeed);
        setPlaylistName('');
        setSmartSeed('');
        setCreateOpen(false);
        onNavigate({
          kind: 'playlist',
          playlistId: pl.id,
          isLocal: true,
          initialPlaylist: pl,
        });
      } finally {
        setCreatingSmart(false);
      }
      return;
    }
    await createPlaylist(playlistName);
    setPlaylistName('');
    setCreateOpen(false);
  };

  return (
    <div className="min-h-full pt-3 md:pt-5 px-4 space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between pt-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#1ed760] text-black font-bold flex items-center justify-center text-sm">
            S
          </div>
          <h1 className="text-[24px] font-bold tracking-tight">Your Library</h1>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Import local songs"
            onClick={() => fileInputRef.current?.click()}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 text-white"
            title="Import MP3/M4A from Files"
          >
            <FolderUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Create playlist"
            onClick={() => setCreateOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 text-white"
          >
            <Plus className="w-6 h-6" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Import audio files"
            accept="audio/*,.mp3,.m4a,.wav,.ogg"
            multiple
            className="hidden"
            onChange={(e) => {
              const list = e.target.files ? Array.from(e.target.files) : [];
              if (list.length > 0) void importFiles(list);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {(['all', 'playlists', 'downloads', 'artists'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setChip(item)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize shrink-0 transition ${
              chip === item
                ? 'bg-[#1ed760] text-black'
                : 'bg-[#1f1f1f] text-white hover:bg-[#333333]'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* Offline Mode + Storage Panel */}
      <div className="rounded-[8px] bg-[#1f1f1f] p-4 space-y-3 border border-white/5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <WifiOff className={`w-5 h-5 ${offlineMode ? 'text-[#1ed760]' : 'text-[#b3b3b3]'}`} />
            <div>
              <p className="text-sm font-semibold text-white">Offline Mode</p>
              <p className="text-xs text-[#b3b3b3]">Only play downloaded &amp; imported tracks</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={offlineMode}
            aria-label="Offline Mode"
            onClick={() => setOfflineMode(!offlineMode)}
            className={`w-12 h-7 rounded-full p-1 transition ${
              offlineMode ? 'bg-[#1ed760]' : 'bg-[#333333]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                offlineMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs text-[#b3b3b3]">
            <HardDrive className="w-4 h-4" />
            <span>Offline storage used:</span>
            <strong className="text-white">{formatBytes(totalBytes)}</strong>
          </div>
          {totalBytes > 0 && (
            <button
              type="button"
              onClick={() => void clearDownloads()}
              className="flex items-center gap-1 text-xs font-semibold text-red-400 hover:text-red-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Detected Country / Region Selector */}
        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Globe className="w-4 h-4 text-[#1ed760]" />
            <span>Your Country ({region.flag} {region.name})</span>
          </div>
          <select
            aria-label="Region country"
            value={userCountry}
            onChange={(e) => setUserCountry(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-[#121212] border border-white/15 text-xs font-bold text-white focus:border-[#1ed760] focus:outline-none"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-[#181818] text-white">
                {r.flag} {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* YouTube Full-Song Mode API Key (Mobile & Desktop) */}
        <div className="pt-2.5 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <KeyRound className="w-4 h-4 text-[#1ed760]" />
              <span>YouTube Full-Song Mode</span>
            </div>
            <span className="text-[11px] font-semibold text-[#1ed760]">
              {youtubeApiKey ? 'Active' : 'Optional (Free)'}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={ytDraft}
              onChange={(e) => setYtDraft(e.target.value)}
              placeholder="Paste free YouTube Data API v3 key"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#121212] border border-white/10 text-xs text-white focus:border-[#1ed760] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setYouTubeApiKey(ytDraft)}
              className="px-3.5 py-2 rounded-lg bg-[#1ed760] text-black text-xs font-bold shrink-0"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      {/* Library Items List */}
      <div className="space-y-2">
        {(chip === 'all' || chip === 'playlists') && (
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'collection', collection: 'liked' })}
            className="w-full flex items-center gap-3.5 p-2 rounded-[6px] hover:bg-white/5 text-left"
          >
            <div className="w-14 h-14 rounded-[6px] bg-gradient-to-br from-[#450af5] to-[#c4efd9] flex items-center justify-center shrink-0">
              <Heart className="w-6 h-6 text-white fill-white" />
            </div>
            <div>
              <p className="text-[15px] font-semibold text-white">Liked Songs</p>
              <p className="text-[13px] text-[#b3b3b3]">Playlist • {likedTracks.length} songs</p>
            </div>
          </button>
        )}

        {(chip === 'all' || chip === 'downloads') && (
          <>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'collection', collection: 'downloads' })}
              className="w-full flex items-center gap-3.5 p-2 rounded-[6px] hover:bg-white/5 text-left"
            >
              <div className="w-14 h-14 rounded-[6px] bg-gradient-to-br from-[#006450] to-[#1ed760] flex items-center justify-center shrink-0">
                <ArrowDownCircle className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-white">Downloads</p>
                <p className="text-[13px] text-[#b3b3b3]">
                  Offline • {downloadedTracks.length} songs
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ kind: 'collection', collection: 'imported' })}
              className="w-full flex items-center gap-3.5 p-2 rounded-[6px] hover:bg-white/5 text-left"
            >
              <div className="w-14 h-14 rounded-[6px] bg-gradient-to-br from-[#1e3264] to-[#477d95] flex items-center justify-center shrink-0">
                <FolderUp className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-white">Imported from iPhone Files</p>
                <p className="text-[13px] text-[#b3b3b3]">
                  Local MP3/M4A • {importedTracks.length} songs
                </p>
              </div>
            </button>
          </>
        )}

        {(chip === 'all' || chip === 'playlists') &&
          playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() =>
                onNavigate({
                  kind: 'playlist',
                  playlistId: pl.id,
                  isLocal: true,
                  initialPlaylist: pl,
                })
              }
              className="w-full flex items-center gap-3.5 p-2 rounded-[6px] hover:bg-white/5 text-left"
            >
              {pl.artwork ? (
                <img
                  src={pl.artwork}
                  alt={pl.name}
                  className="w-14 h-14 rounded-[6px] object-cover shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-[6px] bg-[#282828] flex items-center justify-center shrink-0">
                  <ListMusic className="w-6 h-6 text-[#b3b3b3]" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-white truncate">{pl.name}</p>
                <p className="text-[13px] text-[#b3b3b3]">
                  Playlist • {pl.tracks.length} songs
                </p>
              </div>
            </button>
          ))}

        {(chip === 'all' || chip === 'artists') &&
          savedArtists.map((artist) => (
            <button
              key={artist.id}
              type="button"
              onClick={() =>
                onNavigate({ kind: 'artist', artistId: artist.id, initialArtist: artist })
              }
              className="w-full flex items-center gap-3.5 p-2 rounded-[6px] hover:bg-white/5 text-left"
            >
              <img
                src={artist.avatar || FALLBACK_ARTWORK}
                alt={artist.name}
                className="w-14 h-14 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-white truncate">{artist.name}</p>
                <p className="text-[13px] text-[#b3b3b3]">Artist</p>
              </div>
            </button>
          ))}
      </div>

      {/* Create / Smart Playlist Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 spoty-sheet"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#1f1f1f] rounded-2xl p-6 space-y-4 border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-white text-center">Create Playlist</h2>
            <input
              type="text"
              autoFocus
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate();
              }}
              placeholder="My Playlist"
              className="w-full bg-transparent border-b border-white/30 focus:border-[#1ed760] py-2 text-center text-xl font-bold text-white focus:outline-none"
            />

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1ed760]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Optional: Auto-fill songs by rapper or vibe</span>
              </label>
              <input
                type="text"
                value={smartSeed}
                onChange={(e) => setSmartSeed(e.target.value)}
                placeholder={`e.g. ${region.seedArtists.slice(0, 2).join(', ')} (typos ok!)`}
                className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 focus:border-[#1ed760] text-xs text-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {region.playlistMoods.map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => {
                      setPlaylistName(m.label);
                      setSmartSeed(m.query);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white"
                  >
                    {region.flag} {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex-1 py-2.5 rounded-full border border-white/25 text-sm font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingSmart}
                onClick={() => void handleCreate()}
                className="flex-1 py-2.5 rounded-full bg-[#1ed760] text-sm font-bold text-black disabled:opacity-50"
              >
                {creatingSmart ? 'Building...' : smartSeed.trim() ? 'Smart Create' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
