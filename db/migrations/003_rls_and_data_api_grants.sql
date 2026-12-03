-- ============================================================================
-- MIGRATION 003: ROW LEVEL SECURITY & GRANTS FOR NEON DATA API (PRODUCTION)
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anonymous, authenticated;

-- Enable RLS on all application tables
ALTER TABLE public.viagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parceiros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_store_categories ENABLE ROW LEVEL SECURITY;

-- 1. AUTHENTICATED ROLE (Admin logged in via Neon Auth)
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.viagens,
    public.despesas,
    public.parceiros,
    public.cupons,
    public.pricing_routes,
    public.shopping_categories,
    public.shopping_stores,
    public.shopping_store_categories
TO authenticated;

DROP POLICY IF EXISTS "authenticated_all_viagens" ON public.viagens;
CREATE POLICY "authenticated_all_viagens" ON public.viagens
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_despesas" ON public.despesas;
CREATE POLICY "authenticated_all_despesas" ON public.despesas
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_parceiros" ON public.parceiros;
CREATE POLICY "authenticated_all_parceiros" ON public.parceiros
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_cupons" ON public.cupons;
CREATE POLICY "authenticated_all_cupons" ON public.cupons
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_pricing_routes" ON public.pricing_routes;
CREATE POLICY "authenticated_all_pricing_routes" ON public.pricing_routes
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_shopping_categories" ON public.shopping_categories;
CREATE POLICY "authenticated_all_shopping_categories" ON public.shopping_categories
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_shopping_stores" ON public.shopping_stores;
CREATE POLICY "authenticated_all_shopping_stores" ON public.shopping_stores
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_shopping_store_categories" ON public.shopping_store_categories;
CREATE POLICY "authenticated_all_shopping_store_categories" ON public.shopping_store_categories
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. ANONYMOUS ROLE (Public site visitors)
REVOKE ALL ON public.viagens, public.despesas, public.parceiros FROM anonymous;

GRANT SELECT ON
    public.pricing_routes,
    public.shopping_categories,
    public.shopping_stores,
    public.shopping_store_categories,
    public.cupons
TO anonymous;

-- Column-level grant on parceiros so `senha` is never readable by anonymous callers
GRANT SELECT (id, nome, slug, whatsapp, email, desconto, obs, cliques, cupom, "criadoEm", created_at)
    ON public.parceiros TO anonymous;
GRANT INSERT (id, nome, slug, whatsapp, email, desconto, obs, cliques)
    ON public.parceiros TO anonymous;

DROP POLICY IF EXISTS "anon_select_pricing_routes" ON public.pricing_routes;
CREATE POLICY "anon_select_pricing_routes" ON public.pricing_routes
    FOR SELECT TO anonymous USING (true);

DROP POLICY IF EXISTS "anon_select_shopping_categories" ON public.shopping_categories;
CREATE POLICY "anon_select_shopping_categories" ON public.shopping_categories
    FOR SELECT TO anonymous USING (true);

DROP POLICY IF EXISTS "anon_select_shopping_stores" ON public.shopping_stores;
CREATE POLICY "anon_select_shopping_stores" ON public.shopping_stores
    FOR SELECT TO anonymous USING (true);

DROP POLICY IF EXISTS "anon_select_shopping_store_categories" ON public.shopping_store_categories;
CREATE POLICY "anon_select_shopping_store_categories" ON public.shopping_store_categories
    FOR SELECT TO anonymous USING (true);

DROP POLICY IF EXISTS "anon_select_active_cupons" ON public.cupons;
CREATE POLICY "anon_select_active_cupons" ON public.cupons
    FOR SELECT TO anonymous USING (ativo = true);

DROP POLICY IF EXISTS "anon_select_parceiros" ON public.parceiros;
CREATE POLICY "anon_select_parceiros" ON public.parceiros
    FOR SELECT TO anonymous USING (true);

DROP POLICY IF EXISTS "anon_insert_parceiros" ON public.parceiros;
CREATE POLICY "anon_insert_parceiros" ON public.parceiros
    FOR INSERT TO anonymous WITH CHECK (true);

-- Safe RPC for referral link click counter
CREATE OR REPLACE FUNCTION public.increment_partner_click(p_id text DEFAULT NULL, p_slug text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_id IS NOT NULL AND p_id <> '' THEN
        UPDATE public.parceiros SET cliques = COALESCE(cliques, 0) + 1 WHERE id = p_id;
    ELSIF p_slug IS NOT NULL AND p_slug <> '' THEN
        UPDATE public.parceiros SET cliques = COALESCE(cliques, 0) + 1 WHERE slug = p_slug;
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_partner_click(text, text) TO anonymous, authenticated;
