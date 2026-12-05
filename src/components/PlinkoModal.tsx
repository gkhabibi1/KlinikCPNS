'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CoinIcon from '@/components/CoinIcon';
import { X } from 'lucide-react';

export interface PlinkoPrize {
  id: string;
  name: string;
  description?: string;
  reward_type: string;
  reward_value: number;
}

interface PlinkoModalProps {
  userCoins: number;
  playCost: number;
  prizes: PlinkoPrize[];
  onDrop: () => Promise<{ coin_balance: number; prize: PlinkoPrize }>;
  onClose: () => void;
}

type Point = { x: number; y: number; pegKey?: string; wall?: boolean; start?: boolean; landing?: boolean };

const WIDTH = 420;
const HEIGHT = 560;
const CENTER_X = WIDTH / 2;
const PEG_TOP = 102;
const PEG_BOTTOM = 430;
const BIN_TOP = 476;
const BIN_HEIGHT = 68;
const ROWS = 9;
const PEG_GAP = 20;

function labelFor(prize: PlinkoPrize) {
  if (prize.reward_type === 'coins') return `${prize.reward_value} KOIN`;
  if (prize.reward_type === 'subscription_days') return `${prize.reward_value} HARI`;
  if (prize.reward_type === 'subscription_months') return `${prize.reward_value} BLN`;
  if (prize.reward_type === 'tryout_lifetime') return `${prize.reward_value} TO`;
  if (prize.reward_type === 'zonk') return 'ZONK';
  return prize.name;
}

function colorFor(prize: PlinkoPrize) {
  if (prize.reward_type === 'zonk') return ['#475569', '#1e293b'];
  if (prize.reward_type === 'subscription_days' || prize.reward_type === 'subscription_months' || prize.reward_type === 'tryout_lifetime') return ['#ef4444', '#b91c1c'];
  if (prize.reward_value >= 50) return ['#f59e0b', '#b45309'];
  return ['#10b981', '#047857'];
}

function shuffle<T>(items: T[]) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

export default function PlinkoModal({ userCoins, playCost, prizes, onDrop, onClose }: PlinkoModalProps) {
  const [isDropping, setIsDropping] = useState(false);
  const [winner, setWinner] = useState<PlinkoPrize | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const binsRef = useRef(prizes);
  const pegHitsRef = useRef(new Map<string, number>());
  const ballRef = useRef<Point>({ x: CENTER_X, y: PEG_TOP - 28 });
  const trailRef = useRef<Point[]>([]);
  const winningBinRef = useRef<number | null>(null);

  useEffect(() => {
    binsRef.current = prizes;
  }, [prizes]);

  const playSound = (kind: 'peg' | 'win' | 'zonk', step = 0) => {
    try {
      if (!audioRef.current) audioRef.current = new AudioContext();
      const context = audioRef.current;
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = kind === 'zonk' ? 'sawtooth' : kind === 'peg' ? 'sine' : 'triangle';
      const frequency = kind === 'peg' ? 520 + step * 30 : kind === 'zonk' ? 210 : 620;
      oscillator.frequency.setValueAtTime(frequency, now);
      if (kind === 'peg') oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.25, now + 0.05);
      else if (kind === 'zonk') oscillator.frequency.linearRampToValueAtTime(125, now + 0.25);
      gain.gain.setValueAtTime(kind === 'peg' ? 0.09 : 0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'peg' ? 0.055 : 0.28));
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + (kind === 'peg' ? 0.055 : 0.28));
      if (kind === 'win') {
        [784, 988, 1175].forEach((freq, index) => {
          const note = context.createOscillator();
          const noteGain = context.createGain();
          const start = now + index * 0.08;
          note.type = 'triangle';
          note.frequency.setValueAtTime(freq, start);
          noteGain.gain.setValueAtTime(0.1, start);
          noteGain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
          note.connect(noteGain);
          noteGain.connect(context.destination);
          note.start(start);
          note.stop(start + 0.24);
        });
      }
    } catch {
      // Suara opsional; animasi tetap berjalan jika browser membatasi audio.
    }
  };

  const drawBoard = useCallback((now = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== WIDTH * dpr || canvas.height !== HEIGHT * dpr) {
      canvas.width = WIDTH * dpr;
      canvas.height = HEIGHT * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    // Kabinet merah, papan gading, dan jalur pemandu merah.
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.roundRect(0, 0, WIDTH, HEIGHT, 20);
    ctx.fill();
    const panel = ctx.createLinearGradient(0, 16, 0, HEIGHT - 16);
    panel.addColorStop(0, '#fffbeb');
    panel.addColorStop(0.78, '#fef3c7');
    panel.addColorStop(1, '#fde68a');
    ctx.fillStyle = panel;
    ctx.beginPath();
    ctx.roundRect(15, 15, WIDTH - 30, HEIGHT - 30, 12);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 23px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P L I N K O', CENTER_X, 42);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.2;
    [145, 108, 72].forEach((span, index) => {
      ctx.beginPath();
      ctx.moveTo(CENTER_X - span, 52 + index * 7);
      ctx.lineTo(CENTER_X, 71 + index * 7);
      ctx.lineTo(CENTER_X + span, 52 + index * 7);
      ctx.stroke();
    });

    // Zig-zag guard rails alongside the peg field.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let row = 0; row < ROWS; row += 1) {
        const y = PEG_TOP + row * ((PEG_BOTTOM - PEG_TOP) / (ROWS - 1));
        const extent = row * PEG_GAP + 28;
        const x = CENTER_X + side * Math.min(extent, 184);
        if (row === 0) ctx.moveTo(x, y - 18);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Pegs light up briefly when the animated ball reaches them.
    for (let row = 0; row < ROWS; row += 1) {
      const y = PEG_TOP + row * ((PEG_BOTTOM - PEG_TOP) / (ROWS - 1));
      for (let index = 0; index <= row; index += 1) {
        const x = CENTER_X + (2 * index - row) * PEG_GAP;
        const hitAt = pegHitsRef.current.get(`${row}-${index}`);
        const elapsed = hitAt === undefined ? 10000 : now - hitAt;
        if (elapsed < 360) {
          ctx.beginPath();
          ctx.arc(x, y, 7 + elapsed / 25, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245,158,11,${0.38 * (1 - elapsed / 360)})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y + 1.5, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(120,53,15,.3)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = elapsed < 300 ? '#f59e0b' : '#475569';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 1.2, y - 1.2, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
    }

    // Every visible prize slot maps directly to an admin prize ID.
    const bins = binsRef.current;
    const slotWidth = (WIDTH - 32) / Math.max(1, bins.length);
    bins.forEach((prize, index) => {
      const x = 16 + index * slotWidth;
      const colors = colorFor(prize);
      const isWinner = winningBinRef.current === index;
      const gradient = ctx.createLinearGradient(x, BIN_TOP, x, BIN_TOP + BIN_HEIGHT);
      gradient.addColorStop(0, isWinner ? '#fde047' : colors[0]);
      gradient.addColorStop(1, isWinner ? '#f59e0b' : colors[1]);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, BIN_TOP + 3, slotWidth - 3, BIN_HEIGHT - 5, 6);
      ctx.fill();
      if (isWinner) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      if (index > 0) {
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(x - 1.5, BIN_TOP - 4, 3, BIN_HEIGHT + 3);
      }
      const fontSize = slotWidth < 43 ? 7 : slotWidth < 58 ? 9 : 12;
      ctx.fillStyle = isWinner ? '#451a03' : '#fff';
      ctx.font = `900 ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = labelFor(prize);
      ctx.fillText(label.length > 12 ? `${label.slice(0, 11)}…` : label, x + slotWidth / 2, BIN_TOP + 29, slotWidth - 4);
      if (slotWidth >= 52) {
        ctx.fillStyle = isWinner ? '#78350f' : 'rgba(255,255,255,.86)';
        ctx.font = '700 7px sans-serif';
        ctx.fillText(prize.name.length > 14 ? `${prize.name.slice(0, 13)}…` : prize.name, x + slotWidth / 2, BIN_TOP + 49, slotWidth - 4);
      }
    });

    trailRef.current.forEach((point, index) => {
      const amount = (index + 1) / Math.max(1, trailRef.current.length);
      ctx.beginPath();
      ctx.arc(point.x, point.y, 7 * amount, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(245,158,11,${amount * 0.25})`;
      ctx.fill();
    });
    const ball = ballRef.current;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y + 3, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.fill();
    const ballGradient = ctx.createRadialGradient(ball.x - 3, ball.y - 3, 2, ball.x, ball.y, 12);
    ballGradient.addColorStop(0, '#fef08a');
    ballGradient.addColorStop(0.55, '#f59e0b');
    ballGradient.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = ballGradient;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, []);

  useEffect(() => {
    drawBoard();
    return () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      void audioRef.current?.close();
    };
  }, [drawBoard]);

  const makePath = (targetBin: number, binCount: number): Point[] => {
    const steps = ROWS - 1;
    const targetPeg = binCount <= 1 ? Math.floor(steps / 2) : Math.round((targetBin / (binCount - 1)) * steps);
    const directions = shuffle([...Array(targetPeg).fill(1), ...Array(steps - targetPeg).fill(0)]);
    const points: Point[] = [
      { x: CENTER_X, y: PEG_TOP - 28, start: true },
      { x: CENTER_X, y: PEG_TOP, pegKey: '0-0' },
    ];
    let pegIndex = 0;
    for (let step = 0; step < steps; step += 1) {
      const row = step + 1;
      pegIndex += directions[step];
      const y = PEG_TOP + row * ((PEG_BOTTOM - PEG_TOP) / (ROWS - 1));
      const x = CENTER_X + (2 * pegIndex - row) * PEG_GAP;
      points.push({ x, y: y - 1, pegKey: `${row}-${pegIndex}` });
    }
    const slotWidth = (WIDTH - 32) / binCount;
    points.push({ x: 16 + targetBin * slotWidth + slotWidth / 2, y: BIN_TOP + BIN_HEIGHT * 0.5, landing: true });
    return points;
  };

  const dropBall = async () => {
    if (isDropping) return;
    if (prizes.length === 0) {
      setError('Hadiah Plinko belum tersedia.');
      return;
    }
    if (userCoins < playCost) {
      setError(`Koin belum cukup. Dibutuhkan ${playCost} koin untuk bermain.`);
      return;
    }
    setError('');
    setWinner(null);
    setIsDropping(true);
    winningBinRef.current = null;
    ballRef.current = { x: CENTER_X, y: PEG_TOP - 28 };
    trailRef.current = [];
    pegHitsRef.current.clear();
    drawBoard();
    try {
      const outcome = await onDrop();
      let bins = binsRef.current;
      let targetBin = bins.findIndex((prize) => prize.id === outcome.prize.id);
      if (targetBin < 0) {
        bins = [...bins, outcome.prize];
        binsRef.current = bins;
        targetBin = bins.length - 1;
      }
      const path = makePath(targetBin, bins.length);
      let segmentIndex = 0;
      let segmentStart = performance.now();
      const animate = (now: number) => {
        if (segmentIndex >= path.length - 1) {
          winningBinRef.current = targetBin;
          ballRef.current = path[path.length - 1];
          setWinner(outcome.prize);
          setIsDropping(false);
          drawBoard(now);
          playSound(outcome.prize.reward_type === 'zonk' ? 'zonk' : 'win');
          return;
        }
        const from = path[segmentIndex];
        const to = path[segmentIndex + 1];
        const duration = to.landing ? 240 : from.start ? 240 : 185;
        const progress = Math.min(1, (now - segmentStart) / duration);
        const eased = progress * (2 - progress);
        const arc = from.start ? 0 : Math.sin(progress * Math.PI) * 10;
        ballRef.current = {
          x: from.x + (to.x - from.x) * eased,
          y: from.y + (to.y - from.y) * progress * progress - arc,
        };
        trailRef.current.push(ballRef.current);
        if (trailRef.current.length > 9) trailRef.current.shift();
        drawBoard(now);
        if (progress >= 1) {
          if (to.pegKey) {
            pegHitsRef.current.set(to.pegKey, now);
            playSound('peg', segmentIndex);
          } else if (to.wall) playSound('peg', segmentIndex);
          segmentIndex += 1;
          segmentStart = now;
        }
        frameRef.current = window.requestAnimationFrame(animate);
      };
      frameRef.current = window.requestAnimationFrame(animate);
    } catch (cause) {
      setIsDropping(false);
      setError(cause instanceof Error ? cause.message : 'Tidak dapat menjatuhkan bola.');
      drawBoard();
    }
  };

  const playAgain = () => {
    winningBinRef.current = null;
    ballRef.current = { x: CENTER_X, y: PEG_TOP - 28 };
    trailRef.current = [];
    pegHitsRef.current.clear();
    setWinner(null);
    setError('');
    drawBoard();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
      <section className="relative max-h-[96vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-amber-400/30 bg-slate-900 text-white shadow-2xl">
        <header className="flex items-center justify-between bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 px-5 py-3.5">
          <div><h2 className="text-lg font-extrabold tracking-wide sm:text-xl">PLINKO</h2><p className="text-xs text-purple-100">Biaya {playCost} koin per permainan</p></div>
          <div className="flex items-center gap-2.5"><span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/35 px-3 py-1 text-sm font-bold text-amber-300"><CoinIcon className="h-5 w-5" />{userCoins}</span><button type="button" onClick={onClose} disabled={isDropping} aria-label="Tutup" className="rounded-full bg-white/15 p-2 transition hover:bg-white/25 disabled:opacity-40"><X className="h-4 w-4" /></button></div>
        </header>
        <div className="flex flex-col items-center bg-[radial-gradient(circle_at_top,#1e1b4b_0%,#0f172a_100%)] px-3 pb-5 pt-4 sm:px-4">
          <button type="button" onClick={() => void dropBall()} disabled={isDropping || prizes.length === 0} className="w-full max-w-[420px] overflow-hidden rounded-2xl shadow-[0_14px_35px_rgba(0,0,0,.65)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-default">
            <canvas ref={canvasRef} aria-label="Papan Plinko dengan hadiah di bagian bawah" className="block h-auto w-full" />
          </button>
          <div className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl text-center text-xs font-semibold sm:text-sm" aria-live="polite">
            {error ? <p className="w-full rounded-xl border border-red-400/50 bg-red-500/20 px-3 py-2 text-red-200">{error}</p> : isDropping ? <p className="animate-pulse font-bold text-amber-300">Bola sedang memantul menuju kotak hadiahnya…</p> : winner ? <p className={`w-full rounded-xl border px-4 py-2 ${winner.reward_type === 'zonk' ? 'border-slate-500/50 bg-slate-800 text-slate-200' : 'border-amber-300 bg-amber-400/15 text-amber-100'}`}>{winner.reward_type === 'zonk' ? '💨 ZONK — belum beruntung kali ini.' : `🎉 Kamu mendapatkan ${winner.name}`}</p> : <p className="text-slate-300">Tekan papan untuk menjatuhkan bola.</p>}
          </div>
          {winner && <div className="mt-2 flex w-full gap-2.5"><button type="button" onClick={playAgain} disabled={userCoins < playCost} className="flex-1 rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 py-2.5 text-sm font-black text-amber-950 shadow-[0_4px_0_#92400e] disabled:opacity-50">MAIN LAGI ({playCost} KOIN)</button><button type="button" onClick={onClose} className="rounded-xl border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-bold text-amber-100">SELESAI</button></div>}
        </div>
      </section>
    </div>
  );
}
