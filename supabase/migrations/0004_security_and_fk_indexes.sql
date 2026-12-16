-- ============================================================================
-- HARTITUDEH TECH - AI VIDEO CREATION PLATFORM
-- Migration 0004: Move SECURITY DEFINER helpers to private schema & FK indexes
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = (SELECT auth.uid())
      AND role IN ('admin', 'super_admin')
      AND status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION private.is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_platform_admin() TO authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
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

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_auth_user();

-- Recreate RLS policies using private.is_platform_admin()
DROP POLICY IF EXISTS users_self_select ON users;
CREATE POLICY users_self_select ON users FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR private.is_platform_admin());

DROP POLICY IF EXISTS profiles_self_all ON profiles;
CREATE POLICY profiles_self_all ON profiles FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS subscriptions_self_select ON subscriptions;
CREATE POLICY subscriptions_self_select ON subscriptions FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS wallets_self_select ON credit_wallets;
CREATE POLICY wallets_self_select ON credit_wallets FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS credit_tx_self_select ON credit_transactions;
CREATE POLICY credit_tx_self_select ON credit_transactions FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS payments_self_select ON payments;
CREATE POLICY payments_self_select ON payments FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS brand_kits_owner_all ON brand_kits;
CREATE POLICY brand_kits_owner_all ON brand_kits FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS projects_owner_all ON projects;
CREATE POLICY projects_owner_all ON projects FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS scripts_owner_all ON scripts;
CREATE POLICY scripts_owner_all ON scripts FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS scenes_owner_all ON scenes;
CREATE POLICY scenes_owner_all ON scenes FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = scenes.project_id AND (p.user_id = (SELECT auth.uid()) OR private.is_platform_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = scenes.project_id AND (p.user_id = (SELECT auth.uid()) OR private.is_platform_admin())));

DROP POLICY IF EXISTS media_assets_owner_all ON media_assets;
CREATE POLICY media_assets_owner_all ON media_assets FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS jobs_owner_select ON generation_jobs;
CREATE POLICY jobs_owner_select ON generation_jobs FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS exports_owner_select ON exports;
CREATE POLICY exports_owner_select ON exports FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS notifications_owner_all ON notifications;
CREATE POLICY notifications_owner_all ON notifications FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_platform_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_platform_admin());

DROP POLICY IF EXISTS templates_public_read ON templates;
CREATE POLICY templates_public_read ON templates FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR private.is_platform_admin());

DROP POLICY IF EXISTS voices_public_or_owner ON voice_profiles;
CREATE POLICY voices_public_or_owner ON voice_profiles FOR SELECT TO authenticated
  USING ((owner_user_id IS NULL AND is_active = TRUE) OR owner_user_id = (SELECT auth.uid()) OR private.is_platform_admin());

DROP POLICY IF EXISTS providers_read ON ai_providers;
CREATE POLICY providers_read ON ai_providers FOR SELECT TO anon, authenticated
  USING (is_enabled = TRUE OR private.is_platform_admin());

DROP POLICY IF EXISTS models_read ON ai_models;
CREATE POLICY models_read ON ai_models FOR SELECT TO anon, authenticated
  USING (is_enabled = TRUE OR private.is_platform_admin());

DROP POLICY IF EXISTS admin_users_admin_only ON admin_users;
CREATE POLICY admin_users_admin_only ON admin_users FOR ALL TO authenticated
  USING (private.is_platform_admin())
  WITH CHECK (private.is_platform_admin());

DROP POLICY IF EXISTS audit_logs_admin_only ON audit_logs;
CREATE POLICY audit_logs_admin_only ON audit_logs FOR SELECT TO authenticated
  USING (private.is_platform_admin());

DROP FUNCTION IF EXISTS public.handle_new_auth_user();
DROP FUNCTION IF EXISTS public.is_platform_admin(UUID);

-- Covering indexes for foreign keys
CREATE INDEX IF NOT EXISTS idx_ai_models_provider_id ON ai_models(provider_id);
CREATE INDEX IF NOT EXISTS idx_brand_kits_user_id ON brand_kits(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_tx_wallet_id ON credit_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_exports_gen_job_id ON exports(generation_job_id);
CREATE INDEX IF NOT EXISTS idx_exports_media_asset_id ON exports(media_asset_id);
CREATE INDEX IF NOT EXISTS idx_exports_user_id ON exports(user_id);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_scene_id ON generation_jobs(scene_id);
CREATE INDEX IF NOT EXISTS idx_media_assets_project_id ON media_assets(project_id);
CREATE INDEX IF NOT EXISTS idx_projects_brand_kit_id ON projects(brand_kit_id);
CREATE INDEX IF NOT EXISTS idx_projects_template_id ON projects(template_id);
CREATE INDEX IF NOT EXISTS idx_scenes_audio_asset_id ON scenes(audio_asset_id);
CREATE INDEX IF NOT EXISTS idx_scenes_image_asset_id ON scenes(image_asset_id);
CREATE INDEX IF NOT EXISTS idx_scenes_video_asset_id ON scenes(video_asset_id);
CREATE INDEX IF NOT EXISTS idx_scenes_voice_profile_id ON scenes(voice_profile_id);
CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts(user_id);
CREATE INDEX IF NOT EXISTS idx_voice_profiles_owner_user_id ON voice_profiles(owner_user_id);
