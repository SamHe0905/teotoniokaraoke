import { useEffect, useRef, useState } from 'react';

type IntroVideoBackdropProps = {
  /** Só reproduz na tela de abertura do Palco; pausa imediatamente ao começar uma música */
  active: boolean;
};

type VideoAvailability = {
  checked: boolean;
  hasStart: boolean;
  hasLoop: boolean;
};

async function checkVideoExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') ?? '';
    return ct.startsWith('video/') || ct === 'application/octet-stream' || ct === '';
  } catch {
    return false;
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function IntroVideoBackdrop({ active }: IntroVideoBackdropProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [availability, setAvailability] = useState<VideoAvailability>({
    checked: false,
    hasStart: false,
    hasLoop: false,
  });
  const [phase, setPhase] = useState<'start' | 'loop'>('start');
  const [failed, setFailed] = useState(false);

  const startVideoRef = useRef<HTMLVideoElement>(null);
  const loopVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;

    const probe = async () => {
      const [hasStart, hasLoop] = await Promise.all([
        checkVideoExists('/intro-start.mp4'),
        checkVideoExists('/intro.mp4'),
      ]);
      if (cancelled) return;
      setAvailability({ checked: true, hasStart, hasLoop });
      setPhase(hasStart ? 'start' : 'loop');
    };

    void probe();
    return () => {
      cancelled = true;
    };
  }, [reducedMotion]);

  useEffect(() => {
    const startEl = startVideoRef.current;
    const loopEl = loopVideoRef.current;

    if (!active || reducedMotion || failed) {
      startEl?.pause();
      loopEl?.pause();
      return;
    }

    if (phase === 'start' && availability.hasStart) {
      loopEl?.pause();
      void startEl?.play().catch(() => {});
    } else if (availability.hasLoop) {
      startEl?.pause();
      void loopEl?.play().catch(() => {});
    }
  }, [active, phase, availability.hasStart, availability.hasLoop, reducedMotion, failed]);

  useEffect(() => {
    return () => {
      startVideoRef.current?.pause();
      loopVideoRef.current?.pause();
    };
  }, []);

  if (
    !active ||
    reducedMotion ||
    failed ||
    !availability.checked ||
    (!availability.hasStart && !availability.hasLoop)
  ) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden bg-stage"
    >
      {availability.hasStart && phase === 'start' && (
        <video
          ref={startVideoRef}
          src="/intro-start.mp4"
          poster="/brand/logo-full.webp"
          muted
          playsInline
          autoPlay
          preload="metadata"
          onEnded={() => {
            if (availability.hasLoop) {
              setPhase('loop');
            }
          }}
          onError={() => {
            if (availability.hasLoop) {
              setPhase('loop');
            } else {
              setFailed(true);
            }
          }}
          className="h-full w-full object-cover opacity-35 blur-[2px] scale-[1.03]"
        />
      )}

      {availability.hasLoop && (
        <video
          ref={loopVideoRef}
          src="/intro.mp4"
          poster="/brand/logo-full.webp"
          muted
          loop
          playsInline
          autoPlay={phase === 'loop'}
          preload="metadata"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover blur-[2px] scale-[1.03] transition-opacity duration-700 ${
            phase === 'loop' ? 'opacity-35' : 'opacity-0 absolute inset-0'
          }`}
        />
      )}

      {/* Vinheta suave que deixa o logo neon brilhar limpo no centro */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(10,10,15,0.58) 0%, rgba(10,10,15,0.82) 60%, rgba(10,10,15,0.97) 100%)',
        }}
      />
    </div>
  );
}
