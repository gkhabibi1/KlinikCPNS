-- Jalankan sekali di Supabase SQL Editor sebelum mengaktifkan fitur Games.
-- Saldo awal 5 koin hanya diberikan ke profil yang dibuat setelah migrasi.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS coin_balance INTEGER;
UPDATE public.profiles SET coin_balance = 0 WHERE coin_balance IS NULL;
ALTER TABLE public.profiles ALTER COLUMN coin_balance SET DEFAULT 5;
ALTER TABLE public.profiles ALTER COLUMN coin_balance SET NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS lifetime_tryout_credits INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT 'subscription';
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS coin_quantity INTEGER;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS product_name TEXT;

CREATE TABLE IF NOT EXISTS public.game_settings (
  game_type TEXT PRIMARY KEY CHECK (game_type IN ('spin', 'mystery', 'scratch', 'plinko', 'survival')),
  display_name TEXT NOT NULL,
  coin_cost INTEGER NOT NULL DEFAULT 1 CHECK (coin_cost > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_prizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('coins', 'zonk', 'subscription_days', 'subscription_months', 'tryout_lifetime')),
  reward_value INTEGER NOT NULL DEFAULT 0 CHECK (reward_value >= 0),
  probability NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (probability >= 0 AND probability <= 100),
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_plays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_type TEXT NOT NULL,
  coin_cost INTEGER NOT NULL,
  prize_id UUID REFERENCES public.game_prizes(id) ON DELETE SET NULL,
  prize_name TEXT NOT NULL,
  reward_type TEXT NOT NULL,
  reward_value INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.game_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_prizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_plays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Read game settings" ON public.game_settings;
CREATE POLICY "Read game settings" ON public.game_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admin manage game settings" ON public.game_settings;
CREATE POLICY "Admin manage game settings" ON public.game_settings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
DROP POLICY IF EXISTS "Read active game prizes" ON public.game_prizes;
CREATE POLICY "Read active game prizes" ON public.game_prizes FOR SELECT TO authenticated USING (is_active OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
DROP POLICY IF EXISTS "Admin manage game prizes" ON public.game_prizes;
CREATE POLICY "Admin manage game prizes" ON public.game_prizes FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
DROP POLICY IF EXISTS "Users read own game plays" ON public.game_plays;
CREATE POLICY "Users read own game plays" ON public.game_plays FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.protect_member_game_balances()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() <> 'service_role' AND (
    NEW.coin_balance IS DISTINCT FROM OLD.coin_balance OR
    NEW.lifetime_tryout_credits IS DISTINCT FROM OLD.lifetime_tryout_credits
  ) THEN
    RAISE EXCEPTION 'Saldo koin dan kredit try out hanya dapat diperbarui oleh sistem';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_member_game_balances_trigger ON public.profiles;
CREATE TRIGGER protect_member_game_balances_trigger BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_member_game_balances();

INSERT INTO public.game_settings (game_type, display_name, coin_cost) VALUES
  ('spin', 'Spinwheels', 1), ('mystery', 'Mystery Box', 1), ('scratch', 'Scratch Card', 1),
  ('plinko', 'Plinko', 1), ('survival', 'Survival Quiz', 1)
ON CONFLICT (game_type) DO NOTHING;

INSERT INTO public.game_prizes (name, description, reward_type, reward_value, probability, display_order) VALUES
  ('Zonk', 'Belum beruntung, coba lagi!', 'zonk', 0, 60, 1),
  ('5 Koin', 'Tambahan 5 koin untuk bermain lagi.', 'coins', 5, 20, 2),
  ('Subscribe 7 Hari', 'Akses langganan selama 7 hari.', 'subscription_days', 7, 10, 3),
  ('Subscribe 1 Bulan', 'Akses langganan selama 1 bulan.', 'subscription_months', 1, 7, 4),
  ('30 TO Gratis Lifetime', '30 kredit try out yang berlaku selamanya.', 'tryout_lifetime', 30, 3, 5)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.play_coin_game(
  p_user_id UUID,
  p_game_type TEXT,
  p_prize_id UUID
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_cost INTEGER;
  v_balance INTEGER;
  v_prize public.game_prizes%ROWTYPE;
  v_play public.game_plays%ROWTYPE;
  v_until TIMESTAMPTZ;
BEGIN
  SELECT coin_cost INTO v_cost FROM public.game_settings
    WHERE game_type = p_game_type AND is_active = true;
  IF v_cost IS NULL THEN RAISE EXCEPTION 'Game sedang tidak tersedia'; END IF;

  SELECT coin_balance INTO v_balance FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF v_balance IS NULL THEN RAISE EXCEPTION 'Profil member tidak ditemukan'; END IF;
  IF v_balance < v_cost THEN RAISE EXCEPTION 'Koin tidak cukup'; END IF;

  SELECT * INTO v_prize FROM public.game_prizes WHERE id = p_prize_id AND is_active = true;
  IF v_prize.id IS NULL THEN RAISE EXCEPTION 'Hadiah tidak tersedia'; END IF;

  UPDATE public.profiles SET coin_balance = coin_balance - v_cost WHERE id = p_user_id;
  IF v_prize.reward_type = 'coins' THEN
    UPDATE public.profiles SET coin_balance = coin_balance + v_prize.reward_value WHERE id = p_user_id;
  ELSIF v_prize.reward_type = 'tryout_lifetime' THEN
    UPDATE public.profiles SET lifetime_tryout_credits = lifetime_tryout_credits + v_prize.reward_value WHERE id = p_user_id;
  ELSIF v_prize.reward_type IN ('subscription_days', 'subscription_months') THEN
    SELECT CASE WHEN subscription_valid_until > now() THEN subscription_valid_until ELSE now() END
      INTO v_until FROM public.profiles WHERE id = p_user_id;
    IF v_prize.reward_type = 'subscription_days' THEN
      v_until := v_until + make_interval(days => v_prize.reward_value);
    ELSE
      v_until := v_until + make_interval(months => v_prize.reward_value);
    END IF;
    UPDATE public.profiles SET subscription_valid_until = v_until WHERE id = p_user_id;
  END IF;

  INSERT INTO public.game_plays (user_id, game_type, coin_cost, prize_id, prize_name, reward_type, reward_value)
    VALUES (p_user_id, p_game_type, v_cost, v_prize.id, v_prize.name, v_prize.reward_type, v_prize.reward_value)
    RETURNING * INTO v_play;
  SELECT coin_balance INTO v_balance FROM public.profiles WHERE id = p_user_id;
  RETURN jsonb_build_object('play_id', v_play.id, 'coin_balance', v_balance,
    'prize', jsonb_build_object('name', v_prize.name, 'description', v_prize.description,
      'reward_type', v_prize.reward_type, 'reward_value', v_prize.reward_value));
END;
$$;

REVOKE ALL ON FUNCTION public.play_coin_game(UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.play_coin_game(UUID, TEXT, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.credit_coin_purchase(p_transaction_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tx public.transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_tx FROM public.transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_tx.id IS NULL OR v_tx.product_type <> 'coins' THEN RETURN false; END IF;
  IF v_tx.status IN ('paid', 'success', 'settlement') THEN RETURN true; END IF;
  UPDATE public.profiles SET coin_balance = coin_balance + COALESCE(v_tx.coin_quantity, 0) WHERE id = v_tx.user_id;
  UPDATE public.transactions SET status = 'paid', paid_at = COALESCE(paid_at, now()) WHERE id = v_tx.id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.credit_coin_purchase(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.credit_coin_purchase(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_lifetime_tryout_credit(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles
  SET lifetime_tryout_credits = lifetime_tryout_credits - 1
  WHERE id = p_user_id AND lifetime_tryout_credits > 0;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_lifetime_tryout_credit(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_lifetime_tryout_credit(UUID) TO service_role;
