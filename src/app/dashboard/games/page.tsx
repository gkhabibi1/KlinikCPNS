'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import MemberLayout from '@/components/MemberLayout';
import CoinIcon from '@/components/CoinIcon';
import { ArrowDown, Box, CircleHelp, Clock3, RotateCw, Sparkles, Ticket, Trophy, Wallet, X } from 'lucide-react';

type GameType = 'spin' | 'mystery' | 'scratch' | 'plinko' | 'survival';
type GameSetting = { game_type: GameType; display_name: string; coin_cost: number; is_active: boolean };
type GamePrize = { name: string; description: string; reward_type: string; reward_value: number };
type PlayResult = { coin_balance: number; prize: GamePrize };

const games: { type: GameType; name: string; icon: typeof RotateCw; description: string; color: string }[] = [
  { type: 'spin', name: 'Spinwheels', icon: RotateCw, description: 'Putar roda keberuntungan dan lihat hadiahmu.', color: 'from-fuchsia-500 to-violet-600' },
  { type: 'mystery', name: 'Mystery Box', icon: Box, description: 'Pilih satu peti untuk membuka hadiah misterius.', color: 'from-amber-400 to-orange-600' },
  { type: 'scratch', name: 'Scratch Card', icon: Ticket, description: 'Gosok kartu digital untuk membuka hadiah.', color: 'from-cyan-500 to-blue-600' },
  { type: 'plinko', name: 'Plinko', icon: ArrowDown, description: 'Jatuhkan bola dan ikuti pantulannya.', color: 'from-emerald-400 to-teal-600' },
  { type: 'survival', name: 'Survival Quiz', icon: Clock3, description: 'Jawab soal singkat sebelum waktu habis.', color: 'from-rose-500 to-red-600' }
];

const quiz = [
  { question: 'Antonim dari kata “stagnan” adalah…', choices: ['Tetap', 'Berkembang', 'Lambat', 'Diam'], answer: 1 },
  { question: '25% dari 240 adalah…', choices: ['40', '50', '60', '80'], answer: 2 },
  { question: 'Sinonim dari kata “cermat” adalah…', choices: ['Teliti', 'Ceroboh', 'Lalai', 'Cepat'], answer: 0 },
  { question: 'Hasil dari 18 × 7 adalah…', choices: ['116', '126', '136', '146'], answer: 1 },
  { question: 'Lambang negara Indonesia adalah…', choices: ['Harimau', 'Garuda Pancasila', 'Beringin', 'Rajawali'], answer: 1 }
];

const coinPacks = [
  { coins: 10, price: 5000 }, { coins: 25, price: 10000 },
  { coins: 50, price: 15000 }, { coins: 100, price: 25000 }
];

export default function MemberGamesPage() {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [balance, setBalance] = useState(0);
  const [settings, setSettings] = useState<GameSetting[]>([]);
  const [activeGame, setActiveGame] = useState<GameType | null>(null);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuying, setIsBuying] = useState(false);
  const [error, setError] = useState('');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizTime, setQuizTime] = useState(7);
  const [quizStarted, setQuizStarted] = useState(false);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [scratched, setScratched] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const scratchCanvas = useRef<HTMLCanvasElement>(null);
  const scratchPointer = useRef(false);

  const refreshBalance = useCallback(async (id = userId) => {
    if (!id) return;
    const { data } = await supabase.from('profiles').select('coin_balance').eq('id', id).single();
    if (data) setBalance(data.coin_balance || 0);
  }, [userId]);

  useEffect(() => {
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/login'); return; }
      setUserId(user.id);
      const [{ data: profile }, { data: gameRows }] = await Promise.all([
        supabase.from('profiles').select('coin_balance').eq('id', user.id).single(),
        supabase.from('game_settings').select('*').eq('is_active', true)
      ]);
      setBalance(profile?.coin_balance || 0);
      setSettings((gameRows || []) as GameSetting[]);
    })();
  }, [router]);

  useEffect(() => {
    if (!quizStarted || activeGame !== 'survival' || result) return;
    const timer = window.setInterval(() => setQuizTime((time) => {
      if (time <= 1) {
        window.clearInterval(timer);
        setQuizStarted(false);
        setResult((current) => current);
        setIsPlaying(false);
        return 0;
      }
      return time - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [quizStarted, activeGame, result, quizIndex]);

  const getToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || '';
  };

  const play = async (type: GameType) => {
    setError('');
    const token = await getToken();
    const response = await fetch('/api/games/play', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ game_type: type })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Permainan gagal dimulai.');
    setBalance(data.coin_balance);
    return data as PlayResult;
  };

  const startGame = async (type: GameType) => {
    setActiveGame(type); setResult(null); setError(''); setScratched(false); setIsPlaying(true);
    if (type === 'mystery') { setIsPlaying(false); return; }
    if (type === 'survival') {
      try {
        const outcome = await play(type);
        setResult(outcome);
        setQuizIndex(0); setQuizTime(7); setQuizCorrect(0); setQuizStarted(true);
      } catch (e) { setIsPlaying(false); setError(e instanceof Error ? e.message : 'Tidak dapat memulai game.'); }
      return;
    }
    try {
      const outcome = await play(type);
      window.setTimeout(() => { setResult(outcome); setIsPlaying(false); }, type === 'spin' ? 2400 : type === 'plinko' ? 2000 : 900);
    } catch (e) { setIsPlaying(false); setError(e instanceof Error ? e.message : 'Tidak dapat memulai game.'); }
  };

  const answerQuiz = (choice: number) => {
    if (choice === quiz[quizIndex].answer) setQuizCorrect((score) => score + 1);
    if (quizIndex >= quiz.length - 1) { setQuizStarted(false); setIsPlaying(false); return; }
    setQuizIndex((index) => index + 1); setQuizTime(7);
  };

  const buyCoins = async (coins: number) => {
    setIsBuying(true); setError('');
    try {
      const token = await getToken();
      const response = await fetch('/api/games/coins', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ coins })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Gagal menyiapkan QRIS.');
      router.push(data.redirect_url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Gagal membuat order.'); }
    finally { setIsBuying(false); }
  };

  const activeSetting = settings.find((game) => game.game_type === activeGame);
  const beginScratch = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = scratchCanvas.current;
    if (!canvas || !result) return;
    scratchPointer.current = true;
    canvas.setPointerCapture(event.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = 36; ctx.lineCap = 'round';
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
    ctx.stroke(); ctx.beginPath(); ctx.moveTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
  };
  const scratchMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = scratchCanvas.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !scratchPointer.current) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
    ctx.stroke(); ctx.beginPath(); ctx.moveTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
  };

  useEffect(() => {
    const canvas = scratchCanvas.current;
    if (!canvas || activeGame !== 'scratch' || !result || scratched) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.globalCompositeOperation = 'source-over';
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, '#94a3b8'); gradient.addColorStop(.5, '#64748b'); gradient.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('GOSOK DI SINI', canvas.width / 2, canvas.height / 2 + 7);
  }, [activeGame, result, scratched]);

  const closeModal = () => { setActiveGame(null); setResult(null); setQuizStarted(false); setIsPlaying(false); void refreshBalance(); };
  const showResult = Boolean(result && (!quizStarted || activeGame !== 'survival'));

  return (
    <MemberLayout>
      <main className="mx-auto max-w-6xl space-y-7 p-4 md:p-7">
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-violet-900 to-fuchsia-800 p-6 text-white shadow-xl sm:p-9">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold"><Sparkles className="h-4 w-4 text-amber-300" /> Games KlinikCPNS</div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Main, kumpulkan hadiah!</h1>
              <p className="mt-2 text-sm leading-relaxed text-violet-100">Gunakan koin untuk mencoba permainan. Kamu bisa mendapat koin lagi, akses subscribe, atau kredit try out gratis.</p>
            </div>
            <div className="flex items-center gap-3 self-start rounded-2xl border border-amber-200/40 bg-amber-300/15 px-5 py-4 sm:self-auto">
              <CoinIcon className="h-11 w-11" />
              <div><div className="text-xs text-amber-100">Saldo koin</div><div className="text-2xl font-black">{balance} <span className="text-base font-bold">Koin</span></div></div>
            </div>
          </div>
        </section>

        {error && <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}<button onClick={() => setError('')} aria-label="Tutup pesan"><X className="h-4 w-4" /></button></div>}

        <section>
          <div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-xl font-extrabold text-slate-900">Pilih permainan</h2><p className="mt-1 text-sm text-slate-500">Setiap permainan memakai koin sesuai biaya yang tertera.</p></div><button onClick={() => setShowRules(!showRules)} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600"><CircleHelp className="h-4 w-4" /> Aturan</button></div>
          {showRules && <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-900">Hadiah ditentukan secara acak sesuai persentase yang diatur admin. Koin dipotong saat permainan dimulai. Pembayaran koin melalui QRIS akan menambah saldo setelah diverifikasi.</div>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {games.map(({ type, icon: Icon, description, color }) => {
              const setting = settings.find((item) => item.game_type === type);
              if (setting && !setting.is_active) return null;
              return <article key={type} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${color} text-white shadow-md`}><Icon className="h-6 w-6" /></div>
                <h3 className="text-lg font-bold text-slate-900">{setting?.display_name || games.find((g) => g.type === type)?.name}</h3>
                <p className="mt-1 min-h-10 text-sm text-slate-500">{description}</p>
                <button disabled={isPlaying || settings.length === 0} onClick={() => void startGame(type)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-600 disabled:cursor-wait disabled:opacity-60">
                  <span>Mulai bermain</span><span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5"><CoinIcon className="h-4 w-4" />{setting?.coin_cost ?? 1}</span>
                </button>
              </article>;
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-amber-50 p-2.5"><Wallet className="h-5 w-5 text-amber-600" /></div><div><h2 className="text-xl font-extrabold text-slate-900">Beli koin</h2><p className="text-sm text-slate-500">Bayar praktis dengan QRIS.</p></div></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {coinPacks.map((pack) => <div key={pack.coins} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2"><CoinIcon className="h-8 w-8" /><div><div className="font-bold text-slate-900">{pack.coins} Koin</div><div className="text-sm text-slate-500">Rp {pack.price.toLocaleString('id-ID')}</div></div></div>
              <button disabled={isBuying} onClick={() => void buyCoins(pack.coins)} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{isBuying ? 'Tunggu…' : 'Beli'}</button>
            </div>)}
          </div>
        </section>

        {activeGame && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && !isPlaying && closeModal()}>
          <section className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <button onClick={closeModal} disabled={isPlaying} className="absolute right-3 top-3 z-10 rounded-full bg-white/80 p-2 text-slate-500 hover:text-slate-900 disabled:opacity-30" aria-label="Tutup"><X className="h-5 w-5" /></button>
            <div className="bg-gradient-to-r from-indigo-700 to-fuchsia-700 px-6 py-5 text-white"><h2 className="text-xl font-extrabold">{settings.find((g) => g.game_type === activeGame)?.display_name || games.find((g) => g.type === activeGame)?.name}</h2><p className="text-sm text-white/80">Biaya {activeSetting?.coin_cost ?? 1} koin per permainan</p></div>
            <div className="p-6 text-center">
              {activeGame === 'spin' && <div className={`mx-auto mb-5 flex h-48 w-48 items-center justify-center rounded-full border-[10px] border-amber-300 bg-[conic-gradient(#fef3c7_0deg_60deg,#c4b5fd_60deg_120deg,#fbcfe8_120deg_180deg,#bbf7d0_180deg_240deg,#bae6fd_240deg_300deg,#fed7aa_300deg_360deg)] shadow-inner ${isPlaying ? 'animate-[spin_2.4s_cubic-bezier(.15,.65,.2,1)]' : ''}`}><div className="rounded-full bg-white px-4 py-2 text-sm font-black text-indigo-800 shadow">{isPlaying ? 'Berputar…' : result?.prize.name || 'Siap?'}</div></div>}
              {activeGame === 'mystery' && <><p className="mb-3 text-sm text-slate-500">Pilih satu peti untuk mengundi hadiahmu.</p><div className="mb-5 grid grid-cols-3 gap-3">{[0, 1, 2].map((box) => <button key={box} disabled={isPlaying || Boolean(result)} onClick={async () => { setIsPlaying(true); try { const outcome = await play('mystery'); window.setTimeout(() => { setResult(outcome); setIsPlaying(false); }, 700); } catch (e) { setIsPlaying(false); setError(e instanceof Error ? e.message : 'Tidak dapat membuka peti.'); } }} className={`flex aspect-square items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-lg transition hover:scale-105 disabled:cursor-default ${result ? 'scale-95' : ''}`}><Box className="h-12 w-12" /></button>)}</div></>}
              {activeGame === 'scratch' && <div className="relative mx-auto mb-5 h-36 max-w-sm overflow-hidden rounded-2xl border-2 border-indigo-100 bg-indigo-50"><div className="flex h-full flex-col items-center justify-center text-indigo-800"><Ticket className="mb-2 h-8 w-8" /><div className="font-black">{result?.prize.name || 'Hadiahmu ada di sini'}</div><div className="text-xs">Gosok lapisan untuk melihat hadiah</div></div><canvas ref={scratchCanvas} width={420} height={160} className={`absolute inset-0 h-full w-full touch-none ${result && !scratched ? 'cursor-crosshair' : 'pointer-events-none'}`} onPointerDown={beginScratch} onPointerMove={scratchMove} onPointerUp={() => { scratchPointer.current = false; }} onPointerCancel={() => { scratchPointer.current = false; }} /></div>}
              {activeGame === 'plinko' && <div className="relative mx-auto mb-5 flex h-48 max-w-sm flex-col items-center justify-between overflow-hidden rounded-2xl bg-slate-50 p-4"><div className={`h-5 w-5 rounded-full bg-amber-500 shadow-lg ${isPlaying ? 'animate-bounce' : ''}`} /><div className="grid w-full grid-cols-7 gap-2 text-slate-300">{Array.from({ length: 21 }, (_, i) => <span key={i} className="text-lg">•</span>)}</div><div className="flex w-full justify-around"><span className="h-6 rounded bg-rose-200 px-2 text-[9px]">BESAR</span><span className="h-6 rounded bg-slate-200 px-2 text-[9px]">ZONK</span><span className="h-6 rounded bg-emerald-200 px-2 text-[9px]">KOIN</span><span className="h-6 rounded bg-rose-200 px-2 text-[9px]">BESAR</span></div></div>}
              {activeGame === 'survival' && quizStarted && <div className="mb-5 rounded-2xl bg-slate-50 p-5"><div className="mb-3 flex justify-between text-sm font-bold text-slate-500"><span>Soal {quizIndex + 1} dari {quiz.length}</span><span className={quizTime <= 3 ? 'text-rose-600' : ''}>00:{String(quizTime).padStart(2, '0')}</span></div><div className="mb-4 text-lg font-bold text-slate-900">{quiz[quizIndex].question}</div><div className="grid grid-cols-2 gap-2">{quiz[quizIndex].choices.map((choice, index) => <button key={choice} onClick={() => answerQuiz(index)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold hover:border-indigo-300 hover:bg-indigo-50">{choice}</button>)}</div></div>}
              {activeGame === 'survival' && !quizStarted && result && <div className="mb-4 rounded-xl bg-indigo-50 p-4 text-sm font-semibold text-indigo-800">Jawaban benar: {quizCorrect} dari {quiz.length}</div>}
              {showResult && <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-5"><Trophy className="mx-auto mb-2 h-8 w-8 text-amber-500" /><div className="text-lg font-black text-slate-900">{result?.prize.name}</div><p className="mt-1 text-sm text-slate-600">{result?.prize.description}</p><div className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-700"><CoinIcon className="h-4 w-4" /> Saldo: {balance} koin</div></div>}
              {isPlaying && activeGame !== 'survival' && <p className="mb-4 text-sm font-semibold text-indigo-600">Sedang mengundi hadiah…</p>}
              {activeGame === 'survival' && !quizStarted && !result && <p className="mb-4 text-sm text-slate-500">Menyiapkan permainan…</p>}
              {activeGame === 'scratch' && result && !scratched && <button onClick={() => setScratched(true)} className="mb-3 rounded-lg text-xs font-semibold text-indigo-600 underline">Tampilkan hadiah</button>}
              <div><button onClick={closeModal} disabled={isPlaying || (activeGame === 'survival' && quizStarted)} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-600 disabled:opacity-50">{result && (activeGame !== 'scratch' || scratched) ? 'Selesai' : 'Tutup'}</button></div>
            </div>
          </section>
        </div>}
      </main>
    </MemberLayout>
  );
}
