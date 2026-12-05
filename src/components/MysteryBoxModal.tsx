'use client';

import { useEffect, useRef, useState } from 'react';
import CoinIcon from '@/components/CoinIcon';
import { X } from 'lucide-react';

export interface MysteryBoxPrize {
  id: string;
  name: string;
  description?: string;
  reward_type: string;
  reward_value: number;
}

interface MysteryBoxModalProps {
  userCoins: number;
  playCost: number;
  onOpenBox: () => Promise<{ coin_balance: number; prize: MysteryBoxPrize }>;
  onClose: () => void;
}

type BoxPhase = 'idle' | 'shaking' | 'opening' | 'revealed';

function prizeIcon(type: string) {
  if (type === 'coins') return '🪙';
  if (type === 'subscription_days' || type === 'subscription_months') return '👑';
  if (type === 'tryout_lifetime') return '🎟️';
  if (type === 'zonk') return '💨';
  return '🎁';
}

export default function MysteryBoxModal({ userCoins, playCost, onOpenBox, onClose }: MysteryBoxModalProps) {
  const [phase, setPhase] = useState<BoxPhase>('idle');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [winner, setWinner] = useState<MysteryBoxPrize | null>(null);
  const [message, setMessage] = useState('Pilih satu peti untuk melihat hadiahmu');
  const [busy, setBusy] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => () => {
    timersRef.current.forEach(window.clearTimeout);
    void audioRef.current?.close();
  }, []);

  const playSound = (kind: 'shake' | 'open' | 'win' | 'zonk') => {
    try {
      if (!audioRef.current) audioRef.current = new AudioContext();
      const context = audioRef.current;
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      const frequencies = kind === 'win' ? [523, 659, 784] : [kind === 'open' ? 420 : kind === 'zonk' ? 220 : 190];
      frequencies.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + index * 0.09;
        oscillator.type = kind === 'shake' ? 'triangle' : 'sine';
        oscillator.frequency.setValueAtTime(frequency, start);
        if (kind === 'shake' || kind === 'zonk') oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.65, start + 0.18);
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + (kind === 'win' ? 0.28 : 0.18));
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + (kind === 'win' ? 0.28 : 0.18));
      });
    } catch {
      // Efek suara opsional; permainan tetap berjalan jika audio diblokir.
    }
  };

  const chooseBox = async (index: number) => {
    if (phase !== 'idle' || busy) return;
    if (userCoins < playCost) {
      setMessage(`Koin belum cukup. Dibutuhkan ${playCost} koin.`);
      return;
    }
    setBusy(true);
    setMessage('');
    setSelectedIndex(index);
    setPhase('shaking');
    playSound('shake');
    try {
      // Hasil dan pemotongan koin berasal dari server, bukan undian di browser.
      const outcome = await onOpenBox();
      setWinner(outcome.prize);
      timersRef.current.push(window.setTimeout(() => {
        setPhase('opening');
        playSound('open');
      }, 900));
      timersRef.current.push(window.setTimeout(() => {
        setPhase('revealed');
        playSound(outcome.prize.reward_type === 'zonk' ? 'zonk' : 'win');
      }, 1550));
    } catch (error) {
      setPhase('idle');
      setSelectedIndex(null);
      setMessage(error instanceof Error ? error.message : 'Tidak dapat membuka peti.');
    } finally {
      setBusy(false);
    }
  };

  const playAgain = () => {
    timersRef.current.forEach(window.clearTimeout);
    timersRef.current = [];
    setPhase('idle');
    setSelectedIndex(null);
    setWinner(null);
    setMessage('Pilih satu peti untuk melihat hadiahmu');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
      <section className="relative max-h-[96vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-amber-500/40 bg-[#160802] text-white shadow-[0_25px_60px_rgba(0,0,0,.85)]">
        <header className="flex items-center justify-between bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 px-5 py-4 sm:px-6">
          <div><h2 className="text-xl font-black tracking-wide">MYSTERY BOX</h2><p className="text-xs text-violet-100">Biaya {playCost} koin per permainan</p></div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-black/30 px-3 py-1 text-sm font-bold text-amber-200"><CoinIcon className="h-5 w-5" />{userCoins}</span>
            <button type="button" onClick={onClose} disabled={phase === 'shaking' || phase === 'opening'} aria-label="Tutup" className="rounded-full bg-white/15 p-2 transition hover:bg-white/25 disabled:opacity-40"><X className="h-4 w-4" /></button>
          </div>
        </header>

        <div className="bg-[radial-gradient(circle_at_50%_38%,#5c2008_0%,#240b02_58%,#0d0300_100%)] px-4 pb-6 pt-7 text-center sm:px-7">
          <span className="inline-block rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold tracking-[.18em] text-amber-300">✨ KEJUTAN HADIAH ✨</span>
          <h3 className="mt-2 text-2xl font-black text-amber-100 drop-shadow-[0_2px_8px_rgba(251,191,36,.35)] sm:text-3xl">
            {phase === 'idle' ? 'Pilih Satu Kotak Hadiah' : phase === 'revealed' ? (winner?.reward_type === 'zonk' ? 'Yah, Kotak Kosong!' : 'Selamat, kamu menang!') : phase === 'opening' ? 'Kejutan!' : 'Membuka Kotak...'}
          </h3>
          <p className="mt-1 min-h-5 text-xs text-amber-200/75 sm:text-sm">{phase === 'revealed' ? 'Hadiahmu muncul dari peti yang kamu pilih.' : message || 'Tunggu sebentar, peti sedang dibuka...'}</p>

          <div className="my-5 grid grid-cols-3 gap-2 sm:gap-5">
            {[0, 1, 2].map((index) => {
              const chosen = selectedIndex === index;
              const opened = chosen && (phase === 'opening' || phase === 'revealed');
              const dimmed = selectedIndex !== null && !chosen;
              return (
                <div key={index} className={`relative flex min-w-0 flex-col items-center transition-all duration-500 ${dimmed ? 'scale-90 opacity-40' : ''} ${chosen && phase === 'opening' ? 'scale-105' : ''}`}>
                  <div className={`pointer-events-none absolute top-8 h-24 w-24 rounded-full bg-amber-400/30 blur-2xl transition-all ${opened ? 'scale-150 opacity-100' : 'opacity-70'}`} />
                  {opened && <div className="pointer-events-none absolute top-8 z-20 text-amber-200 animate-ping">✦</div>}
                  {phase === 'revealed' && chosen && winner && (
                    <div className="animate-mystery-prize absolute -top-5 z-30 flex max-w-full flex-col items-center rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-400 to-orange-600 px-2 py-1.5 text-white shadow-xl ring-4 ring-amber-300/30 sm:px-3">
                      <span className="text-3xl drop-shadow">{prizeIcon(winner.reward_type)}</span>
                      <span className="max-w-full truncate text-[11px] font-black sm:text-sm">{winner.name}</span>
                      <span className="max-w-full text-[9px] font-semibold text-amber-50 sm:text-[10px]">{winner.description || 'Hadiah berhasil ditambahkan'}</span>
                    </div>
                  )}
                  <button type="button" disabled={phase !== 'idle' || busy} onClick={() => void chooseBox(index)} aria-label={`Pilih peti ${index + 1}`} className={`group relative z-10 flex w-full flex-col items-center rounded-2xl p-1 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 sm:p-2 ${phase === 'idle' ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'} ${chosen && phase === 'shaking' ? 'animate-mystery-shake' : phase === 'idle' ? 'animate-mystery-float' : ''}`}>
                    <svg viewBox="0 0 160 175" className="h-32 w-full max-w-40 overflow-visible drop-shadow-[0_14px_16px_rgba(0,0,0,.7)] sm:h-44" aria-hidden="true">
                      <defs>
                        <linearGradient id={`mystery-left-${index}`} x2="0" y2="1"><stop stopColor="#ef4444"/><stop offset="1" stopColor="#991b1b"/></linearGradient>
                        <linearGradient id={`mystery-right-${index}`} x2="0" y2="1"><stop stopColor="#dc2626"/><stop offset="1" stopColor="#7f1d1d"/></linearGradient>
                        <linearGradient id={`mystery-gold-${index}`} x2="1" y2="1"><stop stopColor="#fef9c3"/><stop offset=".5" stopColor="#fde047"/><stop offset="1" stopColor="#d97706"/></linearGradient>
                        <radialGradient id={`mystery-glow-${index}`}><stop stopColor="white"/><stop offset=".55" stopColor="#fde047"/><stop offset="1" stopColor="#ea580c"/></radialGradient>
                      </defs>
                      <polygon points="80,46 138,70 80,94 22,70" fill={opened ? `url(#mystery-glow-${index})` : '#450a0a'} />
                      <polygon points="22,70 80,94 80,158 22,134" fill={`url(#mystery-left-${index})`} stroke="#7f1d1d" strokeWidth="1.5"/>
                      <polygon points="44,79 58,85 58,149 44,143" fill={`url(#mystery-gold-${index})`}/>
                      <polygon points="80,94 138,70 138,134 80,158" fill={`url(#mystery-right-${index})`} stroke="#7f1d1d" strokeWidth="1.5"/>
                      <polygon points="102,85 116,79 116,143 102,149" fill={`url(#mystery-gold-${index})`}/>
                      <g transform="translate(80 118)"><circle cy="3" r="19" fill="#9a3412" opacity=".5"/><circle r="18" fill={`url(#mystery-gold-${index})`} stroke="white" strokeWidth="2"/><text y="8" textAnchor="middle" fill="#dc2626" fontSize="24" fontWeight="900">?</text></g>
                      <g className={opened ? 'mystery-lid-open' : ''}>
                        <polygon points="80,38 144,64 80,90 16,64" fill="#f87171" stroke="#fef08a" strokeWidth="1.5"/>
                        <polygon points="16,64 80,90 80,103 16,77" fill="#dc2626"/><polygon points="80,90 144,64 144,77 80,103" fill="#b91c1c"/>
                        <polygon points="42,53 56,48 118,74 104,80" fill={`url(#mystery-gold-${index})`}/><polygon points="104,48 118,53 56,80 42,74" fill={`url(#mystery-gold-${index})`}/>
                        <ellipse cx="66" cy="54" rx="14" ry="8" transform="rotate(-22 66 54)" fill={`url(#mystery-gold-${index})`} stroke="#b45309"/><ellipse cx="94" cy="54" rx="14" ry="8" transform="rotate(22 94 54)" fill={`url(#mystery-gold-${index})`} stroke="#b45309"/><circle cx="80" cy="57" r="7" fill="#fef08a" stroke="#b45309"/>
                      </g>
                    </svg>
                    <span className="mt-1 text-[10px] font-extrabold text-amber-100 sm:text-xs">PETI #{index + 1}</span>
                    <span className={`mt-2 w-full max-w-[125px] rounded-full py-2 text-xs font-black tracking-wider text-white shadow-[0_4px_0_#9a3412] sm:text-sm ${phase === 'idle' ? 'bg-gradient-to-b from-orange-400 via-orange-500 to-orange-600' : chosen ? 'bg-amber-400 text-amber-950' : 'bg-white/10 text-white/40 shadow-none'}`}>{phase === 'idle' ? 'PILIH' : chosen ? 'TERPILIH' : 'PETI'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {phase === 'revealed' && <div className="mt-5 flex gap-3"><button type="button" onClick={playAgain} disabled={userCoins < playCost} className="flex-1 rounded-2xl bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 py-3 text-sm font-black tracking-wide text-amber-950 shadow-[0_4px_0_#92400e] disabled:cursor-not-allowed disabled:opacity-50">MAIN LAGI ({playCost} KOIN)</button><button type="button" onClick={onClose} className="rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-bold text-amber-100">SELESAI</button></div>}
          {phase !== 'revealed' && <button type="button" onClick={onClose} disabled={phase === 'shaking' || phase === 'opening'} className="mt-3 w-full rounded-xl border border-white/15 bg-white/10 py-2.5 text-sm font-semibold text-amber-100 disabled:opacity-40">Tutup</button>}
        </div>
      </section>
      <style>{`
        @keyframes mysteryFloat { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-7px) } }
        @keyframes mysteryShake { 0%,100% { transform:rotate(0) scale(1.08) } 15% { transform:rotate(-7deg) scale(1.1) } 30% { transform:rotate(7deg) scale(1.12) } 45% { transform:rotate(-6deg) scale(1.1) } 60% { transform:rotate(6deg) scale(1.12) } 75% { transform:rotate(-4deg) scale(1.1) } 90% { transform:rotate(4deg) scale(1.09) } }
        @keyframes mysteryOpen { to { transform:translate(14px,-46px) rotate(14deg) } }
        @keyframes mysteryPrize { 0% { opacity:0; transform:translateY(28px) scale(.35) } 65% { opacity:1; transform:translateY(-10px) scale(1.08) } 100% { opacity:1; transform:translateY(0) scale(1) } }
        .animate-mystery-float { animation:mysteryFloat 2.8s ease-in-out infinite }
        .animate-mystery-shake { animation:mysteryShake .45s ease-in-out infinite }
        .animate-mystery-prize { animation:mysteryPrize .55s cubic-bezier(.34,1.56,.64,1) both }
        .mystery-lid-open { transform:translate(14px,-46px) rotate(14deg); transform-origin:138px 66px; transition:transform .6s cubic-bezier(.34,1.56,.64,1) }
        @media (prefers-reduced-motion: reduce) { .animate-mystery-float,.animate-mystery-shake,.animate-mystery-prize { animation-duration:.01ms } }
      `}</style>
    </div>
  );
}
