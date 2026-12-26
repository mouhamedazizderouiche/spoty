import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import type { ToastMessage } from '../context/LibraryContext';

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;

  const Icon =
    toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;
  const accent =
    toast.type === 'success'
      ? 'text-[#1ed760]'
      : toast.type === 'error'
        ? 'text-red-400'
        : 'text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-sm pointer-events-none pt-safe"
    >
      <div className="bg-[#282828] border border-white/10 shadow-2xl rounded-lg px-4 py-3 flex items-center gap-3">
        <Icon className={`w-5 h-5 shrink-0 ${accent}`} />
        <p className="text-sm font-medium text-white leading-snug">{toast.text}</p>
      </div>
    </div>
  );
}
