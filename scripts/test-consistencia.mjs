// Compara a CALCULADORA (motor _engine) com o CHECKOUT (rodonaves.js v6).
// Se algum caso divergir, o teste falha.
import { cotar, chargeableWeight, skuData } from '../api/shipping/_engine.js';
import DIMS from '../api/shipping/_dimensoes.js';
import fs from 'fs';
import assert from 'node:assert/strict';

// carrega o handler do checkout
const src = fs.readFileSync(new URL('../api/shipping/rodonaves.js', import.meta.url), 'utf8')
  .replace("import crypto from 'crypto';", "import crypto from 'node:crypto';")
  .replace('export default async function handler', 'export async function handler')
  // imports relativos (./_engine.js, ./_log.js) apontam para a pasta real da API
  .replaceAll("from './", `from '${new URL('../api/shipping/', import.meta.url).href}`);
fs.writeFileSync('/tmp/_chk.mjs', src);
const checkout = await import('/tmp/_chk.mjs');

const callCheckout = (zip, skus) => new Promise(res => {
  checkout.handler({ method: 'POST', headers: {}, body: { zipcode: zip, skus } },
    { status() { return this; }, json(d) { res(d); return this; } });
});

const CEPS = ['01310100','03402001','08740060','06233030','09560000','07115000',
              '13140605','14026574','17404242','11015100','22790620','30140071',
              '80010010','88010001','90010150','70040010','74003010','78575000',
              '69900000','66010100','29010000','79002000','59280187'];

const SKUS = Object.keys(DIMS).slice(0, 40);
let testes = 0, divergencias = [];

for (const sku of SKUS) {
  const d = skuData(sku);
  for (const cep of CEPS) {
    for (const qtd of [1, 2]) {
      const taxado = chargeableWeight(d) * qtd;
      const calc = cotar(cep, taxado);
      const chk = await callCheckout(cep, [{
        weight: d.weight, height: d.height, width: d.width, length: d.length, quantity: qtd,
      }]);
      const q = chk.quotes[0];
      const chkPrice = q ? (q.free_shipment ? 0 : q.price) : null;
      const calcPrice = calc.atende ? calc.price : null;
      testes++;
      if (chkPrice !== calcPrice) {
        divergencias.push({ sku, cep, qtd, taxado: +taxado.toFixed(2), calculadora: calcPrice, checkout: chkPrice });
      }
    }
  }
}

console.log(`Casos testados: ${testes}  (${SKUS.length} SKUs x ${CEPS.length} CEPs x 2 qtds)`);
if (divergencias.length === 0) {
  console.log('RESULTADO: calculadora e checkout batem em 100% dos casos.');
} else {
  console.log(`RESULTADO: ${divergencias.length} DIVERGENCIA(S):`);
  console.table(divergencias.slice(0, 15));
  process.exit(1);
}

// Modelo por anel de distancia + zona gratis + teto; fora de SP -> WhatsApp.
// (8US5V7PPR ~53kg taxado, abaixo do teto de 80.)
const testeSku = '8US5V7PPR';
const testePesoTaxado = chargeableWeight(skuData(testeSku));

const casos = [
  { cep: '01310100', atende: true,  gratis: true,  price: 0,  nome: 'SP Capital gratis' },
  { cep: '07115000', atende: true,  gratis: false, price: 30, nome: 'Guarulhos R$30' },
  { cep: '06233030', atende: true,  gratis: false, price: 30, nome: 'Osasco R$30' },
  { cep: '09560000', atende: true,  gratis: false, price: 30, nome: 'Sao Caetano/ABC R$30' },
  { cep: '08674000', atende: true,  gratis: false, price: 30, nome: 'Suzano R$30' },
  { cep: '08740060', atende: true,  gratis: false, price: 30, nome: 'Mogi das Cruzes R$30' },
  { cep: '06730000', atende: true,  gratis: false, price: 40, nome: 'Vargem Grande Paulista R$40' },
  { cep: '18147000', atende: true,  gratis: false, price: 40, nome: 'Aracariguama R$40' },
  { cep: '12935000', atende: true,  gratis: false, price: 49, nome: 'Vargem R$49' },
  { cep: '13349326', atende: true,  gratis: false, price: 49, nome: 'Indaiatuba R$49' },
  { cep: '07500000', atende: true,  gratis: false, price: 40, nome: 'Santa Isabel R$40' },
  { cep: '11075000', atende: true,  gratis: false, price: 40, nome: 'Santos R$40' },
  { cep: '13010000', atende: true,  gratis: false, price: 49, nome: 'Campinas R$49' },
  { cep: '12210000', atende: true,  gratis: false, price: 49, nome: 'Sao Jose dos Campos R$49' },
  { cep: '18010000', atende: true,  gratis: false, price: 49, nome: 'Sorocaba R$49' },
  { cep: '30140071', atende: false, nome: 'MG -> WhatsApp' },
  { cep: '20040020', atende: false, nome: 'RJ -> WhatsApp' },
  { cep: '90010150', atende: false, nome: 'RS -> WhatsApp' },
  { cep: '80010000', atende: false, nome: 'PR -> WhatsApp' },
  { cep: '14010000', atende: false, nome: 'Interior SP distante (Ribeirao) -> WhatsApp' },
  { cep: '74003010', atende: false, nome: 'GO -> WhatsApp' },
  { cep: '69005000', atende: false, nome: 'AM -> WhatsApp' },
  { cep: '40010000', atende: false, nome: 'BA Nordeste -> WhatsApp' },
  { cep: '59280187', atende: true,  gratis: false, price: 350, nome: 'Excecao CEP RN (Beto, transportadora externa) R$350' },
  { cep: '39400114', atende: true,  gratis: false, price: 180, nome: 'Excecao CEP Montes Claros-MG R$180' },
];
for (const caso of casos) {
  const r = cotar(caso.cep, testePesoTaxado);
  assert.equal(r.atende, caso.atende, `${caso.nome} atende`);
  if (caso.atende) {
    assert.equal(r.gratis || false, caso.gratis, `${caso.nome} gratis`);
    assert.equal(r.price, caso.price, `${caso.nome} price`);
  } else {
    assert.equal(r.motivo, 'regiao_cotar', `${caso.nome} motivo`);
  }
}

// Teto de peso: item grande fora da capital -> WhatsApp; na capital -> gratis.
const pesado = chargeableWeight(skuData('PLAT300L')); // ~295 kg taxado, acima do teto
assert.equal(cotar('07115000', pesado).motivo, 'consultar_whatsapp', 'Item grande Guarulhos -> WhatsApp');
assert.equal(cotar('30140071', pesado).motivo, 'consultar_whatsapp', 'Item grande MG -> WhatsApp');
assert.equal(cotar('01310100', pesado).gratis, true, 'Item grande SP Capital -> gratis');
assert.equal(cotar('59280187', pesado).price, 350, 'Excecao CEP RN ignora o teto -> R$350');

console.log('MODELO ANEIS: SP Capital gratis, Grande SP R$30, 40/49 ate 100 km, fora de SP no WhatsApp, teto e resto no WhatsApp confirmados.');
