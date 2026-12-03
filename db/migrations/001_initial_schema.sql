-- ============================================================================
-- ROTA CDE TRANSFER - LAKEBASE POSTGRES ON NEON (SCHEMA MIGRATION 001)
-- ============================================================================

-- 1. VIAGENS (Agendamentos & Histórico de Transfers)
CREATE TABLE IF NOT EXISTS public.viagens (
    id TEXT PRIMARY KEY,
    "googleEventId" TEXT,
    "nomeCliente" TEXT NOT NULL DEFAULT '',
    telefone TEXT DEFAULT '',
    "emailCliente" TEXT DEFAULT '',
    "tipoServico" TEXT DEFAULT '',
    "enderecoEmbarque" TEXT DEFAULT '',
    "enderecoDestino" TEXT DEFAULT '',
    data TEXT DEFAULT '',
    horario TEXT DEFAULT '',
    passageiros INTEGER DEFAULT 1 CHECK (passageiros >= 1 AND passageiros <= 20),
    malas INTEGER DEFAULT 0,
    valor NUMERIC(12, 2) DEFAULT 0,
    "formaPagamento" TEXT DEFAULT '',
    status TEXT DEFAULT 'Pendente',
    observacoes TEXT DEFAULT '',
    "parceiroSlug" TEXT,
    "comissaoValor" NUMERIC(12, 2),
    "comissaoStatus" TEXT DEFAULT 'Pendente',
    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_viagens_data ON public.viagens (data);
CREATE INDEX IF NOT EXISTS idx_viagens_parceiro_slug ON public.viagens ("parceiroSlug");
CREATE INDEX IF NOT EXISTS idx_viagens_status ON public.viagens (status);

-- 2. PARCEIROS (Programa de Indicações)
CREATE TABLE IF NOT EXISTS public.parceiros (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    whatsapp TEXT DEFAULT '',
    email TEXT DEFAULT '',
    desconto NUMERIC(5, 2) DEFAULT 5,
    senha TEXT DEFAULT '',
    obs TEXT DEFAULT '',
    cliques INTEGER DEFAULT 0,
    cupom TEXT DEFAULT '',
    "criadoEm" TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parceiros_slug ON public.parceiros (slug);

-- 3. CUPONS DE DESCONTO
CREATE TABLE IF NOT EXISTS public.cupons (
    id TEXT PRIMARY KEY,
    codigo TEXT NOT NULL UNIQUE,
    tipo TEXT NOT NULL DEFAULT 'porcentagem',
    valor NUMERIC(10, 2) NOT NULL DEFAULT 0,
    ativo BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cupons_codigo ON public.cupons (codigo);

-- 4. DESPESAS OPERACIONAIS (Financeiro)
CREATE TABLE IF NOT EXISTS public.despesas (
    id TEXT PRIMARY KEY,
    tipo TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL DEFAULT '',
    valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
    descricao TEXT DEFAULT '',
    forma_pagamento TEXT DEFAULT 'Pix',
    quilometragem NUMERIC(12, 2),
    litros NUMERIC(10, 2),
    observacao TEXT DEFAULT '',
    "criadoEm" TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_despesas_data ON public.despesas (data);

-- 5. TABELA DE PREÇOS (Rotas com 2 faixas: até 3 pass. e 4 a 6 pass.)
CREATE TABLE IF NOT EXISTS public.pricing_routes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price NUMERIC(10, 2) NOT NULL DEFAULT 0,
    price_above_3 NUMERIC(10, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'BRL',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. GUIA DE COMPRAS: CATEGORIAS DE LOJAS
CREATE TABLE IF NOT EXISTS public.shopping_categories (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    icon TEXT DEFAULT '🛍️',
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. GUIA DE COMPRAS: LOJAS EM CIUDAD DEL ESTE
CREATE TABLE IF NOT EXISTS public.shopping_stores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    short_description TEXT,
    description TEXT,
    address TEXT,
    city TEXT DEFAULT 'Ciudad del Este',
    neighborhood TEXT,
    latitude NUMERIC,
    longitude NUMERIC,
    phone TEXT,
    whatsapp TEXT,
    website TEXT,
    instagram TEXT,
    opening_hours TEXT,
    image_url TEXT,
    gallery JSONB DEFAULT '[]'::jsonb,
    active BOOLEAN DEFAULT true,
    featured BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. GUIA DE COMPRAS: RELACIONAMENTO LOJAS X CATEGORIAS
CREATE TABLE IF NOT EXISTS public.shopping_store_categories (
    store_id UUID REFERENCES public.shopping_stores(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.shopping_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (store_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_ssc_category_id ON public.shopping_store_categories (category_id);

-- ============================================================================
-- DADOS INICIAIS (IDEMPOTENTES — ON CONFLICT DO NOTHING)
-- ============================================================================

INSERT INTO public.pricing_routes (id, name, description, price, price_above_3, currency, sort_order) VALUES
('foz_cde', 'Foz Centro / Hotel / Airbnb ⇄ Ciudad del Este', 'Transfer privativo (ida ou volta)', 150, 240, 'BRL', 1),
('igu_cde', 'Aeroporto IGU ⇄ Ciudad del Este', 'Recepção no desembarque (ida ou volta)', 180, 290, 'BRL', 2),
('rod_cde', 'Rodoviária Foz ⇄ Ciudad del Este', 'Recepção na plataforma (ida ou volta)', 160, 260, 'BRL', 3),
('compras_4h', 'Compras no Paraguai (Até 4 Horas)', 'Ida, espera de 4h e retorno inclusos', 280, 450, 'BRL', 4),
('compras_6h', 'Compras no Paraguai (Até 6 Horas)', 'Ida, espera de 6h e retorno inclusos', 350, 560, 'BRL', 5),
('assuncao', 'Foz do Iguaçu ⇄ Assunção (Asunción)', 'Transfer longa distância (aprox. 6h de viagem)', 0, 0, 'BRL', 6),
('santa_rita', 'Foz do Iguaçu ⇄ Santa Rita', 'Transfer longa distância', 0, 0, 'BRL', 7),
('encarnacao', 'Foz do Iguaçu ⇄ Encarnação (Encarnación)', 'Transfer longa distância', 0, 0, 'BRL', 8),
('personalizado', 'Transfer Personalizado / Outras Rotas', 'Rotas especiais e destinos sob consulta', 0, 0, 'BRL', 9)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cupons (id, codigo, tipo, valor, ativo) VALUES
('c_1', 'ROTA10', 'porcentagem', 10, true),
('c_2', 'FOZVIP', 'fixo', 20, true),
('c_3', 'BEMVINDO', 'porcentagem', 10, true)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.shopping_categories (name, slug, description, icon) VALUES
('Eletrônicos', 'eletronicos', 'Celulares, câmeras, áudio e eletrodomésticos de última geração.', '📱'),
('Informática', 'informatica', 'Notebooks, componentes de hardware, monitores e periféricos.', '💻'),
('Games', 'games', 'Consoles, jogos, controles e acessórios para gamers.', '🎮'),
('Perfumes e Beleza', 'perfumes-e-beleza', 'Perfumes importados originais, maquiagens e cosméticos.', '💄'),
('Moda', 'moda', 'Roupas masculinas, femininas e infantis de marcas consagradas.', '👕'),
('Calçados', 'calcados', 'Tênis esportivos, sapatos sociais e casuais importados.', '👟'),
('Casa e Decoração', 'casa-e-decoracao', 'Utensílios domésticos, artigos de decoração e utilidades.', '🏠'),
('Bebidas', 'bebidas', 'Vinhos, whiskies, bebidas finas e destilados importados.', '🥃'),
('Loja de Departamento', 'loja-de-departamento', 'Lojas completas com múltiplos setores de compras.', '🛒'),
('Variedades', 'variedades', 'Brinquedos, presentes, malas e artigos diversos.', '📦'),
('Destaques', 'destaques', 'As lojas mais procuradas e recomendadas por visitantes.', '⭐')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.shopping_stores
(name, slug, short_description, description, address, neighborhood, latitude, longitude, phone, whatsapp, website, instagram, opening_hours, image_url, active, featured)
VALUES
(
    'Shopping China',
    'shopping-china',
    'A maior e mais premiada loja de departamentos da América Latina em Ciudad del Este.',
    'O Shopping China é referência mundial em compras no Paraguai. Localizado no 3º piso do Shopping Paris, oferece produtos 100% originais divididos em setores de eletrônicos, cosméticos, bebidas, moda, informática e utilidades.',
    'Av. Luis Maria Argaña, Shopping Paris - 3º Piso',
    'Centro',
    -25.5132,
    -54.6064,
    '+595 61 501 400',
    '+595 983 501 400',
    'https://www.shoppingchina.com.py',
    '@shoppingchinaparaguay',
    'Segunda a Domingo: 07:00 às 19:00',
    'https://100fronteiras.com/wp-content/uploads/2022/12/Fachada-Shopping-China-CDE-OFICIAL-e1672146116149.jpeg',
    true,
    true
),
(
    'Nissei',
    'nissei',
    'Especialista em tecnologia, celulares, câmeras e eletrônicos de ponta.',
    'A Nissei é uma das lojas mais tradicionais de Ciudad del Este, reconhecida pelo excelente atendimento, garantia e variedade em marcas renomadas como Apple, Samsung, Sony, Canon e Xiaomi.',
    'Av. Adrián Jara esquina Regimiento Piribebuy',
    'Centro',
    -25.5101,
    -54.6095,
    '+595 61 500 111',
    '+595 983 500 111',
    'https://nissei.com',
    '@nisseiparaguay',
    'Segunda a Sábado: 06:30 às 16:00 | Domingo: 08:00 às 16:00',
    'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=800&q=80',
    true,
    true
),
(
    'Cellshop Importados',
    'cellshop',
    'Ampla variedade de eletrônicos, perfumes, bebidas e artigos esportivos.',
    'Com vários andares dedicados ao consumo inteligente, a Cellshop traz o melhor da tecnologia, moda esportiva, suplementos, brinquedos e perfumes das marcas mais desejadas do mundo.',
    'Av. Carlos Antonio López esquina Monseñor Rodríguez',
    'Centro',
    -25.5104,
    -54.6107,
    '+595 61 501 000',
    '+595 983 600 000',
    'https://www.cellshop.com',
    '@cellshoppy',
    'Segunda a Sábado: 06:30 às 16:00 | Domingo: 08:00 às 14:00',
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80',
    true,
    true
),
(
    'Elegancia Perfumaria',
    'elegancia-perfumaria',
    'Referência em perfumes importados, maquiagem e cosméticos originais.',
    'A Elegancia Perfumaria oferece os últimos lançamentos em alta perfumaria internacional, tratamentos para a pele e maquiagens exclusivas com atestado de procedência original.',
    'Edifício Victoria, Av. Adrián Jara esquina Calle Abay',
    'Centro',
    -25.5110,
    -54.6115,
    '+595 61 512 345',
    '+595 983 512 345',
    'https://eleganciaparaguay.com',
    '@eleganciaperfumaria',
    'Segunda a Sábado: 07:00 às 15:30',
    'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
    true,
    false
),
(
    'S.A. Shop',
    'sa-shop',
    'Loja com departamento completo de roupas, calçados e maquiagens.',
    'Localizada estrategicamente no Shopping Galeria e com filial no Shopping Paris, a SA Shop combina moda de marcas internacionais com promoções diárias imbatíveis.',
    'Av. Monseñor Rodríguez, Shopping Galeria',
    'Centro',
    -25.5112,
    -54.6085,
    '+595 61 500 999',
    '+595 983 500 999',
    'https://sashop.com.py',
    '@sashopparaguay',
    'Segunda a Sábado: 07:00 às 16:00',
    'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=800&q=80',
    true,
    false
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.shopping_store_categories (store_id, category_id)
SELECT s.id, c.id
FROM public.shopping_stores s, public.shopping_categories c
WHERE (s.slug = 'shopping-china' AND c.slug IN ('loja-de-departamento', 'eletronicos', 'perfumes-e-beleza', 'destaques'))
   OR (s.slug = 'nissei' AND c.slug IN ('eletronicos', 'informatica', 'games', 'destaques'))
   OR (s.slug = 'cellshop' AND c.slug IN ('loja-de-departamento', 'eletronicos', 'bebidas', 'destaques'))
   OR (s.slug = 'elegancia-perfumaria' AND c.slug IN ('perfumes-e-beleza'))
   OR (s.slug = 'sa-shop' AND c.slug IN ('moda', 'calcados', 'variedades'))
ON CONFLICT DO NOTHING;
