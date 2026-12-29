// api/shipping/rodonaves.js
// v8: FRETE FIXO POR ANEL DE DISTANCIA (chamado pelo checkout da Yampi).
//
// MODELO (nov/2026):
//   - SP Capital = GRATIS (voltou em 21/12/2026; vale ate para item grande).
//   - Aneis (cidade a cidade por faixa de CEP): ate ~40km R$30, 40-60km R$40, 60-90km R$49.
//   - Fora do estado de SP = WhatsApp (sem cotacao online). Preco fixo por estado
//     desativado em dez/2026; para reativar um estado, inclua-o em ESTADOS_R50.
//   - Item acima do teto de peso taxado = sem frete online (WhatsApp).
//   - Qualquer outro CEP (CO/Norte/NE/interior SP distante) = sem frete online (WhatsApp).
//
// Precisa ficar IGUAL ao api/shipping/_engine.js (teste: scripts/test-consistencia.mjs).
// O nome exibido ao cliente e "Frete Escaseven".

import { cotar } from './_engine.js';
import { registrarConsulta } from './_log.js';
import crypto from 'crypto';

// =========================
// CONFIGURACOES (espelham _engine.js)
// =========================
const CUBAGE_FACTOR_KG_M3 = 300;   // fator do contrato RM Escadas (so p/ o teto)
const DELIVERY_DAYS_BUFFER = 3;
const TETO_PESO_KG = 80;
const ANEL_DAYS = 2;
const FRETE_SUL_SUDESTE = 50;
const NOME_FRETE = 'Frete Escaseven';
const GRATIS_DAYS = 2;
const PRECO_CAPITAL = 0;       // SP Capital: frete fixo (0 = gratis). Igual ao _engine.js
const EXCECAO_DAYS = 15;   // excecoes pontuais via transportadora externa (prazo estimado)

// EXCECOES PONTUAIS DE CEP — frete fixo manual (transportadora externa). Vence TUDO,
// inclusive o teto. REMOVER quando a venda for fechada. Manter IGUAL no _engine.js.
const EXCECOES_CEP = [
  { nome: 'Cliente RN (Beto)', startZip: '59280187', endZip: '59280187', price: 350, days: EXCECAO_DAYS },
  // Montes Claros-MG (Centro) — venda pontual R$180. Remover apos a compra.
  { nome: 'Cliente Montes Claros-MG', startZip: '39400114', endZip: '39400114', price: 180, days: EXCECAO_DAYS },
];

const ZONAS_GRATIS = [
  { nome: 'SP Capital',           startZip: '01000000', endZip: '05999999' },
  { nome: 'SP Capital (Z.Leste)', startZip: '08000000', endZip: '08499999' },
];

const ANEIS = [
  // R$ 30 — ate ~40 km (Grande SP)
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
  // R$ 40 — 40 a 60 km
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
  // R$ 49 — 60 a 90 km (borda do raio)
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

// Frete fixo R$ 50 por estado: DESATIVADO em dez/2026 (so o estado de SP tem frete online).
// Para reativar um estado, volte a linha dele aqui (ex.: { uf: 'MG', startZip: '30000000', endZip: '39999999', days: 2 }).
const ESTADOS_R50 = [];

// =========================
// HELPERS
// =========================
function onlyDigits(value) { return String(value || '').replace(/\D/g, ''); }
function elapsedMs(startedAt) { return Date.now() - startedAt; }
function zipToNumber(zip) { return Number(onlyDigits(zip)); }
function isZipInRange(zip, startZip, endZip) {
  const value = zipToNumber(zip);
  return value >= zipToNumber(startZip) && value <= zipToNumber(endZip);
}
function isGratis(zip) {
  return ZONAS_GRATIS.some((z) => isZipInRange(zip, z.startZip, z.endZip));
}

function dimCm(sku, ...keys) {
  for (const k of keys) {
    const v = Number(sku?.[k]);
    if (v && v > 0) return v;
  }
  return 0;
}

// Peso taxado de UMA unidade do SKU = max(peso real, peso cubado @300).
function chargeableWeightForSku(sku) {
  const real = Number(sku?.weight || 0);
  const length = dimCm(sku, 'length', 'comprimento', 'depth', 'profundidade');
  const width = dimCm(sku, 'width', 'largura');
  const height = dimCm(sku, 'height', 'altura');
  const cubicMeters = (length * width * height) / 1_000_000; // cm³ -> m³
  const cubedWeight = cubicMeters * CUBAGE_FACTOR_KG_M3;
  return Math.max(real, cubedWeight);
}

function buildYampiQuote({ price, days }) {
  const numericPrice = Number(price || 0);
  const numericDays = Number(days || 0);
  if (!numericPrice || numericPrice <= 0 || !numericDays || numericDays <= 0) return null;
  return {
    name: NOME_FRETE,
    service: 'Normal',
    price: Number(numericPrice.toFixed(2)),
    days: numericDays,
    quote_id: `frete-escaseven-${Date.now()}`,
    free_shipment: false,
  };
}

function buildFreeQuote({ days }) {
  const numericDays = Number(days || 0);
  if (!numericDays || numericDays <= 0) return null;
  return {
    name: NOME_FRETE,
    service: 'Normal',
    price: 0,
    days: numericDays,
    quote_id: `frete-escaseven-gratis-${Date.now()}`,
    free_shipment: true,
  };
}

// =========================
// HMAC YAMPI
// =========================
function getRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return '';
}

function validateYampiHmac(req) {
  const secret = process.env.YAMPI_HMAC_SECRET;
  if (!secret) {
    console.log('HMAC SKIP: secret não configurada');
    return true;
  }
  const receivedHmac = req.headers['x-yampi-hmac-sha256'] || req.headers['X-Yampi-Hmac-Sha256'];
  if (!receivedHmac) {
    console.log('HMAC SKIP: header não veio');
    return true;
  }
  const rawBody = getRawBody(req);
  const calculated = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
  const ok = calculated === receivedHmac;
  console.log('HMAC:', ok ? 'OK' : 'FAIL');
  return ok;
}

// =========================
// DADOS DA YAMPI
// =========================
function getCartDataFromYampi(body) {
  const destinationZipCode = onlyDigits(body?.zipcode);
  const skus = Array.isArray(body?.skus) ? body.skus : [];
  let totalRealWeight = 0;
  let totalWeight = 0; // peso taxado (cubado quando maior)
  for (const sku of skus) {
    const qty = Number(sku?.quantity || 0);
    totalRealWeight += Number(sku?.weight || 0) * qty;
    totalWeight += chargeableWeightForSku(sku) * qty;
  }
  const totalPackages = skus.reduce((sum, sku) => sum + Number(sku?.quantity || 0), 0);
  return { destinationZipCode, totalWeight, totalRealWeight, totalPackages };
}

// =========================
// HANDLER PRINCIPAL
// =========================
export default async function handler(req, res) {
  const startedAt = Date.now();

  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, message: 'Frete Escaseven v8 (fixo por anel: SP Capital gratis, Grande SP 30, 40/49 ate 100km, fora de SP e resto no WhatsApp)' });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!validateYampiHmac(req)) {
      console.error('HMAC INVÁLIDO');
      return res.status(401).json({ quotes: [] });
    }

    const { destinationZipCode, totalWeight, totalRealWeight, totalPackages } = getCartDataFromYampi(req.body);

    // Registro p/ diagnostico (mesmo calculo do engine; teste de consistencia garante paridade).
    {
      const r = cotar(destinationZipCode, totalWeight);
      const skus = (req.body?.skus || []).map((x) => x?.sku || x?.code || x?.id).filter(Boolean).join(',');
      await registrarConsulta({
        origem: 'checkout', cep: destinationZipCode, cidade: r.cidade || r.zona || null, sku: skus || null,
        quantidade: totalPackages, pesoTaxado: totalWeight, atende: !!r.atende, gratis: !!r.gratis,
        preco: r.atende ? r.price : null, motivo: r.atende ? null : r.motivo,
      });
    }
    console.log('CEP:', destinationZipCode);
    console.log('PESO REAL:', totalRealWeight);
    console.log('PESO TAXADO (cubado@300):', totalWeight);
    console.log('VOLUMES:', totalPackages);

    if (!destinationZipCode || destinationZipCode.length !== 8) {
      console.log('CEP inválido');
      return res.status(200).json({ quotes: [] });
    }
    if (!totalWeight || totalWeight <= 0) {
      console.log('Peso inválido');
      return res.status(200).json({ quotes: [] });
    }

    // 0) Excecao pontual de CEP (frete manual via transportadora externa) — vence tudo,
    //    inclusive o teto. Remover quando a venda avulsa for fechada.
    const exc = EXCECOES_CEP.find((e) => isZipInRange(destinationZipCode, e.startZip, e.endZip));
    if (exc) {
      const q = buildYampiQuote({ price: exc.price, days: exc.days });
      console.log('EXCECAO CEP:', exc.nome, q && { price: q.price, days: q.days });
      return res.status(200).json({ quotes: q ? [q] : [] });
    }

    // 1) SP Capital = PRECO_CAPITAL (vale ate para itens grandes).
    if (isGratis(destinationZipCode)) {
      const freeQuote = PRECO_CAPITAL === 0
        ? buildFreeQuote({ days: GRATIS_DAYS + DELIVERY_DAYS_BUFFER })
        : buildYampiQuote({ price: PRECO_CAPITAL, days: GRATIS_DAYS + DELIVERY_DAYS_BUFFER });
      if (freeQuote) {
        console.log('FRETE SP Capital:', { price: freeQuote.price, days: freeQuote.days });
        return res.status(200).json({ quotes: [freeQuote] });
      }
    }

    // 2) Item grande/pesado demais -> sem frete online (WhatsApp).
    if (totalWeight > TETO_PESO_KG) {
      console.log('ACIMA DO TETO -> WhatsApp:', { totalWeight, teto: TETO_PESO_KG });
      return res.status(200).json({ quotes: [] });
    }

    // 3) Aneis de distancia (Grande SP + arredores) = R$ 30 / 40 / 49.
    const anel = ANEIS.find((a) => isZipInRange(destinationZipCode, a.startZip, a.endZip));
    if (anel) {
      const q = buildYampiQuote({ price: anel.p, days: ANEL_DAYS + DELIVERY_DAYS_BUFFER });
      console.log('ANEL FIXO:', anel.nome, q && { price: q.price, days: q.days });
      return res.status(200).json({ quotes: q ? [q] : [] });
    }

    // 4) Estados com preco fixo (hoje nenhum: lista vazia).
    const est = ESTADOS_R50.find((e) => isZipInRange(destinationZipCode, e.startZip, e.endZip));
    if (est) {
      const q = buildYampiQuote({ price: FRETE_SUL_SUDESTE, days: est.days + DELIVERY_DAYS_BUFFER });
      console.log('ESTADO FIXO:', est.uf, q && { price: q.price, days: q.days });
      return res.status(200).json({ quotes: q ? [q] : [] });
    }

    // 5) Resto (CO/Norte/NE/interior SP distante) -> sem frete online (WhatsApp).
    console.log('REGIAO SOB CONSULTA -> WhatsApp (sem cotacao online)');
    return res.status(200).json({ quotes: [] });
  } catch (error) {
    console.error('ERRO:', error.message);
    return res.status(200).json({ quotes: [] });
  } finally {
    console.log('TOTAL MS:', elapsedMs(startedAt));
  }
}
