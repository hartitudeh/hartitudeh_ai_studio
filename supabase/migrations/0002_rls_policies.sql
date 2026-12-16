-- ============================================================================
-- HARTITUDEH TECH - AI VIDEO CREATION PLATFORM
-- Migration 0002: Row Level Security (RLS) Policies & Auth Provisioning Trigger
-- ============================================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE brand_kits ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper to check admin privileges safely
CREATE OR REPLACE FUNCTION is_platform_admin(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = uid AND role IN ('admin', 'super_admin') AND status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION is_platform_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_platform_admin(UUID) TO authenticated;

-- Auto-provision public.users, profiles, credit_wallets, and subscriptions on Supabase Auth signup
CREATE OR REPLACE FUNCTION handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_full_name TEXT;
  v_country TEXT;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1));
  v_country := COALESCE(NEW.raw_user_meta_data ->> 'country', 'NG');

  INSERT INTO public.users (id, email, email_verified)
  VALUES (NEW.id, LOWER(NEW.email), (NEW.email_confirmed_at IS NOT NULL))
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      email_verified = EXCLUDED.email_verified;

  INSERT INTO public.profiles (user_id, full_name, display_name, country)
  VALUES (NEW.id, v_full_name, v_full_name, v_country)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.credit_wallets (user_id, balance, reserved_balance)
  VALUES (NEW.id, 50, 0)
  ON CONFLICT (user_id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = NEW.id) THEN
    INSERT INTO public.subscriptions (user_id, plan_tier, status, monthly_price_ngn, monthly_credits)
    VALUES (NEW.id, 'free', 'active', 0, 50);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_auth_user();

-- Users & Profiles
CREATE POLICY users_self_select ON users
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY profiles_self_all ON profiles
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

-- Subscriptions, Credits & Payments (read-only for owner; mutated via backend)
CREATE POLICY subscriptions_self_select ON subscriptions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY wallets_self_select ON credit_wallets
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY credit_tx_self_select ON credit_transactions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY payments_self_select ON payments
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

-- User Creative Workspaces (strict per-user tenant isolation)
CREATE POLICY brand_kits_owner_all ON brand_kits
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY projects_owner_all ON projects
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY scripts_owner_all ON scripts
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY scenes_owner_all ON scenes
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = scenes.project_id
        AND (p.user_id = (SELECT auth.uid()) OR is_platform_admin((SELECT auth.uid())))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = scenes.project_id
        AND (p.user_id = (SELECT auth.uid()) OR is_platform_admin((SELECT auth.uid())))
    )
  );

CREATE POLICY media_assets_owner_all ON media_assets
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY jobs_owner_select ON generation_jobs
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY exports_owner_select ON exports
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY notifications_owner_all ON notifications
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())))
  WITH CHECK ((SELECT auth.uid()) = user_id OR is_platform_admin((SELECT auth.uid())));

-- Public catalog / shared voices
CREATE POLICY templates_public_read ON templates
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY voices_public_or_owner ON voice_profiles
  FOR SELECT TO authenticated
  USING (
    (owner_user_id IS NULL AND is_active = TRUE)
    OR owner_user_id = (SELECT auth.uid())
    OR is_platform_admin((SELECT auth.uid()))
  );

CREATE POLICY providers_read ON ai_providers
  FOR SELECT TO anon, authenticated
  USING (is_enabled = TRUE OR is_platform_admin((SELECT auth.uid())));

CREATE POLICY models_read ON ai_models
  FOR SELECT TO anon, authenticated
  USING (is_enabled = TRUE OR is_platform_admin((SELECT auth.uid())));

-- Admin-only tables
CREATE POLICY admin_users_admin_only ON admin_users
  FOR ALL TO authenticated
  USING (is_platform_admin((SELECT auth.uid())))
  WITH CHECK (is_platform_admin((SELECT auth.uid())));

CREATE POLICY audit_logs_admin_only ON audit_logs
  FOR SELECT TO authenticated
  USING (is_platform_admin((SELECT auth.uid())));
