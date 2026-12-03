-- ============================================================================
-- MIGRATION 002: ALIGN SCHEMA WITH SUPABASE BACKUP COLUMNS
-- ============================================================================

-- Add parceiro_slug column present in Supabase cupons table
ALTER TABLE public.cupons
    ADD COLUMN IF NOT EXISTS parceiro_slug TEXT;

-- Relax viagens.passageiros to TEXT to preserve all historical Supabase values losslessly
ALTER TABLE public.viagens
    DROP CONSTRAINT IF EXISTS viagens_passageiros_check;

ALTER TABLE public.viagens
    ALTER COLUMN passageiros TYPE TEXT USING passageiros::TEXT;
