import { useEffect } from 'react';

export type KeyboardShortcutHandlers = {
  onTogglePlayPause?: () => void;
  onNextTrack?: () => void;
  onToggleFullscreen?: () => void;
  onExitFullscreen?: () => void;
  onOpenRanking?: () => void;
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Atalhos globais do app:
 * - Espaço: play/pause
 * - N: próxima música
 * - F: fullscreen
 * - Esc: sai do fullscreen
 * - R: abre ranking
 */
export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      const key = event.key;

      if (event.code === 'Space' || key === ' ') {
        event.preventDefault();
        handlers.onTogglePlayPause?.();
        return;
      }

      if (key === 'n' || key === 'N') {
        event.preventDefault();
        handlers.onNextTrack?.();
        return;
      }

      if (key === 'f' || key === 'F') {
        event.preventDefault();
        handlers.onToggleFullscreen?.();
        return;
      }

      if (key === 'Escape') {
        if (document.fullscreenElement) {
          event.preventDefault();
          handlers.onExitFullscreen?.();
        }
        return;
      }

      if (key === 'r' || key === 'R') {
        event.preventDefault();
        handlers.onOpenRanking?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
}
