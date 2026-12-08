/* ==========================================================================
   ROTA CDE TRANSFER - JAVASCRIPT LOGIC
   Dynamic Pricing, Admin Panel, Form Validation & WhatsApp Integration
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

    // --- State & Default Data ---
    const DEFAULT_PHONE = "595973953874";
    const DEFAULT_PRICES = [
        { id: "foz_cde",    name: "Foz Centro / Hotel / Airbnb ⇄ Ciudad del Este", desc: "Transfer privativo (ida ou volta)",          price: 150, priceAbove3: 240 },
        { id: "igu_cde",    name: "Aeroporto IGU ⇄ Ciudad del Este",                desc: "Recepção no desembarque (ida ou volta)",    price: 180, priceAbove3: 290 },
        { id: "rod_cde",    name: "Rodoviária Foz ⇄ Ciudad del Este",              desc: "Recepção na plataforma (ida ou volta)",      price: 160, priceAbove3: 260 },
        { id: "compras_4h", name: "Compras no Paraguai (Até 4 Horas)",             desc: "Ida, espera de 4h e retorno inclusos",       price: 280, priceAbove3: 450 },
        { id: "compras_6h", name: "Compras no Paraguai (Até 6 Horas)",             desc: "Ida, espera de 6h e retorno inclusos",       price: 350, priceAbove3: 560 },
        { id: "assuncao",   name: "Foz do Iguaçu ⇄ Assunção (Asunción)",          desc: "Transfer longa distância (aprox. 6h de viagem)", price: 0, priceAbove3: 0 },
        { id: "santa_rita", name: "Foz do Iguaçu ⇄ Santa Rita",                   desc: "Transfer longa distância",                   price: 0, priceAbove3: 0 },
        { id: "encarnacao", name: "Foz do Iguaçu ⇄ Encarnação (Encarnación)",    desc: "Transfer longa distância",                   price: 0, priceAbove3: 0 },
        { id: "personalizado", name: "Transfer Personalizado / Outras Rotas",      desc: "Rotas especiais e destinos sob consulta",    price: 0, priceAbove3: 0 }
    ];

    let currentPhone = localStorage.getItem('rota_cde_phone') || DEFAULT_PHONE;
    let prices = [];

    // Load prices from LocalStorage or use defaults
    try {
        const storedPrices = localStorage.getItem('rota_cde_prices');
        if (storedPrices) {
            const parsed = JSON.parse(storedPrices);
            // Sync in case we added new price items in code or IDs changed
            const storedIds = parsed.map(p => p.id).join(',');
            const defaultIds = DEFAULT_PRICES.map(p => p.id).join(',');
            if (storedIds !== defaultIds) {
                prices = DEFAULT_PRICES.map(p => ({ ...p }));
                localStorage.setItem('rota_cde_prices', JSON.stringify(prices));
            } else {
                let migrated = false;
                prices = parsed.map((p, idx) => {
                    if (typeof p.priceAbove3 !== 'number' || Number.isNaN(p.priceAbove3)) {
                        migrated = true;
                        const def = DEFAULT_PRICES[idx];
                        const fallbackAbove3 = def ? def.priceAbove3 : (p.price > 0 ? Math.round(p.price * 1.6) : 0);
                        return { ...p, priceAbove3: fallbackAbove3 };
                    }
                    return p;
                });
                if (migrated) {
                    localStorage.setItem('rota_cde_prices', JSON.stringify(prices));
                }
            }
        } else {
            prices = DEFAULT_PRICES.map(p => ({ ...p }));
            localStorage.setItem('rota_cde_prices', JSON.stringify(prices));
        }
    } catch (e) {
        prices = DEFAULT_PRICES.map(p => ({ ...p }));
    }

    // --- UI Selectors ---
    const header = document.querySelector('.header');
    const menuToggle = document.getElementById('menuToggle');
    const navMenu = document.getElementById('navMenu');
    const quoteForm = document.getElementById('quoteForm');
    const quoteResult = document.getElementById('quoteResult');
    const resultPrice = document.getElementById('resultPrice');
    const btnContinueWhatsApp = document.getElementById('btnContinueWhatsApp');
    const pricingTableBody = document.getElementById('pricingTableBody');
    const whatsappFloatingBtn = document.getElementById('whatsappFloatingBtn');
    const langSelector = document.getElementById('langSelector');
    
    // Admin Selectors
    const adminTrigger = document.getElementById('adminTrigger');
    const adminModal = document.getElementById('adminModal');
    const adminModalClose = document.getElementById('adminModalClose');
    const adminAuthSection = document.getElementById('adminAuthSection');
    const adminEditSection = document.getElementById('adminEditSection');
    const adminEmailInput = document.getElementById('adminEmail');
    const adminPasswordInput = document.getElementById('adminPassword');
    const btnAdminAuth = document.getElementById('btnAdminAuth');
    const authErrorMsg = document.getElementById('authErrorMsg');
    const adminInputsContainer = document.getElementById('adminInputsContainer');
    const adminPhoneInput = document.getElementById('adminPhone');
    const adminPriceForm = document.getElementById('adminPriceForm');
    const btnAdminCancel = document.getElementById('btnAdminCancel');

    // --- Translations Map ---
    const TRANSLATIONS = {
        pt: {
            nav_servicos: "Serviços",
            nav_como_funciona: "Como Funciona",
            nav_diferenciais: "Diferenciais",
            nav_precos: "Preços",
            nav_faq: "Dúvidas",
            nav_admin: "Painel Administrativo",
            header_wa: "Falar no WhatsApp",
            hero_badge: "Sua conexão premium Brasil ⇄ Paraguai",
            hero_title: "Transfer Privativo entre Foz do Iguaçu e Ciudad del Este",
            hero_subtitle: "Compras, Aeroporto, Rodoviária e Airbnbs com conforto, segurança e atendimento personalizado.",
            hero_btn_quote: "Solicitar Orçamento",
            hero_btn_wa: "Falar no WhatsApp",
            quote_title: "Cotação Rápida",
            quote_desc: "Calcule agora o valor estimado do seu transfer.",
            label_origem: "Origem",
            opt_select_origem: "Selecione a origem",
            opt_foz_centro: "Foz do Iguaçu (Centro)",
            opt_hotel_foz: "Hotel / Airbnb em Foz",
            opt_aeroporto_foz: "Aeroporto de Foz (IGU)",
            opt_rodoviaria_foz: "Rodoviária de Foz do Iguaçu",
            opt_cde: "Ciudad del Este",
            opt_hotel_cde: "Hotel / Airbnb em Ciudad del Este",
            opt_assuncao: "Assunção (Asunción)",
            opt_santa_rita: "Santa Rita",
            opt_encarnacao: "Encarnação (Encarnación)",
            opt_outro: "Outro local (Personalizado)",
            label_destino: "Destino",
            opt_select_destino: "Selecione o destino",
            opt_compras_6h: "Compras Paraguai — até 6 horas",
            opt_compras_4h: "Compras Paraguai — até 4 horas",
            label_data: "Data",
            label_passageiros: "Passageiros",
            label_malas: "Malas",
            btn_calculate: "Calcular Valor",
            result_label: "Valor Estimado:",
            result_note: "Valor aproximado. Consulte nossa equipe pelo WhatsApp para receber uma cotação personalizada.",
            btn_whatsapp_submit: "Confirmar e Reservar no WhatsApp",
            services_tagline: "Nossas Rotas & Serviços",
            services_title: "Soluções de Transporte Sob Medida",
            services_desc: "Conectando o Brasil e o Paraguai com a comodidade e agilidade que você merece.",
            srv1_title: "Compras em Ciudad del Este",
            srv1_desc: "Vá fazer suas compras com tranquilidade. Levamos você aos principais shoppings e buscamos com segurança, sem preocupações com estacionamento ou trânsito da fronteira.",
            srv2_title: "Aeroporto IGU → Ciudad del Este",
            srv2_desc: "Chegando pelo Aeroporto Internacional de Foz do Iguaçu? Nosso motorista estará aguardando no desembarque para te levar direto ao seu destino no Paraguai.",
            srv3_title: "Rodoviária de Foz → Ciudad del Este",
            srv3_desc: "Transfer prático a partir do terminal rodoviário de Foz do Iguaçu. Pontualidade garantida para que você não perca tempo na sua viagem.",
            srv4_title: "Hotéis → Ciudad del Este",
            srv4_desc: "Buscamos você na porta do seu hotel em Foz do Iguaçu e realizamos o transfer de ida e volta para hotéis ou pontos comerciais de Ciudad del Este.",
            srv5_title: "Transfer para Airbnbs",
            srv5_desc: "Alugou uma casa ou apartamento por temporada? Oferecemos um serviço especializado de transfer para buscar você e seus acompanhantes com todas as bagagens, deixando vocês na porta do seu Airbnb com tranquilidade.",
            srv6_title: "Transporte Executivo",
            srv6_desc: "Veículo confortável com ar condicionado e motorista discreto para viagens de negócios, eventos corporativos ou turismo executivo.",
            btn_learn_more: "Saiba mais →",
            how_tagline: "Passo a Passo",
            how_title: "Como Funciona Nosso Serviço?",
            how_desc: "Um processo simples, rápido e transparente do início ao fim.",
            step1_title: "Solicite seu orçamento",
            step1_desc: "Utilize nosso simulador rápido ou nos chame diretamente para preencher os dados do seu trajeto.",
            step2_title: "Receba o valor",
            step2_desc: "Veja instantaneamente a estimativa de tarifa calculada de forma justa e transparente.",
            step3_title: "Confirme via WhatsApp",
            step3_desc: "Seus dados são enviados prontos. Um consultor confirma seu agendamento e tira dúvidas em segundos.",
            step4_title: "Embarque com Segurança",
            step4_desc: "O motorista local credenciado aguarda você no local e horário combinados, com total pontualidade.",
            diff_tagline: "Por Que Nos Escolher?",
            diff_title: "Diferenciais que Garantem sua Paz de Espírito",
            diff_desc: "Focamos na máxima qualidade de atendimento e segurança na travessia da ponte internacional.",
            diff1_title: "Preço Fixo",
            diff1_desc: "Sem surpresas desagradáveis na hora de pagar. A tarifa combinada inclui todas as taxas de aduana e fronteira.",
            diff2_title: "Atendimento Rápido",
            diff2_desc: "Suporte ágil 100% humanizado via WhatsApp para agendar, reagendar ou tirar dúvidas a qualquer hora.",
            diff3_title: "Porta-Malas Flexível",
            diff3_desc: "Contamos com bancos rebatíveis que liberam o espaço máximo para malas e compras em viagens de até 5 passageiros. Para grupos de 6 pessoas, priorizamos o conforto dos assentos a bordo.",
            diff4_title: "Veículos Confortáveis",
            diff4_desc: "Frota moderna com ar-condicionado potente, assentos limpos e higienizados para uma viagem agradável.",
            diff5_title: "Suporte Bilíngue",
            diff5_desc: "Atendimento completo em Português e Espanhol para facilitar a comunicação e trâmites na aduana.",
            diff6_title: "Motorista Local Experiente",
            diff6_desc: "Profissional que conhece perfeitamente as melhores rotas, horários de trânsito e atalhos na região da Ponte da Amizade.",
            diff7_title: "Segurança e Pontualidade",
            diff7_desc: "Compromisso rígido com seus horários de voo ou compromissos. Condução segura, defensiva e responsável.",
            pricing_tagline: "Tabela de Preços",
            pricing_title: "Valores de Referência",
            pricing_intro: "Tarifas estimadas para transfer privativo (veículo exclusivo). Os valores podem ser atualizados a qualquer momento.",
            th_route: "Origem / Destino",
            th_details: "Serviço / Detalhes",
            th_val: "Valor Estimado",
            th_val_up_to_3: "Até 3 Pass.",
            th_val_above_3: "4 a 6 Pass.",
            th_action: "Ação",
            pricing_footer_text: "💡 Precisa de outra rota? Solicite um orçamento personalizado no simulador do topo ou converse conosco diretamente.",
            testimonials_tagline: "Depoimentos",
            testimonials_title: "O Que Nossos Clientes Dizem",
            testimonials_desc: "A satisfação e segurança de quem já viajou conosco na fronteira.",
            test1_text: "\"Excelente serviço! O motorista estava nos aguardando no aeroporto IGU com uma plaquinha. Carro super limpo, com ar-condicionado maravilhoso. Nos levou direto para o hotel em Ciudad del Este e deu ótimas dicas de compras. Recomendo muito!\"",
            test1_user_role: "Turista de São Paulo / SP",
            test2_text: "\"Contratei para fazer minha mudança de Foz para o Paraguai, pois passei em medicina. Fiquei preocupada com a quantidade de malas, mas o veículo era super amplo e o motorista ajudou com tudo, inclusive nos trâmites da aduana. Muito atencioso!\"",
            test2_user_role: "Estudante de Medicina em CDE",
            test3_text: "\"Utilizo sempre que vou fazer compras de eletrônicos no Paraguai. Deixo meu carro no hotel em Foz e vou com a Rota CDE. Preço justo, motorista educado e nos busca exatamente no local combinado na hora do retorno. Agilidade nota 10.\"",
            test3_user_role: "Comerciante de Curitiba / PR",
            faq_tagline: "Dúvidas Frequentes",
            faq_title: "Perguntas Frequentes",
            faq_desc: "Tire suas dúvidas rápidas sobre a travessia e nossos serviços de transfer.",
            faq1_q: "Posso levar malas?",
            faq1_a: "Sim, com certeza! Nossos veículos possuem porta-malas amplos e adequados para acomodar malas e caixas de compras de forma segura. Certifique-se apenas de preencher a quantidade de malas no formulário de cotação para que enviemos o veículo ideal para você.",
            faq2_q: "Posso fazer compras e retornar no mesmo dia?",
            faq2_a: "Sim! Temos o serviço de \"Compras no Paraguai\" com franquia de até 6 horas. O motorista leva você, aguarda ou combina um ponto de encontro e traz de volta com segurança para o seu hotel em Foz do Iguaçu no mesmo dia.",
            faq3_q: "Aceitam reais e guaranis?",
            faq3_a: "Sim, aceitamos pagamento em Reais (BRL), Pix, Dólares (USD) e Guaranis (PYG). A cotação da moeda estrangeira é feita no dia da viagem com base no câmbio local de turismo.",
            faq4_q: "Atendem aos finais de semana?",
            faq4_a: "Sim, atendemos todos os dias da semana, incluindo sábados, domingos e feriados. Recomendamos apenas reservar com antecedência para garantir a disponibilidade de veículos nos dias de maior movimento na fronteira.",
            faq5_q: "Fazem transporte para quem está se mudando para o Paraguai?",
            faq5_a: "Sim. Temos ampla experiência no transporte de estudantes e profissionais que estão se mudando para o Paraguai (Ciudad del Este, Presidente Franco, Hernandarias). Ajudamos no deslocamento de malas grandes e caixas e orientamos quanto aos documentos exigidos na aduana.",
            cta_title: "Reserve seu transfer agora",
            cta_subtitle: "Atendimento rápido, cotação sem compromisso e confirmação imediata pelo WhatsApp.",
            btn_cta_whatsapp: "Falar com Atendente no WhatsApp",
            footer_slogan: "\"Sua conexão entre Foz e Ciudad del Este.\"",
            footer_nav_title: "Navegação",
            footer_contact_title: "Contato e Reservas",
            footer_contact_loc: "📍 Atendimento em Foz do Iguaçu / PR e Ciudad del Este / PY",
            footer_contact_email: "✉️ Email: contato@rotacdetransfer.com.br",
            footer_rights: "© 2026 Rota CDE Transfer. Todos os direitos reservados.",
            footer_dev: "Site feito por <a href=\"https://gdsdesign.site/\" target=\"_blank\">GDS Design</a>",
            btn_reserve: "Reservar",
            val_sob_consulta: "Sob Consulta"
        },
        es: {
            nav_servicos: "Servicios",
            nav_como_funciona: "Cómo Funciona",
            nav_diferenciais: "Diferenciales",
            nav_precos: "Precios",
            nav_faq: "Dudas",
            nav_admin: "Panel Administrativo",
            header_wa: "Hablar por WhatsApp",
            hero_badge: "Su conexión premium Brasil ⇄ Paraguay",
            hero_title: "Transfer Privado entre Foz de Iguazú y Ciudad del Este",
            hero_subtitle: "Compras, Aeropuerto, Terminal y Airbnbs con comodidad, seguridad y atención personalizada.",
            hero_btn_quote: "Solicitar Presupuesto",
            hero_btn_wa: "Hablar por WhatsApp",
            quote_title: "Cotización Rápida",
            quote_desc: "Calcule ahora el valor estimado de su transfer.",
            label_origem: "Origen",
            opt_select_origem: "Seleccione el origen",
            opt_foz_centro: "Foz de Iguazú (Centro)",
            opt_hotel_foz: "Hotel / Airbnb en Foz",
            opt_aeroporto_foz: "Aeropuerto de Foz (IGU)",
            opt_rodoviaria_foz: "Terminal de Foz de Iguazú",
            opt_cde: "Ciudad del Este",
            opt_hotel_cde: "Hotel / Airbnb en Ciudad del Este",
            opt_assuncao: "Asunción",
            opt_santa_rita: "Santa Rita",
            opt_encarnacao: "Encarnación",
            opt_outro: "Otro lugar (Personalizado)",
            label_destino: "Destino",
            opt_select_destino: "Seleccione el destino",
            opt_compras_6h: "Compras Paraguay — hasta 6 horas",
            opt_compras_4h: "Compras Paraguay — hasta 4 horas",
            label_data: "Fecha",
            label_passageiros: "Pasajeros",
            label_malas: "Maletas",
            btn_calculate: "Calcular Valor",
            result_label: "Valor Estimado:",
            result_note: "Valor aproximado. Consulte con nuestro equipo por WhatsApp para obtener una cotización personalizada.",
            btn_whatsapp_submit: "Confirmar y Reservar en WhatsApp",
            services_tagline: "Nuestras Rutas y Servicios",
            services_title: "Soluciones de Transporte a Medida",
            services_desc: "Conectando Brasil y Paraguay con la comodidad y rapidez que usted se merece.",
            srv1_title: "Compras en Ciudad del Este",
            srv1_desc: "Vaya de compras con total tranquilidad. Lo llevamos a los principales centros comerciales y lo buscamos de manera segura, sin preocuparse por estacionamiento o el tráfico de la frontera.",
            srv2_title: "Aeropuerto IGU → Ciudad del Este",
            srv2_desc: "¿Llega por el Aeropuerto Internacional de Foz de Iguazú? Nuestro conductor lo estará esperando en la salida para llevarlo directo a su destino en Paraguay.",
            srv3_title: "Terminal de Foz → Ciudad del Este",
            srv3_desc: "Transfer práctico desde la terminal de ómnibus de Foz de Iguazú. Puntualidad garantizada para que no pierda tiempo en su viaje.",
            srv4_title: "Hoteles → Ciudad del Este",
            srv4_desc: "Lo buscamos en la puerta de su hotel en Foz de Iguazú y realizamos el traslado de ida y vuelta a hoteles o puntos comerciales de Ciudad del Este.",
            srv5_title: "Transfer para Airbnbs",
            srv5_desc: "¿Alquiló una casa o apartamento por temporada? Ofrecemos un servicio especializado de transfer para buscarlo a usted y a sus acompañantes con todo el equipaje, dejándolos en la puerta de su Airbnb con total tranquilidad.",
            srv6_title: "Transporte Ejecutivo",
            srv6_desc: "Vehículo confortable con aire acondicionado y chofer discreto para viajes de negocios, eventos corporativos o turismo ejecutivo.",
            btn_learn_more: "Saber más →",
            how_tagline: "Paso a Paso",
            how_title: "¿Cómo Funciona Nuestro Servicio?",
            how_desc: "Un proceso simple, rápido y transparente de principio a fin.",
            step1_title: "Solicite su presupuesto",
            step1_desc: "Utilice nuestro simulador rápido o llámenos directamente para completar los datos de su trayecto.",
            step2_title: "Reciba el valor",
            step2_desc: "Vea instantáneamente la estimación de la tarifa calculada de forma justa y transparente.",
            step3_title: "Confirme por WhatsApp",
            step3_desc: "Sus datos se envían listos. Un asesor confirma su reserva y aclara sus dudas en segundos.",
            step4_title: "Viaje con Seguridad",
            step4_desc: "El conductor local autorizado lo espera en el lugar y horario acordados, con total puntualidad.",
            diff_tagline: "¿Por Qué Elegirnos?",
            diff_title: "Diferenciales que Garantizan su Tranquilidad",
            diff_desc: "Nos enfocamos en la máxima calidad de servicio y seguridad en el cruce del puente internacional.",
            diff1_title: "Precio Fijo",
            diff1_desc: "Sin sorpresas desagradables al pagar. La tarifa acordada incluye todas las tasas de aduana y frontera.",
            diff2_title: "Atención Rápida",
            diff2_desc: "Soporte rápido 100% humanizado a través de WhatsApp para reservar, reprogramar o aclarar dudas en cualquier momento.",
            diff3_title: "Equipaje Flexible",
            diff3_desc: "Contamos con asientos abatibles que liberan el máximo espacio para maletas y compras en viajes de hasta 5 pasajeros. Para grupos de 6 personas, priorizamos la comodidad de los asientos a bordo.",
            diff4_title: "Vehículos Cómodos",
            diff4_desc: "Flota moderna con potente aire acondicionado, asientos limpos e higienizados para un viaje placentero.",
            diff5_title: "Soporte Bilingüe",
            diff5_desc: "Atención completa en Portugués y Español para facilitar la comunicación y los trámites en la aduana.",
            diff6_title: "Conductor Local Experto",
            diff6_desc: "Profesional que conoce perfectamente las mejores rutas, horarios de tráfico y atajos en la región del Puente de la Amistad.",
            diff7_title: "Seguridad y Puntualidad",
            diff7_desc: "Compromiso estricto con sus horarios de vuelo o citas. Conducción segura, defensiva y responsable.",
            pricing_tagline: "Tabla de Precios",
            pricing_title: "Valores de Referencia",
            pricing_intro: "Tarifas estimadas para transfer privado (vehículo exclusivo). Los valores pueden actualizarse en cualquier momento.",
            th_route: "Origen / Destino",
            th_details: "Servicio / Detalles",
            th_val: "Valor Estimado",
            th_val_up_to_3: "Hasta 3 Pas.",
            th_val_above_3: "4 a 6 Pas.",
            th_action: "Acción",
            pricing_footer_text: "💡 ¿Necesita otra ruta? Solicite un presupuesto personalizado en el simulador de arriba o hable directamente con nosotros.",
            testimonials_tagline: "Testimonios",
            testimonials_title: "Lo Que Dicen Nuestros Clientes",
            testimonials_desc: "La satisfacción y seguridad de quienes ya viajaron con nosotros en la frontera.",
            test1_text: "\"¡Excelente servicio! El conductor nos estaba esperando en el aeropuerto IGU con un cartel. Auto súper limpio, con aire acondicionado maravilloso. Nos llevó directo al hotel en Ciudad del Este y nos dio excelentes consejos de compra. ¡Lo recomiendo mucho!\"",
            test1_user_role: "Turista de São Paulo / SP",
            test2_text: "\"Lo contraté para hacer mi mudanza de Foz a Paraguay, ya que entré a estudiar medicina. Estaba preocupada por la cantidad de maletas, pero el vehículo era súper espacioso y el conductor ayudó con todo, incluso con los trámites de aduana. ¡Muy atento!\"",
            test2_user_role: "Estudiante de Medicina en CDE",
            test3_text: "\"Lo uso cada vez que voy a comprar productos electrónicos en Paraguay. Dejo mi auto en el hotel en Foz y voy con Rota CDE. Precio justo, conductor educado y nos busca exactamente en el lugar acordado al regresar. Agilidad de 10.\"",
            test3_user_role: "Comerciante de Curitiba / PR",
            faq_tagline: "Preguntas Frecuentes",
            faq_title: "Preguntas Frecuentes",
            faq_desc: "Aclare sus dudas rápidas sobre el cruce y nuestros servicios de traslado.",
            faq1_q: "¿Puedo llevar equipaje?",
            faq1_a: "¡Sí, por supuesto! Nuestros vehículos tienen maleteros amplios y adecuados para acomodar equipaje y cajas de compras de forma segura. Asegúrese de indicar la cantidad de maletas en el formulario de cotización para que le enviemos el vehículo ideal.",
            faq2_q: "¿Puedo comprar y regresar el mismo día?",
            faq2_a: "¡Sí! Contamos con el servicio de \"Compras en Paraguay\" con un tiempo de espera de hasta 6 horas. El conductor lo lleva, espera o coordina un punto de encuentro y lo trae de regreso con seguridad a su hotel en Foz de Iguazú el mismo día.",
            faq3_q: "¿Aceptan reales y guaraníes?",
            faq3_a: "Sí, aceptamos pagos en Reais (BRL), Pix, Dólares (USD) y Guaraníes (PYG). La cotización de la moneda extranjera se calcula el día del viaje con base en el tipo de cambio turístico local.",
            faq4_q: "¿Atienden los fines de semana?",
            faq4_a: "Sí, atendemos todos los días de la semana, incluidos sábados, domingos y feriados. Recomendamos reservar con anticipación para garantizar la disponibilidad del vehículo en los días de mayor movimiento en la frontera.",
            faq5_q: "¿Realizan transporte para quienes se mudan a Paraguay?",
            faq5_a: "Sí. Tenemos amplia experiencia en el traslado de estudiantes y profesionales que se mudan a Paraguay (Ciudad del Este, Presidente Franco, Hernandarias). Ayudamos con el traslado de maletas grandes y cajas y orientamos sobre los documentos requeridos en la aduana.",
            cta_title: "Reserve su transfer ahora",
            cta_subtitle: "Atención rápida, cotización sin compromiso y confirmación inmediata por WhatsApp.",
            btn_cta_whatsapp: "Hablar con un Agente por WhatsApp",
            footer_slogan: "\"Su conexión entre Foz y Ciudad del Este.\"",
            footer_nav_title: "Navegación",
            footer_contact_title: "Contacto y Reservas",
            footer_contact_loc: "📍 Atención en Foz de Iguazú / PR y Ciudad del Este / PY",
            footer_contact_email: "✉️ Correo: contato@rotacdetransfer.com.br",
            footer_rights: "© 2026 Rota CDE Transfer. Todos los derechos reservados.",
            footer_dev: "Sitio hecho por <a href=\"https://gdsdesign.site/\" target=\"_blank\">GDS Design</a>",
            btn_reserve: "Reservar",
            val_sob_consulta: "Bajo Consulta"
        },
        en: {
            nav_servicos: "Services",
            nav_como_funciona: "How It Works",
            nav_diferenciais: "Differentiators",
            nav_precos: "Prices",
            nav_faq: "FAQ",
            nav_admin: "Admin Panel",
            header_wa: "Talk on WhatsApp",
            hero_badge: "Your premium connection Brazil ⇄ Paraguay",
            hero_title: "Private Transfer between Foz do Iguaçu and Ciudad del Este",
            hero_subtitle: "Shopping, Airport, Bus Station, and Airbnbs with comfort, safety, and personalized service.",
            hero_btn_quote: "Request a Quote",
            hero_btn_wa: "Talk on WhatsApp",
            quote_title: "Quick Quote",
            quote_desc: "Calculate the estimated value of your transfer now.",
            label_origem: "Origin",
            opt_select_origem: "Select origin",
            opt_foz_centro: "Foz do Iguaçu (Downtown)",
            opt_hotel_foz: "Hotel / Airbnb in Foz",
            opt_aeroporto_foz: "Foz Airport (IGU)",
            opt_rodoviaria_foz: "Foz do Iguaçu Bus Station",
            opt_cde: "Ciudad del Este",
            opt_hotel_cde: "Hotel / Airbnb in Ciudad del Este",
            opt_assuncao: "Asunción",
            opt_santa_rita: "Santa Rita",
            opt_encarnacao: "Encarnación",
            opt_outro: "Other location (Custom)",
            label_destino: "Destination",
            opt_select_destino: "Select destination",
            opt_compras_6h: "Paraguay Shopping — up to 6 hours",
            opt_compras_4h: "Paraguay Shopping — up to 4 hours",
            label_data: "Date",
            label_passageiros: "Passengers",
            label_malas: "Baggage",
            btn_calculate: "Calculate Value",
            result_label: "Estimated Value:",
            result_note: "Approximate value. Contact our team on WhatsApp to receive a personalized quote.",
            btn_whatsapp_submit: "Confirm and Book on WhatsApp",
            services_tagline: "Our Routes & Services",
            services_title: "Tailored Transportation Solutions",
            services_desc: "Connecting Brazil and Paraguay with the convenience and speed you deserve.",
            srv1_title: "Shopping in Ciudad del Este",
            srv1_desc: "Go shopping with peace of mind. We take you to the main shopping malls and pick you up safely, without worrying about parking or border traffic.",
            srv2_title: "IGU Airport → Ciudad del Este",
            srv2_desc: "Arriving via Foz do Iguaçu International Airport? Our driver will be waiting at arrivals to take you directly to your destination in Paraguay.",
            srv3_title: "Foz Bus Station → Ciudad del Este",
            srv3_desc: "Practical transfer from Foz do Iguaçu bus terminal. Guaranteed punctuality so you don't waste time on your trip.",
            srv4_title: "Hotels → Ciudad del Este",
            srv4_desc: "We pick you up at your hotel door in Foz do Iguaçu and perform the round trip transfer to hotels or shopping areas in Ciudad del Este.",
            srv5_title: "Transfer for Airbnbs",
            srv5_desc: "Rented a house or apartment for the season? We offer a specialized transfer service to pick you and your companions up with all the luggage, dropping you at your Airbnb door with ease.",
            srv6_title: "Executive Transport",
            srv6_desc: "Comfortable vehicle with air conditioning and discrete driver for business trips, corporate events, or VIP tourism.",
            btn_learn_more: "Learn more →",
            how_tagline: "Step by Step",
            how_title: "How Does Our Service Work?",
            how_desc: "A simple, fast, and transparent process from start to finish.",
            step1_title: "Request your quote",
            step1_desc: "Use our quick simulator or call us directly to fill in your route details.",
            step2_title: "Get the price",
            step2_desc: "Instantly see the estimated fare calculated in a fair and transparent way.",
            step3_title: "Confirm via WhatsApp",
            step3_desc: "Your data is sent ready. A consultant confirms your booking and answers questions in seconds.",
            step4_title: "Board Safely",
            step4_desc: "The credentialed local driver awaits you at the agreed time and place, with total punctuality.",
            diff_tagline: "Why Choose Us?",
            diff_title: "Differentiators that Guarantee Your Peace of Mind",
            diff_desc: "We focus on maximum service quality and safety when crossing the international bridge.",
            diff1_title: "Fixed Price",
            diff1_desc: "No unpleasant surprises when paying. The agreed fare includes all customs and border fees.",
            diff2_title: "Fast Support",
            diff2_desc: "Responsive 100% human support via WhatsApp to book, reschedule, or ask questions at any time.",
            diff3_title: "Flexible Trunk",
            diff3_desc: "We have folding seats that free up maximum space for luggage and shopping on trips of up to 5 passengers. For groups of 6 people, we prioritize the comfort of the seats on board.",
            diff4_title: "Comfortable Vehicles",
            diff4_desc: "Modern fleet with powerful air conditioning, clean and sanitized seats for a pleasant trip.",
            diff5_title: "Bilingual Support",
            diff5_desc: "Full assistance in Portuguese and Spanish to facilitate communication and customs procedures.",
            diff6_title: "Experienced Local Driver",
            diff6_desc: "Professional who knows perfectly the best routes, traffic times, and shortcuts in the Friendship Bridge area.",
            diff7_title: "Safety and Punctuality",
            diff7_desc: "Strict commitment to your flight schedules or appointments. Safe, defensive, and responsible driving.",
            pricing_tagline: "Pricing Table",
            pricing_title: "Reference Values",
            pricing_intro: "Estimated rates for private transfer (exclusive vehicle). Values can be updated at any time.",
            th_route: "Origin / Destination",
            th_details: "Service / Details",
            th_val: "Estimated Value",
            th_val_up_to_3: "Up to 3 Pax",
            th_val_above_3: "4 to 6 Pax",
            th_action: "Action",
            pricing_footer_text: "💡 Need another route? Request a custom quote in the simulator above or chat with us directly.",
            testimonials_tagline: "Testimonials",
            testimonials_title: "What Our Clients Say",
            testimonials_desc: "The satisfaction and security of those who have already traveled with us at the border.",
            test1_text: "\"Excellent service! The driver was waiting for us at IGU airport with a sign. Super clean car, with wonderful air conditioning. Took us straight to the hotel in Ciudad del Este and gave great shopping tips. Highly recommended!\"",
            test1_user_role: "Tourist from São Paulo / SP",
            test2_text: "\"I hired them to make my move from Foz to Paraguay, as I passed for medical school. I was worried about the amount of luggage, but the vehicle was super spacious and the driver helped with everything, including customs procedures. Very attentive!\"",
            test2_user_role: "Medical Student in CDE",
            test3_text: "\"I use them every time I buy electronics in Paraguay. I leave my car at the hotel in Foz and go with Rota CDE. Fair price, polite driver, and picks us up exactly at the agreed location upon return. 10/10 speed.\"",
            test3_user_role: "Merchant from Curitiba / PR",
            faq_tagline: "FAQ",
            faq_title: "Frequently Asked Questions",
            faq_desc: "Get quick answers to your questions about the crossing and our transfer services.",
            faq1_q: "Can I bring luggage?",
            faq1_a: "Yes, definitely! Our vehicles have large, suitable trunks to safely accommodate luggage and shopping boxes. Just make sure to fill in the amount of baggage on the quote form so we send the ideal vehicle for you.",
            faq2_q: "Can I shop and return on the same day?",
            faq2_a: "Yes! We have the \"Paraguay Shopping\" service with a franchise of up to 6 hours. The driver takes you, waits or coordinates a meeting point, and brings you back safely to your hotel in Foz do Iguaçu on the same day.",
            faq3_q: "Do you accept reals and guaranis?",
            faq3_a: "Yes, we accept payment in Reais (BRL), Pix, US Dollars (USD), and Guaranis (PYG). The foreign currency quote is calculated on the day of travel based on the local tourist exchange rate.",
            faq4_q: "Do you serve on weekends?",
            faq4_a: "Yes, we serve every day of the week, including Saturdays, Sundays, and holidays. We only recommend booking in advance to guarantee vehicle availability on the busiest border days.",
            faq5_q: "Do you transport people moving to Paraguay?",
            faq5_a: "Yes. We have extensive experience in transporting students and professionals moving to Paraguay (Ciudad del Este, President Franco, Hernandarias). We help with moving large bags and boxes and guide you on the documents required at customs.",
            cta_title: "Book your transfer now",
            cta_subtitle: "Fast service, free quote, and immediate confirmation via WhatsApp.",
            btn_cta_whatsapp: "Talk to an Agent on WhatsApp",
            footer_slogan: "\"Your connection between Foz and Ciudad del Este.\"",
            footer_nav_title: "Navigation",
            footer_contact_title: "Contact and Bookings",
            footer_contact_loc: "📍 Services in Foz do Iguaçu / BR and Ciudad del Este / PY",
            footer_contact_email: "✉️ Email: contato@rotacdetransfer.com.br",
            footer_rights: "© 2026 Rota CDE Transfer. All rights reserved.",
            footer_dev: "Site made by <a href=\"https://gdsdesign.site/\" target=\"_blank\">GDS Design</a>",
            btn_reserve: "Book",
            val_sob_consulta: "On Request"
        }
    };

    let currentLang = localStorage.getItem('rota_lang') || 'pt';

    function translatePage(lang) {
        currentLang = lang;
        localStorage.setItem('rota_lang', lang);
        
        if (langSelector) {
            langSelector.value = lang;
        }

        // Translate HTML document attribute
        document.documentElement.lang = lang === 'en' ? 'en' : (lang === 'es' ? 'es' : 'pt-BR');

        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(el => {
            const key = el.getAttribute('data-i18n');
            const translation = TRANSLATIONS[lang][key];
            if (translation) {
                if (el.tagName === 'OPTION') {
                    el.textContent = translation;
                } else if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button')) {
                    el.value = translation;
                } else {
                    el.innerHTML = translation;
                }
            }
        });
        
        renderPricingTable();
        updateWhatsAppLinks();
    }

    if (langSelector) {
        langSelector.value = currentLang;
        langSelector.addEventListener('change', (e) => {
            translatePage(e.target.value);
        });
    }

    // --- Top Announcement Bar Handler ---
    const announcementClose = document.getElementById('announcementClose');
    const topAnnouncementBar = document.getElementById('topAnnouncementBar');
    if (announcementClose && topAnnouncementBar) {
        announcementClose.addEventListener('click', () => {
            topAnnouncementBar.style.display = 'none';
            sessionStorage.setItem('rota_announcement_closed', '1');
        });
        if (sessionStorage.getItem('rota_announcement_closed') === '1') {
            topAnnouncementBar.style.display = 'none';
        }
    }

    // --- Scroll & Header Style ---
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    });

    // --- Mobile Menu Toggle ---
    if (menuToggle && navMenu) {
        menuToggle.addEventListener('click', () => {
            menuToggle.classList.toggle('active');
            navMenu.classList.toggle('active');
        });

        // Close menu when clicking nav links
        const navLinks = document.querySelectorAll('.nav-item');
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                menuToggle.classList.remove('active');
                navMenu.classList.remove('active');
            });
        });
    }

    // --- Format Currency Helper ---
    function formatCurrency(value, currency = 'BRL') {
        if (value === 0) {
            return TRANSLATIONS[currentLang]['val_sob_consulta'] || "Sob Consulta";
        }
        if (currency === 'USD' || currency === 'U$') {
            return `U$ ${value.toFixed(2).replace('.', ',')}`;
        }
        const locale = currentLang === 'en' ? 'en-US' : (currentLang === 'es' ? 'es-ES' : 'pt-BR');
        return new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(value);
    }

    // --- Coupon & Referral System State ---
    let activeAppliedCoupon = null;

    function lookupCoupon(codeStr) {
        if (!codeStr) return null;
        const clean = codeStr.trim().toUpperCase();

        // 1. Check custom coupons stored in localStorage / Supabase
        try {
            const storedCupons = localStorage.getItem('rota_cupons');
            if (storedCupons) {
                const list = JSON.parse(storedCupons);
                const found = list.find(c => c.codigo && c.codigo.toUpperCase() === clean && (c.ativo === undefined || c.ativo === true));
                if (found) {
                    return {
                        codigo: found.codigo.toUpperCase(),
                        tipo: found.tipo || 'porcentagem',
                        valor: parseFloat(found.valor) || 0,
                        descricao: found.tipo === 'fixo' ? `R$ ${parseFloat(found.valor).toFixed(2)} OFF` : `${found.valor}% OFF`
                    };
                }
            }
        } catch(e) {}

        // 2. Check partner list for partner-linked discount
        try {
            const storedPartners = localStorage.getItem('rota_parceiros');
            if (storedPartners) {
                const list = JSON.parse(storedPartners);
                const found = list.find(p => p.slug && (p.slug.toUpperCase() === clean || (p.cupom && p.cupom.toUpperCase() === clean)));
                if (found) {
                    const descVal = parseFloat(found.desconto) || 10;
                    return {
                        codigo: found.slug.toUpperCase(),
                        tipo: 'porcentagem',
                        valor: descVal,
                        parceiroNome: found.nome,
                        parceiroSlug: found.slug,
                        descricao: `${descVal}% OFF (Indicação ${found.nome})`
                    };
                }
            }
        } catch(e) {}

        // 3. Default built-in promotional coupons
        const builtIn = {
            'ROTA10': { codigo: 'ROTA10', tipo: 'porcentagem', valor: 10, descricao: '10% OFF' },
            'ROTA5': { codigo: 'ROTA5', tipo: 'porcentagem', valor: 5, descricao: '5% OFF' },
            'BEMVINDO': { codigo: 'BEMVINDO', tipo: 'porcentagem', valor: 10, descricao: '10% OFF' },
            'FOZVIP': { codigo: 'FOZVIP', tipo: 'fixo', valor: 20, descricao: 'R$ 20,00 OFF' },
            'DESCONTO10': { codigo: 'DESCONTO10', tipo: 'porcentagem', valor: 10, descricao: '10% OFF' }
        };

        if (builtIn[clean]) return builtIn[clean];

        return null;
    }

    function applyCouponAction(code, isAuto = false) {
        const input = document.getElementById('cupomInput');
        const msgEl = document.getElementById('couponMessage');
        
        if (!code || !code.trim()) {
            activeAppliedCoupon = null;
            if (msgEl) msgEl.style.display = 'none';
            return false;
        }

        const coupon = lookupCoupon(code);
        if (coupon) {
            activeAppliedCoupon = coupon;
            if (input) input.value = coupon.codigo;
            if (msgEl) {
                msgEl.style.display = 'block';
                msgEl.style.color = '#4caf50';
                msgEl.innerText = `✅ Cupom "${coupon.codigo}" aplicado: ${coupon.descricao}!`;
            }
            // Recalcula cotação se o formulário já tiver sido submetido
            if (quoteResult && quoteResult.style.display === 'block') {
                quoteForm.dispatchEvent(new Event('submit'));
            }
            return true;
        } else {
            if (!isAuto) {
                activeAppliedCoupon = null;
                if (msgEl) {
                    msgEl.style.display = 'block';
                    msgEl.style.color = '#f44336';
                    msgEl.innerText = `❌ Cupom "${code.toUpperCase()}" é inválido ou expirou.`;
                }
            }
            return false;
        }
    }

    // --- Referral & Partner System Logic ---
    async function initReferralSystem() {
        const urlParams = new URLSearchParams(window.location.search);
        const refCode = urlParams.get('ref') || urlParams.get('parceiro') || urlParams.get('p');
        const customCouponParam = urlParams.get('cupom') || urlParams.get('c');
        
        let partnersList = [];
        try {
            const stored = localStorage.getItem('rota_parceiros');
            if (stored) partnersList = JSON.parse(stored);
        } catch (e) {}

        if (refCode) {
            const slug = refCode.trim().toLowerCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');

            localStorage.setItem('rota_active_ref', slug);
            
            let partner = null;

            // 1. Tenta buscar o parceiro atualizado diretamente do Supabase!
            if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                try {
                    const { data, error } = await supabaseClient.from('parceiros').select('*').eq('slug', slug);
                    if (!error && data && data.length > 0) {
                        partner = {
                            id: data[0].id,
                            nome: data[0].nome,
                            slug: data[0].slug,
                            desconto: data[0].desconto !== undefined ? data[0].desconto : 10,
                            cliques: data[0].cliques || 0,
                            whatsapp: data[0].whatsapp || '',
                            obs: data[0].obs || '',
                            criadoEm: data[0].criadoEm || data[0].created_at
                        };
                        
                        // Atualiza na lista local de parceiros
                        const existingIdx = partnersList.findIndex(p => p.slug === slug);
                        if (existingIdx !== -1) {
                            partnersList[existingIdx] = partner;
                        } else {
                            partnersList.push(partner);
                        }
                        localStorage.setItem('rota_parceiros', JSON.stringify(partnersList));
                    }
                } catch (err) {
                    console.warn('[Referral] Falha ao buscar parceiro no Supabase:', err);
                }
            }

            // 2. Fallback para lista local se falhou Supabase
            if (!partner) {
                partner = partnersList.find(p => p.slug === slug);
            }

            // 3. Fallback final se parceiro não existe localmente nem no Supabase
            if (!partner) {
                const formattedName = slug
                    .split('-')
                    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                    .join(' ');
                    
                partner = {
                    id: 'p_' + Date.now(),
                    nome: formattedName,
                    slug: slug,
                    desconto: 10,
                    cliques: 0,
                    criadoEm: new Date().toISOString()
                };
                partnersList.push(partner);
                localStorage.setItem('rota_parceiros', JSON.stringify(partnersList));
            }
            
            const clickedSessionKey = 'rota_clicked_ref_' + slug;
            if (!sessionStorage.getItem(clickedSessionKey)) {
                sessionStorage.setItem(clickedSessionKey, '1');
                partner.cliques = (partner.cliques || 0) + 1;
                localStorage.setItem('rota_parceiros', JSON.stringify(partnersList));

                // Registra o clique no Supabase para atualizar as estatísticas
                if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                    try {
                        await supabaseClient.from('parceiros').update({ cliques: partner.cliques }).eq('id', partner.id);
                    } catch (e) {}
                }
            }

            const discountPct = partner.desconto || 10;
            applyCouponAction(partner.slug, true);
            renderPartnerWelcomeBanner(partner.nome, discountPct);
        } else if (customCouponParam) {
            applyCouponAction(customCouponParam, false);
        } else {
            // Se já tiver parceiro ativo salvo na sessão
            const activePartner = getActivePartnerInfo();
            if (activePartner && activePartner.nome) {
                // Tenta recarregar dados dele do Supabase em background para garantir desconto atualizado!
                let discountPct = activePartner.desconto || 10;
                if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                    try {
                        const { data } = await supabaseClient.from('parceiros').select('*').eq('slug', activePartner.slug);
                        if (data && data.length > 0) {
                            activePartner.desconto = data[0].desconto !== undefined ? data[0].desconto : 10;
                            activePartner.nome = data[0].nome;
                            discountPct = activePartner.desconto;
                            
                            // Atualiza no cache local
                            const idx = partnersList.findIndex(p => p.slug === activePartner.slug);
                            if (idx !== -1) {
                                partnersList[idx] = { ...partnersList[idx], desconto: discountPct, nome: data[0].nome };
                                localStorage.setItem('rota_parceiros', JSON.stringify(partnersList));
                            }
                        }
                    } catch (e) {}
                }
                applyCouponAction(activePartner.slug, true);
                renderPartnerWelcomeBanner(activePartner.nome, discountPct);
            }
        }

        // Setup Apply Coupon Button Click Event
        const btnApply = document.getElementById('btnApplyCoupon');
        const cupomInput = document.getElementById('cupomInput');
        if (btnApply && cupomInput) {
            btnApply.addEventListener('click', () => {
                applyCouponAction(cupomInput.value);
            });
            cupomInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    applyCouponAction(cupomInput.value);
                }
            });
        }
    }

    function getActivePartnerInfo() {
        const storedRef = localStorage.getItem('rota_active_ref');
        if (!storedRef) return null;
        
        try {
            const stored = localStorage.getItem('rota_parceiros');
            if (stored) {
                const list = JSON.parse(stored);
                const found = list.find(p => p.slug === storedRef);
                if (found) return found;
            }
        } catch (e) {}

        return {
            slug: storedRef,
            nome: storedRef.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
            desconto: 10
        };
    }

    function registerPartnerLead(leadData) {
        const partner = getActivePartnerInfo();
        if (!partner) return;

        try {
            const storedLeads = localStorage.getItem('rota_parceiros_leads') || '[]';
            const leads = JSON.parse(storedLeads);
            
            const newLead = {
                id: 'lead_' + Date.now(),
                parceiroSlug: partner.slug,
                parceiroNome: partner.nome,
                data: new Date().toISOString(),
                ...leadData
            };
            
            leads.push(newLead);
            localStorage.setItem('rota_parceiros_leads', JSON.stringify(leads));
        } catch (e) {
            console.error("Erro ao registrar lead do parceiro:", e);
        }
    }

    function renderPartnerWelcomeBanner(partnerName, discountPct = 10) {
        if (document.getElementById('partnerWelcomeBanner')) return;

        const banner = document.createElement('div');
        banner.id = 'partnerWelcomeBanner';
        banner.className = 'partner-welcome-banner';
        banner.innerHTML = `
            <div class="banner-content">
                <span class="banner-icon">🎉</span>
                <span>Você foi indicado por <strong>${partnerName}</strong>! Seu cupom exclusivo de <strong>${discountPct}% OFF</strong> foi aplicado automaticamente.</span>
            </div>
            <button class="banner-close" onclick="document.getElementById('partnerWelcomeBanner').remove()">&times;</button>
        `;
        
        document.body.prepend(banner);
    }

    // --- Helper: Build intermediate /whatsapp redirect URL for Google Ads conversion tracking ---
    function buildWhatsappUrl(messageText) {
        const params = new URLSearchParams();
        if (messageText) params.set('text', messageText);
        if (currentPhone && currentPhone !== DEFAULT_PHONE) {
            params.set('phone', currentPhone);
        }
        const qs = params.toString();
        return qs ? `/whatsapp?${qs}` : '/whatsapp';
    }

    // --- Update Dynamic WhatsApp Links on the Page ---
    function updateWhatsAppLinks() {
        let textDefault = "Olá! Gostaria de informações sobre o transfer para Ciudad del Este.";
        let textReserve = "Olá! Gostaria de fazer uma reserva de transfer agora.";

        if (currentLang === 'es') {
            textDefault = "¡Hola! Me gustaría obtener información sobre el traslado a Ciudad del Este.";
            textReserve = "¡Hola! Me gustaría hacer una reserva de traslado ahora.";
        } else if (currentLang === 'en') {
            textDefault = "Hello! I would like information about the transfer to Ciudad del Este.";
            textReserve = "Hello! I would like to make a transfer booking now.";
        }

        const activePartner = getActivePartnerInfo();
        if (activePartner && activePartner.nome) {
            textDefault += ` (Indicado por ${activePartner.nome})`;
            textReserve += ` (Indicado por ${activePartner.nome})`;
        }

        const defaultWaHref = buildWhatsappUrl(textDefault);
        const reserveWaHref = buildWhatsappUrl(textReserve);
        
        // Update header nav link
        const navWaBtn = document.querySelector('.btn-nav');
        if (navWaBtn) navWaBtn.href = defaultWaHref;

        // Update hero floating buttons and CTAs
        const heroWaBtn = document.querySelector('.hero-buttons .btn-secondary');
        if (heroWaBtn) heroWaBtn.href = defaultWaHref;

        const ctaWaBtn = document.querySelector('.btn-cta-whatsapp');
        if (ctaWaBtn) ctaWaBtn.href = reserveWaHref;

        // Update floating button
        if (whatsappFloatingBtn) whatsappFloatingBtn.href = defaultWaHref;
    }

    // --- Render Pricing Table ---
    function renderPricingTable() {
        if (!pricingTableBody) return;
        pricingTableBody.innerHTML = "";

        const btnText = TRANSLATIONS[currentLang]['btn_reserve'] || "Reservar";
        const labelUpTo3 = TRANSLATIONS[currentLang]['th_val_up_to_3'] || "Até 3 Pass.";
        const labelAbove3 = TRANSLATIONS[currentLang]['th_val_above_3'] || "4 a 6 Pass.";

        prices.forEach(item => {
            const tr = document.createElement('tr');
            
            const priceUpTo3Display = formatCurrency(item.price, item.currency);
            const priceAbove3Display = formatCurrency(item.priceAbove3 || 0, item.currency);
            const hasBothPrices = (item.price > 0) || ((item.priceAbove3 || 0) > 0);
            
            // Build custom wa link for this specific item
            let priceInfoStr = priceUpTo3Display;
            if (hasBothPrices) {
                if (currentLang === 'es') {
                    priceInfoStr = `hasta 3 pas.: ${priceUpTo3Display} | 4 a 6 pas.: ${priceAbove3Display}`;
                } else if (currentLang === 'en') {
                    priceInfoStr = `up to 3 pax: ${priceUpTo3Display} | 4 to 6 pax: ${priceAbove3Display}`;
                } else {
                    priceInfoStr = `até 3 pass.: ${priceUpTo3Display} | 4 a 6 pass.: ${priceAbove3Display}`;
                }
            }

            let itemWaTextVal = `Olá! Gostaria de reservar o transfer: ${item.name} (${priceInfoStr}).`;
            if (currentLang === 'es') {
                itemWaTextVal = `¡Hola! Me gustaría reservar el traslado: ${item.name} (${priceInfoStr}).`;
            } else if (currentLang === 'en') {
                itemWaTextVal = `Hello! I would like to book the transfer: ${item.name} (${priceInfoStr}).`;
            }

            const waUrl = buildWhatsappUrl(itemWaTextVal);

            tr.innerHTML = `
                <td class="td-route">${item.name}</td>
                <td class="td-desc">${item.desc}</td>
                <td class="td-price text-right" data-label="👤 ${labelUpTo3}">${priceUpTo3Display}</td>
                <td class="td-price td-price-tier2 text-right" data-label="👥 ${labelAbove3}">${priceAbove3Display}</td>
                <td class="td-action text-center">
                    <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-table-cta">${btnText}</a>
                </td>
            `;
            pricingTableBody.appendChild(tr);
        });
    }

    // --- Quote Calculator Logic ---
    if (quoteForm) {
        // Set minimum date to today
        const dateInput = document.getElementById('data');
        if (dateInput) {
            const today = new Date().toISOString().split('T')[0];
            dateInput.min = today;
            dateInput.value = today;
        }

        quoteForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const origem = document.getElementById('origem').value;
            const destino = document.getElementById('destino').value;
            const dataVal = document.getElementById('data').value;
            const passageirosInput = document.getElementById('passageiros');
            const passageiros = passageirosInput.value;
            const numPassageiros = parseInt(passageiros, 10) || 1;
            const malas = document.getElementById('malas').value;

            if (numPassageiros < 1 || numPassageiros > 6) {
                let capMsg = "A capacidade máxima é de até 6 passageiros por veículo.";
                if (currentLang === 'es') {
                    capMsg = "La capacidad máxima es de hasta 6 pasajeros por vehículo.";
                } else if (currentLang === 'en') {
                    capMsg = "Maximum capacity is up to 6 passengers per vehicle.";
                }
                alert(capMsg);
                passageirosInput.value = Math.min(6, Math.max(1, numPassageiros));
                return;
            }

            let finalPrice = 0;
            let routeKey = "";

            // Normalize: treat Hotel/Airbnb options as their base city for routing
            const isFozSide = (
                origem === "Foz Centro" || origem === "Hotel/Airbnb Foz" ||
                destino === "Foz Centro" || destino === "Hotel/Airbnb Foz"
            );
            const isAeroporto = (origem === "Aeroporto IGU" || destino === "Aeroporto IGU");
            const isRodoviaria = (origem === "Rodoviária de Foz" || destino === "Rodoviária de Foz");
            const isCdeSide = (
                origem === "Ciudad del Este" || origem === "Hotel/Airbnb CDE" ||
                destino === "Ciudad del Este" || destino === "Hotel/Airbnb CDE"
            );
            const isCompras6h = (destino === "Compras 6h" || origem === "Compras 6h");
            const isCompras4h = (destino === "Compras 4h" || origem === "Compras 4h");
            const isLongRoute = (
                origem === "Assunção" || destino === "Assunção" ||
                origem === "Santa Rita" || destino === "Santa Rita" ||
                origem === "Encarnação" || destino === "Encarnação"
            );

            // Avoid same place transfer
            if (origem === destino && origem !== "outro") {
                let alertMsg = "Por favor, selecione origem e destino diferentes.";
                if (currentLang === 'es') {
                    alertMsg = "Por favor, seleccione origen y destino diferentes.";
                } else if (currentLang === 'en') {
                    alertMsg = "Please select a different origin and destination.";
                }
                alert(alertMsg);
                return;
            }

            // Map to price key
            if (isCompras6h) {
                routeKey = "compras_6h";
            } else if (isCompras4h) {
                routeKey = "compras_4h";
            } else if (origem === "Assunção" || destino === "Assunção") {
                routeKey = "assuncao";
            } else if (origem === "Santa Rita" || destino === "Santa Rita") {
                routeKey = "santa_rita";
            } else if (origem === "Encarnação" || destino === "Encarnação") {
                routeKey = "encarnacao";
            } else if (isCdeSide) {
                if (isFozSide) {
                    routeKey = "foz_cde";
                } else if (isAeroporto) {
                    routeKey = "igu_cde";
                } else if (isRodoviaria) {
                    routeKey = "rod_cde";
                }
            }

            // Find price in state based on passenger tier (up to 3 vs 4 to 6)
            const isAbove3 = numPassageiros > 3;
            const priceItem = prices.find(p => p.id === routeKey);
            if (priceItem) {
                const selectedTierPrice = isAbove3 ? (priceItem.priceAbove3 || 0) : (priceItem.price || 0);
                if (selectedTierPrice > 0) {
                    finalPrice = selectedTierPrice;
                }
            }

            let estimateText = "";
            let basePrice = finalPrice;
            let originalCalculatedPrice = 0;
            let discountValue = 0;

            if (basePrice > 0) {
                originalCalculatedPrice = basePrice;

                // Aplica desconto do cupom se ativo
                if (activeAppliedCoupon) {
                    if (activeAppliedCoupon.tipo === 'porcentagem') {
                        discountValue = Math.round(originalCalculatedPrice * (activeAppliedCoupon.valor / 100));
                    } else if (activeAppliedCoupon.tipo === 'fixo') {
                        discountValue = Math.min(originalCalculatedPrice, activeAppliedCoupon.valor);
                    }
                }

                finalPrice = Math.max(0, originalCalculatedPrice - discountValue);

                let capacityLabel = isAbove3 ? "(4 a 6 passageiros)" : "(até 3 passageiros)";
                if (currentLang === 'es') capacityLabel = isAbove3 ? "(4 a 6 pasajeros)" : "(hasta 3 pasajeros)";
                if (currentLang === 'en') capacityLabel = isAbove3 ? "(4 to 6 passengers)" : "(up to 3 passengers)";

                if (priceItem && priceItem.currency === 'USD') {
                    estimateText = `U$ ${finalPrice},00 ${capacityLabel}`;
                } else {
                    estimateText = `R$ ${finalPrice},00 ${capacityLabel}`;
                }
            } else {
                estimateText = TRANSLATIONS[currentLang]['val_sob_consulta'] || "Sob Consulta";
            }

            // Format date for the message (pt-BR format)
            let formattedDate = dataVal;
            if (dataVal) {
                const parts = dataVal.split('-');
                if (parts.length === 3) {
                    formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
                }
            }

            // Show Results
            const resultPriceOrigEl = document.getElementById('resultPriceOriginal');
            const resultDiscountBadge = document.getElementById('resultDiscountBadge');
            const currencyPrefix = (priceItem && priceItem.currency === 'USD') ? 'U$' : 'R$';

            if (discountValue > 0 && originalCalculatedPrice > 0) {
                if (resultPriceOrigEl) {
                    resultPriceOrigEl.textContent = `${currencyPrefix} ${originalCalculatedPrice},00`;
                    resultPriceOrigEl.style.display = 'inline';
                }
                if (resultDiscountBadge) {
                    resultDiscountBadge.textContent = `🎉 Cupom ${activeAppliedCoupon.codigo}: Economia de ${currencyPrefix} ${discountValue},00 (${activeAppliedCoupon.descricao})`;
                    resultDiscountBadge.style.display = 'block';
                }
            } else {
                if (resultPriceOrigEl) resultPriceOrigEl.style.display = 'none';
                if (resultDiscountBadge) resultDiscountBadge.style.display = 'none';
            }

            resultPrice.textContent = estimateText;
            quoteResult.style.display = "block";

            // Get selected option texts for localized message
            const origemSelect = document.getElementById('origem');
            const destinoSelect = document.getElementById('destino');
            const origemLabel = origemSelect.options[origemSelect.selectedIndex].text;
            const destinoLabel = destinoSelect.options[destinoSelect.selectedIndex].text;

            // Prepare WhatsApp message
            let message = "";
            if (currentLang === 'es') {
                message = `¡Hola Rota CDE Transfer! Me gustaría reservar un traslado. Aquí están los datos de la cotización:
*Origen:* ${origemLabel}
*Destino:* ${destinoLabel}
*Fecha:* ${formattedDate}
*Pasajeros:* ${passageiros}
*Maletas:* ${malas}`;
                if (discountValue > 0) {
                    message += `\n*Precio Original:* ${currencyPrefix} ${originalCalculatedPrice},00`;
                    message += `\n*Cupón Aplicado:* ${activeAppliedCoupon.codigo} (-${currencyPrefix} ${discountValue},00)`;
                }
                message += `\n*Valor Estimado Final:* ${estimateText}`;
            } else if (currentLang === 'en') {
                message = `Hello Rota CDE Transfer! I would like to book a transfer. Here are the details of the quote:
*Origin:* ${origemLabel}
*Destination:* ${destinoLabel}
*Date:* ${formattedDate}
*Passengers:* ${passageiros}
*Baggage:* ${malas}`;
                if (discountValue > 0) {
                    message += `\n*Original Price:* ${currencyPrefix} ${originalCalculatedPrice},00`;
                    message += `\n*Coupon Applied:* ${activeAppliedCoupon.codigo} (-${currencyPrefix} ${discountValue},00)`;
                }
                message += `\n*Final Estimated Value:* ${estimateText}`;
            } else {
                message = `Olá Rota CDE Transfer! Gostaria de reservar um transfer. Seguem os dados da cotação:
*Origem:* ${origemLabel}
*Destino:* ${destinoLabel}
*Data:* ${formattedDate}
*Passageiros:* ${passageiros}
*Malas:* ${malas}`;
                if (discountValue > 0) {
                    message += `\n*Valor Tabela:* ${currencyPrefix} ${originalCalculatedPrice},00`;
                    message += `\n*Cupom Aplicado:* ${activeAppliedCoupon.codigo} (-${currencyPrefix} ${discountValue},00)`;
                }
                message += `\n*Valor Final com Desconto:* ${estimateText}`;
            }

            const activePartner = getActivePartnerInfo();
            if (activePartner && activePartner.nome) {
                message += `\n*Indicação / Parceiro:* ${activePartner.nome}`;
            }

            const shoppingRouteNotes = sessionStorage.getItem('transfer_shopping_route_notes') || new URLSearchParams(window.location.search).get('roteiro_lojas');
            if (shoppingRouteNotes) {
                message += `\n*Roteiro de Compras Selecionado:* ${shoppingRouteNotes}`;
            }

            btnContinueWhatsApp.href = buildWhatsappUrl(message);
            
            btnContinueWhatsApp.onclick = () => {
                if (activePartner) {
                    registerPartnerLead({
                        origem: origemLabel,
                        destino: destinoLabel,
                        valor: estimateText,
                        passageiros: passageiros,
                        malas: malas
                    });
                }
            };
            
            // Scroll result into view smoothly
            setTimeout(() => {
                quoteResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 100);
        });
    }

    // --- FAQ Accordion Logic ---
    const faqQuestions = document.querySelectorAll('.faq-question');
    faqQuestions.forEach(question => {
        question.addEventListener('click', () => {
            const item = question.parentElement;
            
            // Close other items
            document.querySelectorAll('.faq-item').forEach(otherItem => {
                if (otherItem !== item) {
                    otherItem.classList.remove('active');
                }
            });

            // Toggle current item
            item.classList.toggle('active');
        });
    });

    // --- Sync Prices & Coupons from Neon Lakebase Postgres ---
    async function syncFromNeonPostgres() {
        if (typeof window.neonDb === 'undefined' || !window.neonDb) return;
        try {
            const { data: remotePrices, error } = await window.neonDb
                .from('pricing_routes')
                .select('*')
                .order('sort_order', { ascending: true });
            if (!error && Array.isArray(remotePrices) && remotePrices.length > 0) {
                prices = remotePrices.map(r => ({
                    id: r.id,
                    name: r.name,
                    desc: r.description || '',
                    price: parseFloat(r.price) || 0,
                    priceAbove3: parseFloat(r.price_above_3) || 0,
                    currency: r.currency || 'BRL'
                }));
                localStorage.setItem('rota_cde_prices', JSON.stringify(prices));
                renderPricingTable();
            }
        } catch (err) {
            console.warn('[Neon] Falha ao carregar preços do banco:', err);
        }

        try {
            const { data: remoteCupons } = await window.neonDb.from('cupons').select('*');
            if (Array.isArray(remoteCupons) && remoteCupons.length > 0) {
                localStorage.setItem('rota_cupons', JSON.stringify(remoteCupons));
            }
        } catch (err) {
            console.warn('[Neon] Falha ao carregar cupons do banco:', err);
        }
    }

    // --- Admin Modal Logic ---
    if (adminTrigger) {
        adminTrigger.addEventListener('click', () => {
            adminModal.classList.add('open');
            adminAuthSection.style.display = "block";
            adminEditSection.style.display = "none";
            if (adminPasswordInput) adminPasswordInput.value = "";
            authErrorMsg.style.display = "none";
        });
    }

    if (adminModalClose) {
        adminModalClose.addEventListener('click', () => {
            adminModal.classList.remove('open');
        });
    }

    if (btnAdminCancel) {
        btnAdminCancel.addEventListener('click', () => {
            adminModal.classList.remove('open');
        });
    }

    // Close modal when clicking outside contents
    window.addEventListener('click', (e) => {
        if (e.target === adminModal) {
            adminModal.classList.remove('open');
        }
    });

    // Handle Authentication (Somente Senha Padrão @rota123)
    if (btnAdminAuth) {
        btnAdminAuth.addEventListener('click', async () => {
            const password = adminPasswordInput.value.trim();
            const expectedPass = (localStorage.getItem('rota_admin_password') === 'rota123'
                ? '@rota123'
                : localStorage.getItem('rota_admin_password')) || "@rota123";
            authErrorMsg.style.display = "none";

            if (password === expectedPass) {
                localStorage.setItem('rota_admin_session', JSON.stringify({
                    loginAt: Date.now(),
                    expireAt: Date.now() + (8 * 60 * 60 * 1000)
                }));
                if (typeof window.neonSignInDefaultAdmin === 'function') {
                    await window.neonSignInDefaultAdmin().catch(() => {});
                }
                authSuccess();
            } else {
                authErrorMsg.textContent = "Senha incorreta. Tente novamente.";
                authErrorMsg.style.display = "block";
            }
        });

        // Trigger on enter key
        adminPasswordInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                btnAdminAuth.click();
            }
        });
    }

    function authSuccess() {
        adminAuthSection.style.display = "none";
        adminEditSection.style.display = "block";
        
        // Populate form inputs with two tiers: Up to 3 passengers & 4 to 6 passengers
        adminInputsContainer.innerHTML = "";

        const headerRow = document.createElement('div');
        headerRow.className = "admin-price-header";
        headerRow.innerHTML = `
            <span>Rota / Serviço</span>
            <span>Até 3 pass.</span>
            <span>4 a 6 pass.</span>
        `;
        adminInputsContainer.appendChild(headerRow);

        prices.forEach((item) => {
            const container = document.createElement('div');
            container.className = "form-group admin-price-row";
            const currencyLabel = item.currency === 'USD' ? ' (U$)' : ' (R$)';
            const priceAbove3Val = (typeof item.priceAbove3 === 'number' && !Number.isNaN(item.priceAbove3)) ? item.priceAbove3 : 0;
            
            container.innerHTML = `
                <label class="admin-route-label" for="price_${item.id}">${item.name} - <small>${item.desc}</small>${currencyLabel}</label>
                <div class="admin-price-field">
                    <span class="admin-price-field-label">Até 3 pass.${currencyLabel}</span>
                    <input type="number" id="price_${item.id}" name="${item.id}" value="${item.price}" min="0" class="form-control" title="Valor para até 3 passageiros" required>
                </div>
                <div class="admin-price-field">
                    <span class="admin-price-field-label">4 a 6 pass.${currencyLabel}</span>
                    <input type="number" id="price_above3_${item.id}" name="${item.id}_above3" value="${priceAbove3Val}" min="0" class="form-control" title="Valor para 4 a 6 passageiros" required>
                </div>
            `;
            adminInputsContainer.appendChild(container);
        });

        // Populate phone number field
        if (adminPhoneInput) {
            adminPhoneInput.value = currentPhone;
        }
    }

    // Save Admin Changes
    if (adminPriceForm) {
        adminPriceForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // Read prices for both tiers
            prices = prices.map((item, idx) => {
                const inputUpTo3 = document.getElementById(`price_${item.id}`);
                const inputAbove3 = document.getElementById(`price_above3_${item.id}`);
                return {
                    ...item,
                    price: inputUpTo3 ? (parseFloat(inputUpTo3.value) || 0) : item.price,
                    priceAbove3: inputAbove3 ? (parseFloat(inputAbove3.value) || 0) : (item.priceAbove3 || 0),
                    sort_order: idx + 1
                };
            });

            // Read phone
            if (adminPhoneInput) {
                let phoneVal = adminPhoneInput.value.replace(/\D/g, ""); // Keep only numbers
                if (phoneVal.length >= 10) {
                    currentPhone = phoneVal;
                    localStorage.setItem('rota_cde_phone', currentPhone);
                } else {
                    alert("Por favor, digite um número de WhatsApp válido contendo DDI e DDD (somente números).");
                    return;
                }
            }

            // Save to LocalStorage
            localStorage.setItem('rota_cde_prices', JSON.stringify(prices));

            // Persist to Neon Lakebase Postgres when authenticated via Neon Auth
            let savedToNeon = false;
            if (typeof window.neonDb !== 'undefined' && window.neonDb) {
                try {
                    const rows = prices.map((item, idx) => ({
                        id: item.id,
                        name: item.name,
                        description: item.desc || '',
                        price: item.price,
                        price_above_3: item.priceAbove3 || 0,
                        currency: item.currency || 'BRL',
                        sort_order: idx + 1,
                        updated_at: new Date().toISOString()
                    }));
                    const { error } = await window.neonDb
                        .from('pricing_routes')
                        .upsert(rows, { onConflict: 'id' });
                    if (!error) savedToNeon = true;
                } catch (err) {
                    console.warn('[Neon] Preços salvos apenas localmente (faça login com Neon Auth para persistir no banco):', err);
                }
            }
            
            // Re-render and notify
            renderPricingTable();
            updateWhatsAppLinks();
            
            alert(savedToNeon
                ? "Alterações salvas com sucesso no Neon Postgres!"
                : "Alterações salvas localmente! Para sincronizar no banco Neon Postgres, faça login com seu e-mail do Neon Auth.");
            adminModal.classList.remove('open');

            // Force recalculate if form was calculated
            if (quoteResult.style.display === "block") {
                quoteForm.dispatchEvent(new Event('submit'));
            }
        });
    }

    // --- Calculadora Interativa & Registro de Parceiros (parceiros.html) ---
    const sliderCorridas = document.getElementById('sliderCorridas');
    const calcCorridasVal = document.getElementById('calcCorridasVal');
    const calcResultadoGanhos = document.getElementById('calcResultadoGanhos');
    const ESTIMATED_TICKET_PRICE = 180; // Valor médio ilustrativo por corrida (R$)
    const COMMISSION_PERCENTAGE = 0.05; // 5% de comissão

    if (sliderCorridas && calcCorridasVal && calcResultadoGanhos) {
        function updateCommissionCalc() {
            const count = parseInt(sliderCorridas.value) || 1;
            calcCorridasVal.textContent = `${count} ${count === 1 ? 'corrida' : 'corridas'}`;
            const totalEarned = Math.round(count * ESTIMATED_TICKET_PRICE * COMMISSION_PERCENTAGE);
            calcResultadoGanhos.textContent = `R$ ${totalEarned.toFixed(2).replace('.', ',')}`;
        }
        sliderCorridas.addEventListener('input', updateCommissionCalc);
        updateCommissionCalc();
    }

    const partnerRegisterForm = document.getElementById('partnerRegisterForm');
    if (partnerRegisterForm) {
        partnerRegisterForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const nome = document.getElementById('pNome').value.trim();
            const empresa = document.getElementById('pEmpresa').value.trim();
            const ddiEl = document.getElementById('pDDI');
            const ddi = ddiEl ? ddiEl.value : '55';
            const rawWa = document.getElementById('pWhatsapp').value.trim();
            const whatsapp = ddi ? (ddi + rawWa.replace(/\D/g, '')) : rawWa;
            const email = document.getElementById('pEmail').value.trim();
            const tipo = document.getElementById('pTipo').value;

            // Gera slug único automaticamente
            let slug = (empresa || nome).toLowerCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');
            if (!slug) slug = 'p-' + Date.now();

            const newPartner = {
                id: 'p_' + Date.now(),
                nome: `${nome} (${empresa})`,
                slug: slug,
                whatsapp: whatsapp,
                email: email,
                desconto: 5,
                obs: `Cadastrado via site (${tipo})`,
                cliques: 0,
                criadoEm: new Date().toISOString()
            };

            // 1. Salva localmente
            try {
                let list = JSON.parse(localStorage.getItem('rota_parceiros') || '[]');
                if (!list.some(p => p.slug === slug)) {
                    list.push(newPartner);
                    localStorage.setItem('rota_parceiros', JSON.stringify(list));
                }
            } catch(err) {}

            // 2. Salva no Supabase
            if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                try {
                    await supabaseClient.from('parceiros').upsert({
                        id: newPartner.id,
                        nome: newPartner.nome,
                        slug: newPartner.slug,
                        whatsapp: newPartner.whatsapp,
                        email: newPartner.email,
                        desconto: 5,
                        obs: newPartner.obs,
                        cliques: 0
                    });
                } catch(err) {
                    console.warn("Erro ao salvar parceiro do site no Supabase:", err);
                }
            }

            const shareUrl = `${window.location.origin}/?ref=${slug}`;
            const waMessage = `Olá Rota CDE Transfer! Acabei de me cadastrar no *Programa de Parceiros*:
*Nome:* ${nome}
*Empresa/Atuação:* ${empresa}
*WhatsApp:* +${whatsapp}
*E-mail:* ${email}
*Categoria:* ${tipo}
*Link Gerado:* ${shareUrl}`;

            const waUrl = buildWhatsappUrl(waMessage);

            alert(`✅ Cadastro de parceiro realizado com sucesso, ${nome}!\n\nSeu link exclusivo é: ${shareUrl}\n\nClique em OK para enviar os dados para nossa equipe via WhatsApp.`);
            window.open(waUrl, '_blank');
            partnerRegisterForm.reset();
        });
    }

    // --- Lightweight GPU Scroll Reveal (Core Web Vitals / Lighthouse Safe) ---
    function initSmoothMotion() {
        if (!('IntersectionObserver' in window)) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const groups = [
            { selector: '.section-header', stagger: 0 },
            { selector: '.services-grid .service-card', stagger: 70, mod: 3 },
            { selector: '.steps-grid .step-card', stagger: 75, mod: 4 },
            { selector: '.diff-grid .diff-item', stagger: 65, mod: 3 },
            { selector: '.pricing-card-container', stagger: 0 },
            { selector: '.testimonials-grid .testimonial-card', stagger: 80, mod: 3 },
            { selector: '.faq-container .faq-item', stagger: 55, mod: 6 },
            { selector: '.final-cta-container', stagger: 0 },
            { selector: '.partner-card', stagger: 70, mod: 3 },
            { selector: '.benefit-card', stagger: 65, mod: 3 },
            { selector: '.calc-box', stagger: 0 }
        ];

        const viewportCutoff = window.innerHeight * 0.92;
        const targets = [];

        groups.forEach(({ selector, stagger, mod }) => {
            const nodes = document.querySelectorAll(selector);
            nodes.forEach((el, idx) => {
                if (el.offsetParent === null) return;
                const rect = el.getBoundingClientRect();
                // Leave anything already in/near initial viewport untouched for instant LCP & zero CLS
                if (rect.top <= viewportCutoff) return;

                if (stagger > 0) {
                    const delayMs = (mod ? (idx % mod) : idx) * stagger;
                    if (delayMs > 0) {
                        el.style.setProperty('--reveal-delay', `${delayMs}ms`);
                    }
                }
                el.classList.add('reveal-pending');
                targets.push(el);
            });
        });

        if (targets.length === 0) return;

        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                obs.unobserve(el);

                el.classList.remove('reveal-pending');
                el.classList.add('reveal-animating');

                const cleanup = () => {
                    el.classList.remove('reveal-animating');
                    el.style.removeProperty('--reveal-delay');
                    el.removeEventListener('transitionend', cleanup);
                };
                el.addEventListener('transitionend', cleanup);
            });
        }, {
            threshold: 0.08,
            rootMargin: '0px 0px -36px 0px'
        });

        targets.forEach(el => observer.observe(el));
    }

    // --- Initialization ---
    initReferralSystem();
    translatePage(currentLang);
    syncFromNeonPostgres();
    requestAnimationFrame(initSmoothMotion);
});

