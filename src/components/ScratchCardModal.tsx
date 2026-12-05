'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CoinIcon from '@/components/CoinIcon';
import { X } from 'lucide-react';

export interface ScratchCardPrize {
  id: string;
  name: string;
  description?: string;
  reward_type: string;
  reward_value: number;
}

interface ScratchCardModalProps {
  userCoins: number;
  playCost: number;
  prizes: ScratchCardPrize[];
  onScratch: () => Promise<{ coin_balance: number; prize: ScratchCardPrize }>;
  onClose: () => void;
  gridCount?: number;
}

type Phase = 'idle' | 'loading' | 'scratching' | 'revealed';

function rewardIcon(type: string) {
  if (type === 'coins') return '🪙';
  if (type === 'subscription_days' || type === 'subscription_months') return '👑';
  if (type === 'tryout_lifetime') return '🎟️';
  if (type === 'zonk') return '💨';
  return '🎁';
}

function pickQuickCard(count: number) {
  return Math.floor(Math.random() * count);
}

export default function ScratchCardModal({ userCoins, playCost, prizes, onScratch, onClose, gridCount = 12 }: ScratchCardModalProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [selected, setSelected] = useState<number | null>(null);
  const [prize, setPrize] = useState<ScratchCardPrize | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [message, setMessage] = useState('Gosok satu kartu pilihanmu, lalu lihat hadiahnya.');
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const moveCountRef = useRef(0);
  const lockingRef = useRef(false);
  const soundTimeRef = useRef(Number.NEGATIVE_INFINITY);
  const audioRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const paintFoil = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvas;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#166534');
    background.addColorStop(0.5, '#15803d');
    background.addColorStop(1, '#14532d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 5;
    for (let x = -height; x < width + height; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - height, height);
      ctx.stroke();
    }
    const cx = width / 2;
    const cy = height / 2;
    const leafGradient = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
    leafGradient.addColorStop(0, '#a3e635');
    leafGradient.addColorStop(1, '#4ade80');
    ctx.fillStyle = leafGradient;
    for (const [dx, dy] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 15);
    ctx.quadraticCurveTo(cx + 4, cy + 34, cx + 13, cy + 42);
    ctx.stroke();
    ctx.fillStyle = '#052e16';
    ctx.font = '900 31px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', cx, cy + 1);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      for (let index = 0; index < gridCount; index += 1) paintFoil(canvasRefs.current[index]);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      void audioRef.current?.close();
    };
  }, [gridCount, paintFoil]);

  const playScratchSound = () => {
    if (!audioRef.current) {
      try { audioRef.current = new AudioContext(); } catch { return; }
    }
    const now = audioRef.current.currentTime * 1000;
    if (now - soundTimeRef.current < 65) return;
    soundTimeRef.current = now;
    try {
      const context = audioRef.current;
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(850, context.currentTime);
      gain.gain.setValueAtTime(0.025, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.025);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.025);
    } catch {
      // Efek audio opsional; gosokan tetap berfungsi jika browser membatasi suara.
    }
  };

  const eraseAt = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 34;
    ctx.beginPath();
    if (lastPointRef.current) {
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(x, y);
    } else {
      ctx.arc(x, y, 17, 0, Math.PI * 2);
    }
    ctx.stroke();
    lastPointRef.current = { x, y };
    playScratchSound();
  };

  const scratchRatio = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    let samples = 0;
    for (let i = 3; i < pixels.length; i += 64) {
      samples += 1;
      if (pixels[i] === 0) transparent += 1;
    }
    return samples ? transparent / samples : 0;
  };

  const revealBoard = (cardIndex: number, won: ScratchCardPrize) => {
    setPrize(won);
    setPhase('revealed');
    drawingRef.current = false;
    lastPointRef.current = null;
    setMessage(won.reward_type === 'zonk' ? 'Kartu pilihanmu belum membawa hadiah.' : 'Hadiah resmi dari kartu pilihanmu sudah terbuka.');
    const chosenCanvas = canvasRefs.current[cardIndex];
    const chosenCtx = chosenCanvas?.getContext('2d');
    if (chosenCtx && chosenCanvas) chosenCtx.clearRect(0, 0, chosenCanvas.width, chosenCanvas.height);
    // Sisa kartu hanya ditandai sebagai tidak dipilih; tidak menampilkan hadiah simulasi.
    for (let count = 1; count <= gridCount; count += 1) {
      timersRef.current.push(window.setTimeout(() => setRevealedCount(count), count * 90));
    }
  };

  const beginRound = async (index: number): Promise<ScratchCardPrize | null> => {
    if (lockingRef.current || phase !== 'idle') return null;
    if (userCoins < playCost) {
      setMessage(`Koin belum cukup. Dibutuhkan ${playCost} koin.`);
      return null;
    }
    lockingRef.current = true;
    setSelected(index);
    setPhase('loading');
    setMessage('Memproses kartu pilihanmu…');
    try {
      // Server memotong koin dan menentukan hadiah yang sah.
      const outcome = await onScratch();
      setPrize(outcome.prize);
      setPhase('scratching');
      setMessage('Terus gosok kartu sampai hadiah terlihat.');
      return outcome.prize;
    } catch (error) {
      setSelected(null);
      setPhase('idle');
      setMessage(error instanceof Error ? error.message : 'Tidak dapat memulai kartu gosok.');
      lockingRef.current = false;
      return null;
    }
  };

  const handlePointerDown = async (index: number, event: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase === 'revealed' || (selected !== null && selected !== index)) return;
    let canScratch = phase === 'scratching';
    if (phase === 'idle') canScratch = Boolean(await beginRound(index));
    if (!canScratch || selected !== null && selected !== index) return;
    drawingRef.current = true;
    lastPointRef.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    eraseAt(event.currentTarget, event.clientX, event.clientY);
  };

  const handlePointerMove = (index: number, event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || phase !== 'scratching' || selected !== index) return;
    const canvas = canvasRefs.current[index];
    if (!canvas) return;
    eraseAt(canvas, event.clientX, event.clientY);
    moveCountRef.current += 1;
    if (moveCountRef.current % 5 === 0 && scratchRatio(canvas) >= 0.45 && prize) revealBoard(index, prize);
  };

  const stopDrawing = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const quickScratch = async () => {
    if (phase !== 'idle') return;
    const index = pickQuickCard(gridCount);
    const won = await beginRound(index);
    if (won) revealBoard(index, won);
  };

  const prizeRef = useRef<ScratchCardPrize | null>(null);
  useEffect(() => { prizeRef.current = prize; }, [prize]);

  const playAgain = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    canvasRefs.current.forEach((canvas) => paintFoil(canvas));
    lockingRef.current = false;
    moveCountRef.current = 0;
    setSelected(null);
    setPrize(null);
    setRevealedCount(0);
    setPhase('idle');
    setMessage('Gosok satu kartu pilihanmu, lalu lihat hadiahnya.');
  };

  const topPrize = prizes.reduce<ScratchCardPrize | null>((best, item) => !best || item.reward_value > best.reward_value ? item : best, null);
  const cardCount = Math.max(1, Math.min(16, gridCount));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
      <section className="relative max-h-[96vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-lime-400/35 bg-[#062c16] text-white shadow-[0_25px_60px_rgba(0,0,0,.85)]">
        <header className="flex items-center justify-between bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 px-5 py-3.5">
          <div><h2 className="text-lg font-extrabold tracking-wide sm:text-xl">SCRATCH &amp; WIN</h2><p className="text-xs text-purple-100">Biaya {playCost} koin per permainan</p></div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/35 px-3 py-1 text-sm font-bold text-amber-300"><CoinIcon className="h-5 w-5" />{userCoins}</span>
            <button type="button" onClick={onClose} disabled={phase === 'loading' || phase === 'scratching'} aria-label="Tutup" className="rounded-full bg-white/15 p-2 transition hover:bg-white/25 disabled:opacity-40"><X className="h-4 w-4" /></button>
          </div>
        </header>

        <div className="bg-[radial-gradient(circle_at_50%_25%,#15803d_0%,#064e3b_55%,#022c22_100%)] px-3 pb-5 pt-4 sm:px-5">
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-lime-300/30 bg-black/25 px-3.5 py-2">
            <div><span className="inline-block rounded bg-lime-400 px-2 py-0.5 text-[10px] font-black tracking-wider text-emerald-950">PILIH 1 KARTU</span><p className="mt-1 text-xs font-semibold text-emerald-100">{phase === 'revealed' ? 'Kartu pilihan dan papan sudah terbuka.' : selected !== null ? 'Terus gosok kartu pilihanmu.' : 'Gosok kartu pilihanmu di bawah.'}</p></div>
            <div className="flex flex-col items-center rounded-full border-2 border-amber-300 bg-gradient-to-b from-lime-500 to-emerald-700 px-3 py-1.5 text-center shadow-lg"><span className="text-[9px] font-black tracking-wider text-amber-200">HADIAH GAME</span><span className="text-xs font-black text-white">{topPrize?.name || 'Kejutan'}</span></div>
          </div>

          <div className={`grid w-full grid-cols-4 gap-2 rounded-2xl border-2 border-lime-400/40 bg-emerald-950/60 p-2 shadow-inner sm:gap-2.5 sm:p-2.5`}>
            {Array.from({ length: cardCount }, (_, index) => {
              const isSelected = selected === index;
              const otherRevealed = phase === 'revealed' && !isSelected && index < revealedCount;
              const locked = selected !== null && !isSelected;
              return (
                <div key={index} className={`relative aspect-square overflow-hidden rounded-xl border-2 transition-all duration-300 ${isSelected ? 'z-10 scale-[1.03] border-amber-300 shadow-lg ring-2 ring-amber-300/70' : locked ? 'border-emerald-700/50' : 'border-lime-300/50 shadow'}`}>
                  <div className={`flex h-full w-full flex-col items-center justify-center p-1 text-center ${isSelected ? prize?.reward_type === 'zonk' ? 'bg-slate-800 text-slate-200' : 'bg-gradient-to-b from-amber-200 via-yellow-100 to-amber-300 text-amber-950' : 'bg-emerald-900 text-emerald-100'}`}>
                    {isSelected && prize ? <><span className="text-2xl sm:text-3xl">{rewardIcon(prize.reward_type)}</span><span className="mt-1 max-w-full text-[9px] font-black leading-tight sm:text-xs">{prize.name}</span><span className="text-[8px] sm:text-[10px]">Pilihanmu</span></> : otherRevealed ? <><span className="text-xl text-emerald-300">✓</span><span className="text-[8px] font-bold leading-tight text-emerald-200 sm:text-[10px]">TIDAK DIPILIH</span></> : <><span className="text-2xl text-emerald-300/80 sm:text-3xl">?</span><span className="text-[8px] font-bold text-emerald-200/80">KARTU #{index + 1}</span></>}
                  </div>
                  <canvas ref={(element) => { canvasRefs.current[index] = element; }} width={140} height={140} onPointerDown={(event) => void handlePointerDown(index, event)} onPointerMove={(event) => handlePointerMove(index, event)} onPointerUp={stopDrawing} onPointerCancel={stopDrawing} className={`absolute inset-0 h-full w-full touch-none transition-opacity duration-500 ${phase === 'revealed' ? 'pointer-events-none opacity-0' : locked || phase === 'loading' ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'}`} />
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex min-h-12 items-center justify-center rounded-xl border border-lime-300/20 bg-black/20 px-3 py-2 text-center text-xs font-semibold text-emerald-100" aria-live="polite">
            {phase === 'revealed' && prize ? <span>{prize.reward_type === 'zonk' ? '💨 ZONK — belum beruntung kali ini.' : `🎉 ${prize.name}${prize.description ? ` — ${prize.description}` : ''}`}</span> : message}
          </div>
          <div className="mt-3 flex gap-2.5">
            {phase === 'revealed' ? <button type="button" onClick={playAgain} disabled={userCoins < playCost} className="flex-1 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 py-2.5 text-sm font-black tracking-wide text-amber-950 shadow-[0_4px_0_#92400e] disabled:cursor-not-allowed disabled:opacity-50">MAIN LAGI ({playCost} KOIN)</button> : <button type="button" onClick={() => void quickScratch()} disabled={phase !== 'idle'} className="flex-1 rounded-full bg-gradient-to-b from-lime-300 via-lime-400 to-green-500 py-2.5 text-sm font-black tracking-wide text-emerald-950 shadow-[0_4px_0_#14532d] disabled:opacity-50">⚡ GOSOK CEPAT</button>}
            <button type="button" onClick={onClose} disabled={phase === 'loading' || phase === 'scratching'} className="w-1/3 rounded-full border border-white/15 bg-black/40 py-2.5 text-sm font-bold text-emerald-100 disabled:opacity-40">{phase === 'revealed' ? 'SELESAI' : 'TUTUP'}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
