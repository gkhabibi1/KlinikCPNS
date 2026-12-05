'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

type GameSetting = { game_type: string; display_name: string; coin_cost: number; is_active: boolean };
type Prize = { id: string; name: string; description: string; reward_type: string; reward_value: number; probability: number; is_active: boolean; display_order: number; created_at?: string };

const rewardLabels: Record<string, string> = {
  zonk: 'Zonk', coins: 'Koin gratis', subscription_days: 'Subscribe (hari)',
  subscription_months: 'Subscribe (bulan)', tryout_lifetime: 'Kredit try out lifetime'
};

export default function AdminGamesSettings() {
  const [games, setGames] = useState<GameSetting[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void (async () => {
      const [{ data: gameRows, error: gameError }, { data: prizeRows, error: prizeError }] = await Promise.all([
        supabase.from('game_settings').select('*').order('game_type'),
        supabase.from('game_prizes').select('*').order('display_order')
      ]);
      if (gameError || prizeError) setNotice('Gagal memuat pengaturan. Pastikan migrasi Games sudah dijalankan.');
      setGames((gameRows || []) as GameSetting[]);
      setPrizes((prizeRows || []) as Prize[]);
      setLoading(false);
    })();
  }, []);

  const probabilityTotal = useMemo(
    () => prizes.filter((prize) => prize.is_active).reduce((sum, prize) => sum + (Number(prize.probability) || 0), 0),
    [prizes]
  );

  const save = async () => {
    if (Math.abs(probabilityTotal - 100) > 0.01) {
      setNotice(`Persentase hadiah aktif harus tepat 100%. Saat ini ${probabilityTotal.toFixed(2)}%.`);
      return;
    }
    setSaving(true);
    setNotice('');
    const nowIso = new Date().toISOString();
    const prizesPayload = prizes.map((prize) => ({
      ...prize,
      created_at: prize.created_at || nowIso
    }));
    const [{ error: gameError }, { error: prizeError }] = await Promise.all([
      supabase.from('game_settings').upsert(games),
      supabase.from('game_prizes').upsert(prizesPayload)
    ]);
    setSaving(false);
    setNotice(gameError || prizeError ? `Gagal menyimpan: ${(gameError || prizeError)?.message}` : 'Pengaturan Games berhasil disimpan.');
  };

  const addPrize = () => setPrizes((items) => [...items, {
    id: crypto.randomUUID(), name: 'Hadiah baru', description: '', reward_type: 'coins',
    reward_value: 1, probability: 0, is_active: true, display_order: items.length + 1,
    created_at: new Date().toISOString()
  }]);

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">Memuat pengaturan hadiah…</div>;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">Pengaturan permainan</h2>
          <p className="text-sm text-slate-500">Atur biaya koin dan aktif/nonaktif setiap permainan.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {games.map((game) => (
            <div key={game.game_type} className="flex items-center gap-3 rounded-xl border border-slate-200 p-4">
              <input aria-label={`Aktifkan ${game.display_name}`} type="checkbox" checked={game.is_active} onChange={(event) => setGames((rows) => rows.map((row) => row.game_type === game.game_type ? { ...row, is_active: event.target.checked } : row))} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-800">{game.display_name}</div>
                <div className="text-xs text-slate-500">Biaya bermain</div>
              </div>
              <input aria-label={`Biaya koin ${game.display_name}`} type="number" min="1" value={game.coin_cost} onChange={(event) => setGames((rows) => rows.map((row) => row.game_type === game.game_type ? { ...row, coin_cost: Math.max(1, Number(event.target.value)) } : row))} className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm" />
              <span className="text-xs text-slate-500">koin</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Daftar hadiah dan peluang</h2>
            <p className="text-sm text-slate-500">Peluang hadiah aktif harus berjumlah 100%.</p>
          </div>
          <div className={`rounded-full px-3 py-1 text-sm font-bold ${Math.abs(probabilityTotal - 100) < 0.01 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
            Total {probabilityTotal.toFixed(2)}%
          </div>
        </div>
        <div className="space-y-3">
          {prizes.map((prize, index) => (
            <div key={prize.id} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-12 sm:items-center">
              <label className="flex items-center gap-2 sm:col-span-1">
                <input type="checkbox" checked={prize.is_active} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, is_active: event.target.checked } : row))} />
                <span className="text-xs text-slate-500">Aktif</span>
              </label>
              <input aria-label="Nama hadiah" value={prize.name} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, name: event.target.value } : row))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3" />
              <select aria-label="Jenis hadiah" value={prize.reward_type} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, reward_type: event.target.value } : row))} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm sm:col-span-3">
                {Object.entries(rewardLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <input aria-label="Jumlah hadiah" type="number" min="0" value={prize.reward_value} disabled={prize.reward_type === 'zonk'} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, reward_value: Math.max(0, Number(event.target.value)) } : row))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
              <div className="relative sm:col-span-2">
                <input aria-label="Persentase peluang" type="number" min="0" max="100" step="0.01" value={prize.probability} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, probability: Math.max(0, Number(event.target.value)) } : row))} className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-8 text-sm" />
                <span className="absolute right-3 top-2 text-sm text-slate-400">%</span>
              </div>
              <button type="button" onClick={() => setPrizes((rows) => rows.filter((row) => row.id !== prize.id))} className="text-xs font-semibold text-red-600 hover:text-red-800 sm:col-span-1">Hapus</button>
              <input aria-label="Deskripsi hadiah" value={prize.description || ''} onChange={(event) => setPrizes((rows) => rows.map((row) => row.id === prize.id ? { ...row, description: event.target.value } : row))} placeholder="Keterangan hadiah" className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-11" />
              <span className="hidden text-xs text-slate-400 sm:block">#{index + 1}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={addPrize} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100">+ Tambah hadiah</button>
          <button type="button" disabled={saving || Math.abs(probabilityTotal - 100) > 0.01} onClick={save} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Menyimpan…' : 'Simpan pengaturan'}</button>
        </div>
        {notice && <p role="status" className="mt-3 text-sm font-medium text-slate-700">{notice}</p>}
      </section>
    </div>
  );
}
