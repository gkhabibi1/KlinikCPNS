import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { generateDynamicQRIS } from '@/lib/qrisHelper';
import { getAuthenticatedUser } from '@/lib/serverUser';

const COIN_PACKS: Record<number, { coins: number; price: number }> = {
  10: { coins: 10, price: 5000 },
  25: { coins: 25, price: 10000 },
  50: { coins: 50, price: 15000 },
  100: { coins: 100, price: 25000 }
};

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });
  try {
    const { coins } = await request.json();
    const pack = COIN_PACKS[Number(coins)];
    if (!pack) return NextResponse.json({ error: 'Paket koin tidak tersedia.' }, { status: 400 });
    const admin = getSupabaseAdmin();
    const orderId = `KOIN-${randomUUID()}`;
    const uniqueCode = Math.floor(100 + Math.random() * 900);
    const totalAmount = pack.price + uniqueCode;
    const expiredAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const { error } = await admin.from('transactions').insert({
      unique_id: orderId,
      user_id: user.id,
      amount: totalAmount,
      base_amount: pack.price,
      total_amount: totalAmount,
      unique_code: uniqueCode,
      qris_payload: generateDynamicQRIS(totalAmount),
      status: 'pending',
      product_type: 'coins',
      product_name: `${pack.coins} Koin KlinikCPNS`,
      coin_quantity: pack.coins,
      customer_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Member',
      customer_email: user.email,
      expired_at: expiredAt
    });
    if (error) throw error;
    return NextResponse.json({ order_id: orderId, redirect_url: `/checkout/payment/${orderId}` });
  } catch (error) {
    console.error('Create coin order failed:', error);
    return NextResponse.json({ error: 'Gagal membuat pembayaran koin.' }, { status: 500 });
  }
}
