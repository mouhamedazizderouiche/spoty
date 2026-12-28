import { useState } from 'react';
import {
  ArrowDownCircle,
  Download,
  Heart,
  ListPlus,
  MoreHorizontal,
  PlusCircle,
  Share,
  Trash2,
} from 'lucide-react';
import type { Track } from '../types/music';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { formatDuration } from '../utils/format';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import { createRadioLogoSvg } from '../services/radioApi';

interface TrackRowProps {
  track: Track;
  index?: number;
  trackList?: Track[];
  onRemoveFromPlaylist?: () => void;
  showIndex?: boolean;
}

export function TrackRow({
  track,
  index,
  trackList,
  onRemoveFromPlaylist,
  showIndex = false,
}: TrackRowProps) {
  const { currentTrack, isPlaying, playTrack, addToQueue } = usePlayer();
  const {
    isLiked,
    toggleLike,
    isDownloaded,
    downloadProgress,
    startDownload,
    removeDownload,
    exportDownload,
    playlists,
    addTrackToPlaylist,
    showToast,
  } = useLibrary();

  const [menuOpen, setMenuOpen] = useState(false);
  const [playlistPickerOpen, setPlaylistPickerOpen] = useState(false);

  const isActive = currentTrack?.id === track.id;
  const liked = isLiked(track.id);
  const downloaded = isDownloaded(track.id);
  const canDownloadOffline =
    !track.isLive &&
    track.source !== 'radio' &&
    track.source !== 'deezer' &&
    track.source !== 'itunes' &&
    !track.isPreview;
  const progress = downloadProgress[track.id];

  return (
    <>
      <div
        className={`group flex items-center gap-3 px-4 py-2 rounded-[6px] transition-colors duration-150 active:bg-white/10 hover:bg-white/[0.06] cursor-pointer ${
          isActive ? 'bg-white/[0.05]' : ''
        }`}
        onClick={() => void playTrack(track, trackList)}
      >
        {showIndex && typeof index === 'number' && (
          <div className="w-6 text-center text-sm text-[#b3b3b3] shrink-0">
            {isActive && isPlaying ? (
              <div className="flex items-end justify-center gap-[2px] h-3.5">
                <span className="w-[3px] h-full bg-[#1ed760] rounded-full eq-bar-1" />
                <span className="w-[3px] h-full bg-[#1ed760] rounded-full eq-bar-2" />
                <span className="w-[3px] h-full bg-[#1ed760] rounded-full eq-bar-3" />
              </div>
            ) : (
              <span className={isActive ? 'text-[#1ed760] font-semibold' : ''}>{index + 1}</span>
            )}
          </div>
        )}

        <div className="relative w-12 h-12 rounded-[5px] overflow-hidden bg-[#242424] shrink-0 shadow-sm">
          <img
            src={track.artwork || (track.isLive ? createRadioLogoSvg(track.title, track.genre) : FALLBACK_ARTWORK)}
            alt={track.title}
            loading="lazy"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied) return;
              img.dataset.fallbackApplied = '1';
              img.src = track.isLive
                ? createRadioLogoSvg(track.title, track.genre)
                : FALLBACK_ARTWORK;
            }}
            className="w-full h-full object-cover"
          />
          {!showIndex && isActive && isPlaying && (
            <div className="absolute inset-0 bg-black/55 flex items-end justify-center pb-2 gap-[2px]">
              <span className="w-[3px] h-3.5 bg-[#1ed760] rounded-full eq-bar-1" />
              <span className="w-[3px] h-3.5 bg-[#1ed760] rounded-full eq-bar-2" />
              <span className="w-[3px] h-3.5 bg-[#1ed760] rounded-full eq-bar-3" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-[15px] font-medium truncate leading-tight ${
              isActive ? 'text-[#1ed760]' : 'text-white'
            }`}
          >
            {track.title}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            {downloaded && (
              <ArrowDownCircle
                className="w-3.5 h-3.5 text-[#1ed760] shrink-0"
                aria-label="Downloaded"
              />
            )}
            {track.isLive && (
              <span className="text-[9.5px] font-bold uppercase px-1.5 py-[1px] rounded-[3px] bg-red-500/20 text-red-300 shrink-0">
                LIVE
              </span>
            )}
            <p className="text-[13px] text-[#b3b3b3] truncate">{track.artist}</p>
          </div>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {progress !== undefined ? (
            <span className="text-[11px] font-semibold text-[#1ed760] w-9 text-center tabular-nums">
              {progress}%
            </span>
          ) : !downloaded && canDownloadOffline ? (
            <button
              type="button"
              aria-label={`Download ${track.title}`}
              onClick={() => void startDownload(track)}
              className="w-10 h-10 flex items-center justify-center rounded-full text-[#b3b3b3] hover:text-white active:scale-90 transition"
            >
              <Download className="w-4 h-4" />
            </button>
          ) : null}

          <span className="hidden sm:inline text-xs text-[#b3b3b3] w-10 text-right tabular-nums">
            {formatDuration(track.duration)}
          </span>

          <button
            type="button"
            aria-label={`More options for ${track.title}`}
            onClick={() => setMenuOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full text-[#b3b3b3] hover:text-white active:scale-90 transition"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center spoty-sheet animate-backdrop"
          onClick={() => {
            setMenuOpen(false);
            setPlaylistPickerOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg bg-[#1f1f1f] rounded-t-2xl p-4 pb-safe space-y-2 border-t border-white/10 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pb-1">
              <div className="w-9 h-1 rounded-full bg-white/20" />
            </div>
            <div className="flex items-center gap-3 pb-3 border-b border-white/10">
              <img
                src={track.artwork || FALLBACK_ARTWORK}
                alt={track.title}
                className="w-12 h-12 rounded-[6px] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-white truncate">{track.title}</p>
                <p className="text-sm text-[#b3b3b3] truncate">{track.artist}</p>
              </div>
            </div>

            {playlistPickerOpen ? (
              <div className="space-y-1 max-h-60 overflow-y-auto">
                <p className="text-xs uppercase tracking-wider text-[#b3b3b3] px-2 py-1">
                  Add to playlist
                </p>
                {playlists.length === 0 ? (
                  <p className="text-sm text-[#b3b3b3] px-2 py-4">
                    No playlists yet. Create one in Your Library.
                  </p>
                ) : (
                  playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        void addTrackToPlaylist(pl.id, track);
                        setPlaylistPickerOpen(false);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-3 rounded-lg hover:bg-white/10 text-left text-white"
                    >
                      <span className="truncate font-medium">{pl.name}</span>
                      <span className="text-xs text-[#b3b3b3]">{pl.tracks.length} songs</span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    toggleLike(track);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-white"
                >
                  <Heart className={`w-5 h-5 ${liked ? 'fill-[#1ed760] text-[#1ed760]' : ''}`} />
                  <span>{liked ? 'Remove from Liked Songs' : 'Like Song'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addToQueue(track);
                    showToast(`Added "${track.title}" to queue`, 'info');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-white"
                >
                  <ListPlus className="w-5 h-5" />
                  <span>Add to Queue</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPlaylistPickerOpen(true)}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-white"
                >
                  <PlusCircle className="w-5 h-5" />
                  <span>Add to Playlist</span>
                </button>

                {downloaded ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        void exportDownload(track.id);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-white"
                    >
                      <Share className="w-5 h-5 text-[#1ed760]" />
                      <span>Save Audio to iPhone Files</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void removeDownload(track.id);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-red-400"
                    >
                      <Trash2 className="w-5 h-5" />
                      <span>Remove Download</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void startDownload(track);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-white"
                  >
                    <Download className="w-5 h-5 text-[#1ed760]" />
                    <span>Download for Offline</span>
                  </button>
                )}

                {onRemoveFromPlaylist && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveFromPlaylist();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-white/10 text-red-400"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>Remove from this Playlist</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setPlaylistPickerOpen(false);
              }}
              className="w-full py-3 mt-2 rounded-full bg-white/10 text-sm font-semibold text-white active:scale-[0.98] transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
