import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getAuthenticatedUser } from '@/lib/serverUser';

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  const admin = getSupabaseAdmin();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin' && user.email !== 'gkhabibi1@gmail.com') {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }
  try {
    const { transaction_id } = await request.json();
    const { data, error } = await admin.rpc('credit_coin_purchase', { p_transaction_id: transaction_id });
    if (error || !data) return NextResponse.json({ error: error?.message || 'Order koin tidak ditemukan.' }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Gagal memverifikasi pembelian koin.' }, { status: 500 });
  }
}
