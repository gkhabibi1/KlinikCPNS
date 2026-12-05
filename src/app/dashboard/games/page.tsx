'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import MemberLayout from '@/components/MemberLayout';
import CoinIcon from '@/components/CoinIcon';
import SpinWheelModal, { type WheelPrize } from '@/components/SpinWheelModal';
import MysteryBoxModal from '@/components/MysteryBoxModal';
import ScratchCardModal from '@/components/ScratchCardModal';
import PlinkoModal from '@/components/PlinkoModal';
import FormattedText from '@/components/FormattedText';
import { ArrowDown, Box, CircleHelp, Clock3, RotateCw, Sparkles, Ticket, Trophy, Wallet, X } from 'lucide-react';

type GameType = 'spin' | 'mystery' | 'scratch' | 'plinko' | 'survival';
type GameSetting = { game_type: GameType; display_name: string; coin_cost: number; is_active: boolean };
type GamePrize = { id: string; name: string; description: string; reward_type: string; reward_value: number };
type PlayResult = { coin_balance: number; prize: GamePrize };
type QuizQuestion = { id?: string; category?: string; question: string; choices: string[]; answer: number };

const games: { type: GameType; name: string; icon: typeof RotateCw; description: string; color: string }[] = [
  { type: 'spin', name: 'Spinwheels', icon: RotateCw, description: 'Putar roda keberuntungan dan lihat hadiahmu.', color: 'from-fuchsia-500 to-violet-600' },
  { type: 'mystery', name: 'Mystery Box', icon: Box, description: 'Pilih satu peti untuk membuka hadiah misterius.', color: 'from-amber-400 to-orange-600' },
  { type: 'scratch', name: 'Scratch Card', icon: Ticket, description: 'Gosok kartu digital untuk membuka hadiah.', color: 'from-cyan-500 to-blue-600' },
  { type: 'plinko', name: 'Plinko', icon: ArrowDown, description: 'Jatuhkan bola dan ikuti pantulannya.', color: 'from-emerald-400 to-teal-600' },
  { type: 'survival', name: 'Survival Quiz', icon: Clock3, description: 'Jawab 10 soal bank soal (20 detik/soal).', color: 'from-rose-500 to-red-600' }
];

const fallbackQuiz: QuizQuestion[] = [
  { category: 'TIU', question: 'Antonim dari kata “stagnan” adalah…', choices: ['Tetap', 'Berkembang', 'Lambat', 'Diam'], answer: 1 },
  { category: 'TIU', question: '25% dari 240 adalah…', choices: ['40', '50', '60', '80'], answer: 2 },
  { category: 'TIU', question: 'Sinonim dari kata “cermat” adalah…', choices: ['Teliti', 'Ceroboh', 'Lalai', 'Cepat'], answer: 0 },
  { category: 'TIU', question: 'Hasil dari 18 × 7 adalah…', choices: ['116', '126', '136', '146'], answer: 1 },
  { category: 'TWK', question: 'Lambang negara Indonesia adalah…', choices: ['Harimau', 'Garuda Pancasila', 'Beringin', 'Rajawali'], answer: 1 },
  { category: 'TKP', question: 'Saat rekan kerja mengalami kesulitan menyelesaikan tugas, sikap terbaik adalah…', choices: ['Membiarkannya belajar sendiri', 'Membantu sesuai kemampuan dan berkoordinasi', 'Mengambil alih semua tugasnya', 'Melaporkannya tanpa berbicara dengannya'], answer: 1 }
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
  const [wheelPrizes, setWheelPrizes] = useState<WheelPrize[]>([]);
  const [activeGame, setActiveGame] = useState<GameType | null>(null);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuying, setIsBuying] = useState(false);
  const [error, setError] = useState('');
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>(fallbackQuiz);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizTime, setQuizTime] = useState(20);
  const [quizStarted, setQuizStarted] = useState(false);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [showRules, setShowRules] = useState(false);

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
      const [{ data: profile }, { data: gameRows }, { data: prizeRows }] = await Promise.all([
        supabase.from('profiles').select('coin_balance').eq('id', user.id).single(),
        supabase.from('game_settings').select('*').eq('is_active', true),
        supabase.from('game_prizes').select('id, name, description, reward_type, reward_value, probability').eq('is_active', true).order('display_order')
      ]);
      setBalance(profile?.coin_balance || 0);
      setSettings((gameRows || []) as GameSetting[]);
      setWheelPrizes((prizeRows || []) as WheelPrize[]);
    })();
  }, [router]);

  useEffect(() => {
    if (!quizStarted || activeGame !== 'survival') return;
    const timer = window.setInterval(() => {
      setQuizTime((time) => {
        if (time <= 1) {
          if (quizIndex >= quizQuestions.length - 1) {
            setQuizStarted(false);
            setIsPlaying(false);
            return 0;
          }
          setQuizIndex((idx) => idx + 1);
          return 20;
        }
        return time - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quizStarted, activeGame, quizIndex, quizQuestions.length]);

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
    setActiveGame(type); setResult(null); setError(''); setIsPlaying(true);
    if (type === 'mystery' || type === 'scratch' || type === 'plinko') { setIsPlaying(false); return; }
    if (type === 'spin') { setIsPlaying(false); return; }
    if (type === 'survival') {
      try {
        const token = await getToken();
        const [qRes, outcome] = await Promise.all([
          fetch('/api/games/survival-questions', { headers: { Authorization: `Bearer ${token}` } }),
          play(type)
        ]);
        const qData = await qRes.json();
        const loadedQuestions = Array.isArray(qData.questions) && qData.questions.length > 0 ? qData.questions : fallbackQuiz;
        setQuizQuestions(loadedQuestions);
        setResult(outcome);
        setQuizIndex(0); setQuizTime(20); setQuizCorrect(0); setQuizStarted(true);
      } catch (e) { setIsPlaying(false); setError(e instanceof Error ? e.message : 'Tidak dapat memulai game.'); }
      return;
    }
    try {
      const outcome = await play(type);
      window.setTimeout(() => { setResult(outcome); setIsPlaying(false); }, type === 'plinko' ? 2000 : 900);
    } catch (e) { setIsPlaying(false); setError(e instanceof Error ? e.message : 'Tidak dapat memulai game.'); }
  };

  const answerQuiz = (choice: number) => {
    if (choice === quizQuestions[quizIndex]?.answer) setQuizCorrect((score) => score + 1);
    if (quizIndex >= quizQuestions.length - 1) { setQuizStarted(false); setIsPlaying(false); return; }
    setQuizIndex((index) => index + 1); setQuizTime(20);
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
  const eligiblePrizes = wheelPrizes.filter((prize) => Number(prize.probability) > 0);
  const closeModal = () => { setActiveGame(null); setResult(null); setQuizStarted(false); setIsPlaying(false); void refreshBalance(); };
  const showResult = Boolean(result && (activeGame !== 'survival' || !quizStarted));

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
          {showRules && <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-900">Hadiah ditentukan secara acak sesuai persentase yang diatur admin. Koin dipotong saat permainan dimulai. Pembayaran koin melalui QRIS menggunakan kode unik dan akan menambah saldo setelah diverifikasi.</div>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {games.map(({ type, icon: Icon, description, color }) => {
              const setting = settings.find((item) => item.game_type === type);
              if (setting && !setting.is_active) return null;
              const cost = setting?.coin_cost ?? 1;
              const canPlay = balance > 0 && balance >= cost;
              return <article key={type} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${color} text-white shadow-md`}><Icon className="h-6 w-6" /></div>
                <h3 className="text-lg font-bold text-slate-900">{setting?.display_name || games.find((g) => g.type === type)?.name}</h3>
                <p className="mt-1 min-h-10 text-sm text-slate-500">{description}</p>
                <button
                  disabled={!canPlay || isPlaying || settings.length === 0}
                  onClick={() => void startGame(type)}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                    !canPlay
                      ? 'cursor-not-allowed bg-slate-200 text-slate-400'
                      : 'bg-slate-900 text-white hover:bg-indigo-600 disabled:cursor-wait disabled:opacity-60'
                  }`}
                >
                  <span>{!canPlay ? 'Koin tidak cukup' : 'Mulai bermain'}</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${!canPlay ? 'bg-slate-300/70' : 'bg-white/15'}`}>
                    <CoinIcon className="h-4 w-4" />{cost}
                  </span>
                </button>
              </article>;
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-amber-50 p-2.5"><Wallet className="h-5 w-5 text-amber-600" /></div><div><h2 className="text-xl font-extrabold text-slate-900">Beli koin</h2><p className="text-sm text-slate-500">Bayar praktis dengan QRIS + kode unik otomatis.</p></div></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {coinPacks.map((pack) => <div key={pack.coins} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2"><CoinIcon className="h-8 w-8" /><div><div className="font-bold text-slate-900">{pack.coins} Koin</div><div className="text-sm text-slate-500">Rp {pack.price.toLocaleString('id-ID')}</div></div></div>
              <button disabled={isBuying} onClick={() => void buyCoins(pack.coins)} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{isBuying ? 'Tunggu…' : 'Beli'}</button>
            </div>)}
          </div>
        </section>

        {activeGame === 'spin' && <SpinWheelModal
          userCoins={balance}
          spinCost={settings.find((game) => game.game_type === 'spin')?.coin_cost ?? 1}
          prizes={eligiblePrizes}
          onSpin={async () => {
            const outcome = await play('spin');
            setBalance(outcome.coin_balance);
            return outcome;
          }}
          onClose={closeModal}
        />}

        {activeGame === 'mystery' && <MysteryBoxModal
          userCoins={balance}
          playCost={activeSetting?.coin_cost ?? 1}
          onOpenBox={async () => {
            const outcome = await play('mystery');
            setBalance(outcome.coin_balance);
            return outcome;
          }}
          onClose={closeModal}
        />}

        {activeGame === 'scratch' && <ScratchCardModal
          userCoins={balance}
          playCost={activeSetting?.coin_cost ?? 1}
          prizes={eligiblePrizes}
          onScratch={async () => {
            const outcome = await play('scratch');
            setBalance(outcome.coin_balance);
            return outcome;
          }}
          onClose={closeModal}
        />}

        {activeGame === 'plinko' && <PlinkoModal
          userCoins={balance}
          playCost={activeSetting?.coin_cost ?? 1}
          prizes={eligiblePrizes}
          onDrop={async () => {
            const outcome = await play('plinko');
            setBalance(outcome.coin_balance);
            return outcome;
          }}
          onClose={closeModal}
        />}

        {activeGame && activeGame !== 'spin' && activeGame !== 'mystery' && activeGame !== 'scratch' && activeGame !== 'plinko' && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && !isPlaying && closeModal()}>
          <section className="relative flex min-h-[50vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <button onClick={closeModal} disabled={isPlaying} className="absolute right-4 top-4 z-10 rounded-full bg-white/85 p-2 text-slate-600 shadow hover:text-slate-900 disabled:opacity-30" aria-label="Tutup"><X className="h-5 w-5" /></button>
            <div className="bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 px-8 py-6 text-white">
              <h2 className="text-2xl font-black">{settings.find((g) => g.game_type === activeGame)?.display_name || games.find((g) => g.type === activeGame)?.name}</h2>
              <p className="mt-0.5 text-sm text-white/80">Biaya {activeSetting?.coin_cost ?? 1} koin per permainan</p>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center sm:p-10">
              {activeGame === 'survival' && quizStarted && quizQuestions[quizIndex] && (
                <div className="mb-6 w-full max-w-2xl rounded-3xl border border-slate-200 bg-slate-50 p-6 text-left shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-700">
                        Soal {quizIndex + 1} / {quizQuestions.length}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        quizQuestions[quizIndex].category?.toUpperCase() === 'TIU'
                          ? 'bg-emerald-100 text-emerald-700'
                          : quizQuestions[quizIndex].category?.toUpperCase() === 'TKP'
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-violet-100 text-violet-700'
                      }`}>
                        {quizQuestions[quizIndex].category?.toUpperCase() || 'UMUM'}
                      </span>
                    </div>
                    <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-black ${quizTime <= 5 ? 'bg-rose-100 text-rose-600 animate-pulse' : 'bg-white text-slate-700 shadow-sm'}`}>
                      <Clock3 className="h-4 w-4" />
                      00:{String(quizTime).padStart(2, '0')}
                    </div>
                  </div>
                  <div className="mb-5 text-base font-bold leading-relaxed text-slate-900 sm:text-lg [&_.katex-display]:my-2 [&_.katex-display]:overflow-x-auto">
                    <FormattedText text={quizQuestions[quizIndex].question} inline={false} />
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {quizQuestions[quizIndex].choices.map((choice, index) => (
                      <button
                        key={`${quizIndex}-${index}`}
                        onClick={() => answerQuiz(index)}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50"
                      >
                        <span className="mr-2 font-extrabold text-indigo-600">{['A', 'B', 'C', 'D', 'E'][index]}.</span>
                        <FormattedText text={choice} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeGame === 'survival' && !quizStarted && result && (
                <div className="mb-4 w-full max-w-md rounded-xl bg-indigo-50 p-4 text-sm font-bold text-indigo-800">
                  Skor Survival Quiz: {quizCorrect} benar dari {quizQuestions.length} soal
                </div>
              )}

              {showResult && (
                <div className="mb-5 w-full max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
                  <Trophy className="mx-auto mb-2 h-10 w-10 text-amber-500" />
                  <div className="text-xl font-black text-slate-900">{result?.prize.name}</div>
                  <p className="mt-1 text-sm text-slate-600">{result?.prize.description}</p>
                  <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
                    <CoinIcon className="h-4 w-4" /> Saldo: {balance} koin
                  </div>
                </div>
              )}

              {isPlaying && activeGame !== 'survival' && <p className="mb-4 text-sm font-semibold text-indigo-600">Sedang mengundi hadiah…</p>}
              {activeGame === 'survival' && !quizStarted && !result && <p className="mb-4 text-sm text-slate-500">Menyiapkan soal dari bank soal…</p>}
              <div className="w-full max-w-md">
                <button onClick={closeModal} disabled={isPlaying || (activeGame === 'survival' && quizStarted)} className="w-full rounded-xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-indigo-600 disabled:opacity-50">
                  {result ? 'Selesai' : 'Tutup'}
                </button>
              </div>
            </div>
          </section>
        </div>}
      </main>
    </MemberLayout>
  );
}
