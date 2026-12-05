'use client';

import { useEffect, useRef, useState } from 'react';
import CoinIcon from '@/components/CoinIcon';
import { X } from 'lucide-react';

export interface WheelPrize {
  id: string;
  name: string;
  description?: string;
  reward_type: string;
  reward_value: number;
  probability?: number;
}

interface SpinWheelModalProps {
  userCoins: number;
  spinCost: number;
  prizes: WheelPrize[];
  onSpin: () => Promise<{ coin_balance: number; prize: WheelPrize }>;
  onClose: () => void;
}

const COLORS = [
  ['#ef4444', '#991b1b'], ['#8b5cf6', '#5b21b6'], ['#f59e0b', '#92400e'],
  ['#10b981', '#065f46'], ['#ec4899', '#9d174d'], ['#0ea5e9', '#075985'],
  ['#f97316', '#9a3412'], ['#6366f1', '#3730a3'], ['#14b8a6', '#115e59'],
  ['#a855f7', '#6b21a8']
];

function slicePath(index: number, count: number, radius: number) {
  const angle = 360 / count;
  const start = (index * angle - 90) * Math.PI / 180;
  const end = ((index + 1) * angle - 90) * Math.PI / 180;
  const x1 = radius * Math.cos(start);
  const y1 = radius * Math.sin(start);
  const x2 = radius * Math.cos(end);
  const y2 = radius * Math.sin(end);
  return `M 0 0 L ${x1} ${y1} A ${radius} ${radius} 0 ${angle > 180 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

export default function SpinWheelModal({ userCoins, spinCost, prizes, onSpin, onClose }: SpinWheelModalProps) {
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelPrize | null>(null);
  const [message, setMessage] = useState('Tekan SPIN untuk memutar roda');
  const [pointerBounce, setPointerBounce] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const winnerRef = useRef<WheelPrize | null>(null);
  const sliceAngle = prizes.length ? 360 / prizes.length : 360;

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    void audioRef.current?.close();
  }, []);

  const tick = () => {
    try {
      const AudioContextCtor = window.AudioContext;
      if (!audioRef.current) audioRef.current = new AudioContextCtor();
      const context = audioRef.current;
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(620, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(180, context.currentTime + 0.045);
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.045);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.045);
    } catch {
      // Suara opsional; permainan tetap berjalan jika browser membatasinya.
    }
  };

  const spin = async () => {
    if (isSpinning || prizes.length === 0) return;
    if (userCoins < spinCost) {
      setMessage(`Koin belum cukup. Dibutuhkan ${spinCost} koin.`);
      return;
    }
    setMessage('');
    setWinner(null);
    setIsSpinning(true);
    try {
      const outcome = await onSpin();
      const winnerIndex = prizes.findIndex((prize) => prize.id === outcome.prize.id);
      if (winnerIndex < 0) throw new Error('Hadiah roda belum tersinkron. Coba refresh halaman.');
      winnerRef.current = outcome.prize;
      const center = winnerIndex * sliceAngle + sliceAngle / 2;
      const currentMod = ((rotation % 360) + 360) % 360;
      const targetMod = (360 - center + 360) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const jitter = (Math.random() - 0.5) * sliceAngle * 0.35;
      setRotation(rotation + 6 * 360 + delta + jitter);
      let elapsed = 0;
      const duration = 4800;
      const playTick = () => {
        if (elapsed >= duration - 200) return;
        tick();
        setPointerBounce(true);
        window.setTimeout(() => setPointerBounce(false), 80);
        const progress = elapsed / duration;
        const delay = 65 + Math.pow(progress, 2.4) * 420;
        elapsed += delay;
        timerRef.current = window.setTimeout(playTick, delay);
      };
      playTick();
    } catch (error) {
      setIsSpinning(false);
      setMessage(error instanceof Error ? error.message : 'Gagal memulai spin.');
    }
  };

  const finishSpin = () => {
    if (!isSpinning || !winnerRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsSpinning(false);
    setPointerBounce(false);
    setWinner(winnerRef.current);
    winnerRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <section className="relative max-h-[96vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-amber-300/50 bg-slate-950 text-white shadow-2xl">
        <header className="flex items-center justify-between bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 px-5 py-4">
          <div><h2 className="text-xl font-black tracking-wider">LUCKY SPIN</h2><p className="text-xs text-violet-100">Biaya {spinCost} koin per putaran</p></div>
          <div className="flex items-center gap-3"><span className="flex items-center gap-1 rounded-full border border-amber-300/50 bg-black/25 px-3 py-1 text-sm font-bold text-amber-200"><CoinIcon className="h-5 w-5" />{userCoins}</span><button type="button" disabled={isSpinning} onClick={onClose} aria-label="Tutup" className="rounded-full bg-white/15 p-2 disabled:opacity-40"><X className="h-4 w-4" /></button></div>
        </header>
        <div className="flex flex-col items-center bg-[radial-gradient(circle_at_center,#2e1065_0%,#0f172a_75%)] px-4 pb-5 pt-5 sm:px-6">
          <div className="z-10 -mb-2 rounded-full border-2 border-amber-100 bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-600 px-5 py-1 text-xs font-black tracking-wider text-amber-950 shadow-lg">PUTAR &amp; MENANGKAN HADIAH</div>
          <div className="relative flex items-center justify-center py-2">
            <div className={`absolute -top-1 z-30 origin-top transition-transform duration-75 ${pointerBounce ? '-rotate-6' : 'rotate-0'}`}>
              <svg width="42" height="52" viewBox="0 0 42 52" aria-hidden="true"><defs><linearGradient id="spin-pointer-gold" x2="0" y2="1"><stop stopColor="#fde047"/><stop offset=".55" stopColor="#f59e0b"/><stop offset="1" stopColor="#b45309"/></linearGradient></defs><path d="M21 50S4 27 4 17a17 17 0 1 1 34 0c0 10-17 33-17 33Z" fill="url(#spin-pointer-gold)" stroke="white" strokeWidth="2.5"/><circle cx="21" cy="17" r="6" fill="#ec4899" stroke="white" strokeWidth="1.5"/></svg>
            </div>
            <svg viewBox="-175 -175 350 350" className="h-[min(78vw,350px)] w-[min(78vw,350px)] drop-shadow-2xl" role="img" aria-label="Roda Spinwheels">
              <defs><linearGradient id="spin-rim-gold" x2="1" y2="1"><stop stopColor="#fde047"/><stop offset=".45" stopColor="#d97706"/><stop offset=".72" stopColor="#fbbf24"/><stop offset="1" stopColor="#92400e"/></linearGradient><radialGradient id="spin-hub"><stop stopColor="#fef08a"/><stop offset=".6" stopColor="#f59e0b"/><stop offset="1" stopColor="#b45309"/></radialGradient>{prizes.map((prize,index)=><radialGradient key={prize.id} id={`spin-slice-${index}`}><stop offset=".2" stopColor={COLORS[index%COLORS.length][0]}/><stop offset="1" stopColor={COLORS[index%COLORS.length][1]}/></radialGradient>)}</defs>
              <circle r="170" fill="url(#spin-rim-gold)" stroke="#78350f" strokeWidth="3"/><circle r="151" fill="#451a03"/>
              {Array.from({length:16},(_,i)=>{const a=i*Math.PI/8;return <circle key={i} cx={160*Math.cos(a)} cy={160*Math.sin(a)} r="4.2" fill={i%2?'#fde047':'#fef9c3'} className={i%2?'animate-ping':'animate-pulse'} style={{animationDuration:isSpinning?'.35s':'1.4s'}}/>})}
              <g onTransitionEnd={finishSpin} style={{transform:`rotate(${rotation}deg)`,transformOrigin:'0 0',transition:isSpinning?'transform 4.8s cubic-bezier(0.14,0.88,0.22,1)':'none'}}>
                {prizes.map((prize,index)=>{const mid=index*sliceAngle+sliceAngle/2;return <g key={prize.id}><path d={slicePath(index,prizes.length,148)} fill={`url(#spin-slice-${index})`} stroke="white" strokeWidth="2.5"/><g transform={`rotate(${mid})`}><text x="0" y="-112" textAnchor="middle" fill="white" stroke="#1e1b4b" strokeWidth="3" paintOrder="stroke" fontSize="14" fontWeight="900">{prize.name.length>13?`${prize.name.slice(0,12)}…`:prize.name}</text><text x="0" y="-93" textAnchor="middle" fill="#fef08a" stroke="#1e1b4b" strokeWidth="2" paintOrder="stroke" fontSize="10" fontWeight="800">{prize.reward_type==='coins'?`${prize.reward_value} KOIN`:prize.reward_type==='zonk'?'ZONK':prize.reward_type==='tryout_lifetime'?'TRY OUT':prize.reward_type==='subscription_days'?'SUBSCRIBE':prize.reward_type==='subscription_months'?'SUBSCRIBE':''}</text><g transform="translate(-10,-76)"><circle cx="10" cy="10" r="9" fill="#facc15" stroke="white" strokeWidth="1.5"/><text x="10" y="14" textAnchor="middle" fill="#854d0e" fontSize="11" fontWeight="900">K</text></g></g></g>})}
                {prizes.map((_,index)=>{const a=(index*sliceAngle-90)*Math.PI/180;return <circle key={`pin-${index}`} cx={143*Math.cos(a)} cy={143*Math.sin(a)} r="3" fill="white" stroke="#78350f" strokeWidth="1"/>})}
              </g>
              <circle r="26" fill="url(#spin-hub)" stroke="white" strokeWidth="3"/><circle r="16" fill="#fef08a" opacity=".55"/>
            </svg>
          </div>
          <div className="my-2 flex min-h-14 w-full items-center justify-center text-center">
            {message?<p className="text-sm font-semibold text-amber-100">{message}</p>:isSpinning?<p className="animate-pulse font-bold text-amber-300">Sedang mengundi keberuntunganmu…</p>:winner?<div className="w-full rounded-2xl border border-amber-300/60 bg-amber-400/15 px-4 py-2"><p className="text-xs uppercase text-amber-200">Selamat! Kamu mendapatkan</p><p className="font-black">🎉 {winner.name}</p><p className="text-xs text-slate-200">{winner.description}</p></div>:<p className="text-xs text-slate-300">Tekan <strong className="text-amber-300">SPIN</strong> untuk memutar roda</p>}
          </div>
          <button type="button" onClick={() => void spin()} disabled={isSpinning || prizes.length===0} className="w-full rounded-2xl bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 py-3.5 text-xl font-black tracking-widest text-amber-950 shadow-[0_6px_0_#92400e,0_10px_20px_rgba(0,0,0,0.45)] transition active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-60">{isSpinning?'BERPUTAR…':winner?'SPIN LAGI':'SPIN'}</button>
          <button type="button" onClick={onClose} disabled={isSpinning} className="mt-3 w-full rounded-xl bg-slate-700/80 py-2.5 text-sm font-semibold text-slate-200 disabled:opacity-40">Tutup</button>
        </div>
      </section>
    </div>
  );
}
