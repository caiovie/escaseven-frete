// api/shipping/_engine.js
// Motor de frete compartilhado (mesmas regras do checkout).
// Prefixo _ faz a Vercel NAO tratar este arquivo como rota.
//
// MODELO (nov/2026): FRETE FIXO POR ANEL DE DISTANCIA (Grande SP + arredores).
//   - SP Capital = GRATIS (voltou em 21/12/2026; vale ate para item grande).
//   - Aneis de distancia a partir de SP (cidade a cidade, por faixa de CEP):
//       ate ~40 km (Grande SP)      = R$ 30
//       40 a 60 km                  = R$ 40
//       60 a 90 km (borda do raio)  = R$ 49
//   - Fora do estado de SP = WhatsApp (frete sob consulta). Preco fixo por estado
//     desativado em dez/2026; para reativar um estado, inclua-o em ESTADOS_R50.
//   - Item muito grande/pesado (peso taxado acima do teto) = cotar no WhatsApp.
//   - Qualquer outro CEP (Centro-Oeste, Norte, Nordeste, interior de SP distante
//     fora dos aneis) = cotar no WhatsApp.
//
// Precisa ficar IGUAL ao api/shipping/rodonaves.js. Teste: scripts/test-consistencia.mjs
//
// OBS: as faixas de CEP por municipio sao um mapeamento best-effort (prefixos dos
// Correios). Conferir pontualmente; cada cidade e uma linha, facil de ajustar.

import DIMENSOES from './_dimensoes.js';

export const CUBAGE_FACTOR_KG_M3 = 300;   // fator do contrato RM Escadas (so p/ o teto)
export const DELIVERY_DAYS_BUFFER = 3;
export const TETO_PESO_KG = 80;           // acima disso: sem frete fixo -> WhatsApp
export const ANEL_DAYS = 2;               // entregas locais (Grande SP / interior proximo)
export const FRETE_SUL_SUDESTE = 50;      // demais estados proximos atendidos
export const EXCECAO_DAYS = 15;           // excecoes pontuais via transportadora externa (prazo estimado)

// ───────────────────────────────────────────────
// EXCECOES PONTUAIS DE CEP — frete fixo manual (transportadora externa), fora das
// regras gerais. Vence TUDO, inclusive o teto de peso. Casos avulsos combinados
// por fora; REMOVER quando a venda for fechada. Manter IGUAL no rodonaves.js.
// ───────────────────────────────────────────────
export const EXCECOES_CEP = [
  // Cliente RN (Beto, transportadora propria) — venda pontual. Remover apos a compra.
  { nome: 'Cliente RN (Beto)', startZip: '59280187', endZip: '59280187', price: 350, days: EXCECAO_DAYS },
  // Montes Claros-MG (Centro) — venda pontual R$180. Remover apos a compra.
  { nome: 'Cliente Montes Claros-MG', startZip: '39400114', endZip: '39400114', price: 180, days: EXCECAO_DAYS },
];

// ───────────────────────────────────────────────
// ZONA GRATIS — apenas a cidade de Sao Paulo (capital).
// ───────────────────────────────────────────────
export const GRATIS_DAYS = 2;
export const PRECO_CAPITAL = 0;       // SP Capital: frete fixo (0 = gratis)
export const ZONAS_GRATIS = [
  { nome: 'SP Capital',          startZip: '01000000', endZip: '05999999' },
  { nome: 'SP Capital (Z.Leste)',startZip: '08000000', endZip: '08499999' },
];

// ───────────────────────────────────────────────
// ANEIS DE DISTANCIA — preco fixo por cidade (faixa de CEP).
// Ordem: a primeira faixa que casar vence (faixas nao se sobrepoem).
// ───────────────────────────────────────────────
export const ANEIS = [
  // ===== R$ 30 — ate ~40 km (Grande SP) =====
  { p: 30, nome: 'Osasco',                startZip: '06000000', endZip: '06299999' },
  { p: 30, nome: 'Carapicuiba',           startZip: '06300000', endZip: '06399999' },
  { p: 30, nome: 'Barueri',               startZip: '06400000', endZip: '06499999' },
  { p: 30, nome: 'Santana de Parnaiba',   startZip: '06500000', endZip: '06549999' },
  { p: 30, nome: 'Jandira',               startZip: '06600000', endZip: '06649999' },
  { p: 30, nome: 'Itapevi',               startZip: '06650000', endZip: '06699999' },
  { p: 30, nome: 'Cotia',                 startZip: '06700000', endZip: '06729999' },
  { p: 30, nome: 'Taboao da Serra',       startZip: '06750000', endZip: '06799999' },
  { p: 30, nome: 'Embu das Artes',        startZip: '06800000', endZip: '06849999' },
  { p: 30, nome: 'Itapecerica da Serra',  startZip: '06850000', endZip: '06889999' },
  { p: 30, nome: 'Embu-Guacu',            startZip: '06900000', endZip: '06949999' },
  { p: 30, nome: 'Guarulhos',             startZip: '07000000', endZip: '07399999' },
  { p: 30, nome: 'Aruja',                 startZip: '07400000', endZip: '07499999' },
  { p: 30, nome: 'Mairipora',             startZip: '07600000', endZip: '07699999' },
  { p: 30, nome: 'Caieiras',              startZip: '07700000', endZip: '07749999' },
  { p: 30, nome: 'Cajamar',               startZip: '07750000', endZip: '07799999' },
  { p: 30, nome: 'Franco da Rocha',       startZip: '07800000', endZip: '07899999' },
  { p: 30, nome: 'Francisco Morato',      startZip: '07900000', endZip: '07999999' },
  { p: 30, nome: 'Ferraz de Vasconcelos', startZip: '08500000', endZip: '08549999' },
  { p: 30, nome: 'Poa',                   startZip: '08550000', endZip: '08569999' },
  { p: 30, nome: 'Itaquaquecetuba',       startZip: '08570000', endZip: '08599999' },
  { p: 30, nome: 'Suzano',                startZip: '08600000', endZip: '08699999' },
  { p: 30, nome: 'Santo Andre',           startZip: '09000000', endZip: '09299999' },
  { p: 30, nome: 'Maua',                  startZip: '09300000', endZip: '09399999' },
  { p: 30, nome: 'Ribeirao Pires',        startZip: '09400000', endZip: '09449999' },
  { p: 30, nome: 'Rio Grande da Serra',   startZip: '09450000', endZip: '09499999' },
  { p: 30, nome: 'Sao Caetano do Sul',    startZip: '09500000', endZip: '09599999' },
  { p: 30, nome: 'Sao Bernardo do Campo', startZip: '09600000', endZip: '09899999' },
  { p: 30, nome: 'Diadema',               startZip: '09900000', endZip: '09999999' },
  { p: 30, nome: 'Cubatao',               startZip: '11500000', endZip: '11599999' },
  { p: 30, nome: 'Mogi das Cruzes',       startZip: '08700000', endZip: '08899999' },

  // ===== R$ 40 — 40 a 60 km =====
  { p: 40, nome: 'Pirapora do Bom Jesus', startZip: '06550000', endZip: '06559999' },
  { p: 40, nome: 'Sao Lourenco da Serra', startZip: '06890000', endZip: '06899999' },
  { p: 40, nome: 'Santa Isabel',          startZip: '07500000', endZip: '07599999' },
  { p: 40, nome: 'Santos',                startZip: '11000000', endZip: '11249999' },
  { p: 40, nome: 'Bertioga',              startZip: '11250000', endZip: '11279999' },
  { p: 40, nome: 'Sao Vicente',           startZip: '11300000', endZip: '11399999' },
  { p: 40, nome: 'Guaruja',               startZip: '11400000', endZip: '11499999' },
  { p: 40, nome: 'Praia Grande',          startZip: '11700000', endZip: '11729999' },
  { p: 40, nome: 'Jundiai',               startZip: '13200000', endZip: '13219999' },
  { p: 40, nome: 'Varzea Paulista',       startZip: '13220000', endZip: '13229999' },
  { p: 40, nome: 'Campo Limpo Paulista',  startZip: '13230000', endZip: '13239999' },
  { p: 40, nome: 'Jarinu',                startZip: '13240000', endZip: '13249999' },
  { p: 40, nome: 'Cabreuva',              startZip: '13315000', endZip: '13319999' },
  { p: 40, nome: 'Atibaia',               startZip: '12940000', endZip: '12954999' },
  { p: 40, nome: 'Nazare Paulista',       startZip: '12960000', endZip: '12969999' },
  { p: 40, nome: 'Mairinque',             startZip: '18120000', endZip: '18129999' },
  { p: 40, nome: 'Sao Roque',             startZip: '18130000', endZip: '18146999' },
  { p: 40, nome: 'Vargem Grande Paulista', startZip: '06730000', endZip: '06749999' },
  { p: 40, nome: 'Aracariguama',          startZip: '18147000', endZip: '18149999' },

  // ===== R$ 49 — 60 a 90 km (borda do raio) =====
  { p: 49, nome: 'Guararema/Biritiba/Salesopolis', startZip: '08900000', endZip: '08999999' },
  { p: 49, nome: 'Juquitiba',             startZip: '06950000', endZip: '06959999' },
  { p: 49, nome: 'Mongagua',              startZip: '11730000', endZip: '11739999' },
  { p: 49, nome: 'Itanhaem',              startZip: '11740000', endZip: '11759999' },
  { p: 49, nome: 'Peruibe',               startZip: '11760000', endZip: '11789999' },
  { p: 49, nome: 'Sao Jose dos Campos',   startZip: '12200000', endZip: '12249999' },
  { p: 49, nome: 'Jacarei',               startZip: '12300000', endZip: '12349999' },
  { p: 49, nome: 'Igarata',               startZip: '12350000', endZip: '12359999' },
  { p: 49, nome: 'Santa Branca',          startZip: '12380000', endZip: '12389999' },
  { p: 49, nome: 'Braganca Paulista',     startZip: '12900000', endZip: '12929999' },
  { p: 49, nome: 'Bom Jesus dos Perdoes', startZip: '12955000', endZip: '12959999' },
  { p: 49, nome: 'Piracaia',              startZip: '12970000', endZip: '12979999' },
  { p: 49, nome: 'Campinas',              startZip: '13000000', endZip: '13139999' },
  { p: 49, nome: 'Itatiba',               startZip: '13250000', endZip: '13259999' },
  { p: 49, nome: 'Valinhos',              startZip: '13270000', endZip: '13279999' },
  { p: 49, nome: 'Vinhedo',               startZip: '13280000', endZip: '13289999' },
  { p: 49, nome: 'Louveira',              startZip: '13290000', endZip: '13294999' },
  { p: 49, nome: 'Itupeva',               startZip: '13295000', endZip: '13299999' },
  { p: 49, nome: 'Itu',                   startZip: '13300000', endZip: '13314999' },
  { p: 49, nome: 'Salto',                 startZip: '13320000', endZip: '13329999' },
  { p: 49, nome: 'Indaiatuba',            startZip: '13330000', endZip: '13349999' },
  { p: 49, nome: 'Sorocaba',              startZip: '18000000', endZip: '18109999' },
  { p: 49, nome: 'Ibiuna',                startZip: '18150000', endZip: '18159999' },
  { p: 49, nome: 'Piedade',               startZip: '18170000', endZip: '18179999' },
  { p: 49, nome: 'Vargem',                startZip: '12935000', endZip: '12939999' },
];

// ───────────────────────────────────────────────
// Frete fixo R$ 50 por estado (prazo em dias uteis). DESATIVADO em dez/2026: so o estado
// de SP tem frete online; fora dele vai para o WhatsApp. Para reativar um estado, volte a
// linha dele aqui (ex.: { uf: 'MG', startZip: '30000000', endZip: '39999999', days: 2 }).
// ───────────────────────────────────────────────
export const ESTADOS_R50 = [];

// =========================================================
// HELPERS
// =========================================================
export function onlyDigits(v) { return String(v || '').replace(/\D/g, ''); }
export function zipToNumber(z) { return Number(onlyDigits(z)); }
export function isZipInRange(zip, startZip, endZip) {
  const v = zipToNumber(zip);
  return v >= zipToNumber(startZip) && v <= zipToNumber(endZip);
}

export function isGratis(zip) {
  return ZONAS_GRATIS.some((z) => isZipInRange(zip, z.startZip, z.endZip));
}

// Peso taxado de UMA unidade = max(peso real, peso cubado @300).
export function chargeableWeight({ weight = 0, height = 0, width = 0, length = 0 }) {
  const real = Number(weight) || 0;
  const cubed = ((Number(height) || 0) * (Number(width) || 0) * (Number(length) || 0) / 1_000_000) * CUBAGE_FACTOR_KG_M3;
  return Math.max(real, cubed);
}

// Busca peso/medidas do SKU na base do Bling.
export function skuData(sku) {
  if (!sku) return null;
  const d = DIMENSOES[String(sku).trim()];
  if (!d) return null;
  return { weight: d.p, height: d.a, width: d.l, length: d.c };
}

// Resultado do frete para um CEP + peso taxado.
// Espelha exatamente o api/shipping/rodonaves.js.
export function cotar(zip, chargeable) {
  const cep = onlyDigits(zip);
  if (!cep || cep.length !== 8) return { atende: false, motivo: 'cep_invalido' };
  if (!chargeable || chargeable <= 0) return { atende: false, motivo: 'peso_invalido' };

  // 0) Excecao pontual de CEP (frete manual via transportadora externa) — vence tudo,
  //    inclusive o teto de peso. Remover quando a venda avulsa for fechada.
  const exc = EXCECOES_CEP.find((e) => isZipInRange(cep, e.startZip, e.endZip));
  if (exc) {
    return { atende: true, gratis: false, price: exc.price, days: exc.days, zona: 'excecao', cidade: exc.nome };
  }

  // 1) SP Capital = PRECO_CAPITAL (vale ate para itens grandes — entrega propria/local).
  if (isGratis(cep)) {
    return { atende: true, gratis: PRECO_CAPITAL === 0, price: PRECO_CAPITAL, days: GRATIS_DAYS + DELIVERY_DAYS_BUFFER, zona: 'capital', cidade: 'Sao Paulo' };
  }

  // 2) Item grande/pesado demais para o frete fixo -> WhatsApp.
  if (chargeable > TETO_PESO_KG) {
    return { atende: false, motivo: 'consultar_whatsapp' };
  }

  // 3) Aneis de distancia (Grande SP + arredores) = R$ 30 / 40 / 49.
  const anel = ANEIS.find((a) => isZipInRange(cep, a.startZip, a.endZip));
  if (anel) {
    return { atende: true, gratis: false, price: anel.p, days: ANEL_DAYS + DELIVERY_DAYS_BUFFER, zona: 'anel', cidade: anel.nome };
  }

  // 4) Estados com preco fixo (hoje nenhum: lista vazia).
  const est = ESTADOS_R50.find((e) => isZipInRange(cep, e.startZip, e.endZip));
  if (est) {
    return { atende: true, gratis: false, price: FRETE_SUL_SUDESTE, days: est.days + DELIVERY_DAYS_BUFFER, zona: 'br', uf: est.uf };
  }

  // 5) Tudo fora dos aneis/capital de SP (outros estados e interior de SP distante) = sob consulta (WhatsApp).
  return { atende: false, motivo: 'regiao_cotar' };
}
