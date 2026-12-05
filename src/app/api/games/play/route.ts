import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getAuthenticatedUser } from '@/lib/serverUser';

const GAME_TYPES = ['spin', 'mystery', 'scratch', 'plinko', 'survival'];

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });

  try {
    const { game_type } = await request.json();
    if (!GAME_TYPES.includes(game_type)) return NextResponse.json({ error: 'Jenis game tidak valid.' }, { status: 400 });

    const admin = getSupabaseAdmin();
    const [{ data: game }, { data: prizes }, { data: profile }] = await Promise.all([
      admin.from('game_settings').select('game_type, coin_cost, is_active').eq('game_type', game_type).single(),
      admin.from('game_prizes').select('id, name, reward_type, reward_value, probability, is_active').eq('is_active', true),
      admin.from('profiles').select('coin_balance').eq('id', user.id).single()
    ]);
    if (!game?.is_active) return NextResponse.json({ error: 'Game sedang tidak tersedia.' }, { status: 404 });
    if (!profile) return NextResponse.json({ error: 'Profil member belum tersedia.' }, { status: 404 });
    if (profile.coin_balance < game.coin_cost) return NextResponse.json({ error: 'Koin tidak cukup. Beli koin untuk bermain lagi.' }, { status: 402 });

    const eligible = (prizes || []).filter((prize) => Number(prize.probability) > 0);
    const total = eligible.reduce((sum, prize) => sum + Number(prize.probability), 0);
    if (Math.abs(total - 100) > 0.01) return NextResponse.json({ error: 'Persentase hadiah harus berjumlah 100%.' }, { status: 503 });

    let draw = randomInt(0, 10000) / 100;
    const prize = eligible.find((item) => {
      draw -= Number(item.probability);
      return draw < 0;
    }) || eligible[eligible.length - 1];

    const { data, error } = await admin.rpc('play_coin_game', {
      p_user_id: user.id,
      p_game_type: game_type,
      p_prize_id: prize.id
    });
    if (error) {
      const status = error.message.includes('Koin tidak cukup') ? 402 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({
      ...data,
      prize: { ...data.prize, id: prize.id }
    });
  } catch (error) {
    console.error('Game play failed:', error);
    return NextResponse.json({ error: 'Game belum siap. Coba lagi sebentar.' }, { status: 500 });
  }
}
