import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getAuthenticatedUser } from '@/lib/serverUser';

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });
  try {
    const { package_id } = await request.json();
    const admin = getSupabaseAdmin();
    const [{ data: pack }, { data: profile }] = await Promise.all([
      admin.from('tryout_packages').select('is_premium').eq('id', package_id).single(),
      admin.from('profiles').select('subscription_valid_until, lifetime_tryout_credits').eq('id', user.id).single()
    ]);
    if (!pack || !profile) return NextResponse.json({ error: 'Paket atau profil member tidak ditemukan.' }, { status: 404 });
    if (!pack.is_premium || (profile.subscription_valid_until && new Date(profile.subscription_valid_until) > new Date())) {
      return NextResponse.json({ success: true, used_credit: false });
    }
    const { data: used, error } = await admin.rpc('consume_lifetime_tryout_credit', { p_user_id: user.id });
    if (error) throw error;
    if (!used) return NextResponse.json({ error: 'Akses premium habis. Silakan berlangganan atau gunakan hadiah kredit try out.' }, { status: 402 });
    return NextResponse.json({ success: true, used_credit: true });
  } catch (error) {
    console.error('Tryout credit validation failed:', error);
    return NextResponse.json({ error: 'Gagal memeriksa akses try out.' }, { status: 500 });
  }
}
