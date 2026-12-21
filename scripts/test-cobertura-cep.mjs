// Trava contra "erro de CEP": toda cidade deve ter UM resultado so para todos os seus CEPs.
// Se uma faixa de CEP de cidade atendida estiver curta/errada, parte da cidade cai no
// WhatsApp (foi o que aconteceu em Santos, Bertioga, Franco da Rocha etc. ate dez/2026).
// Fixture: CEPs reais por cidade (ViaCEP), cidades ate ~150km de SP.
import fs from 'fs';
import assert from 'node:assert/strict';
import { cotar } from '../api/shipping/_engine.js';

const CIDADES = JSON.parse(fs.readFileSync(new URL('./fixtures/ceps-reais-sp.json', import.meta.url), 'utf8'));
const lab = (r) => (r.gratis ? 'gratis' : r.atende ? 'R$' + r.price : 'whatsapp');

const erros = [];
const resumo = {};
for (const [cidade, { ceps }] of Object.entries(CIDADES)) {
  const res = {};
  for (const cep of ceps) {
    const k = lab(cotar(cep, 30));
    (res[k] = res[k] || []).push(cep);
  }
  const tipos = Object.keys(res);
  if (tipos.length > 1) {
    erros.push(`${cidade}: ` + tipos.map((t) => `${t}=${res[t].length} (ex ${res[t][0]})`).join(' | '));
  }
  const dominante = tipos.sort((a, b) => res[b].length - res[a].length)[0];
  resumo[dominante] = (resumo[dominante] || 0) + 1;
}

// Bordas reais encontradas em dez/2026 (CEPs no fim da faixa de cada cidade).
const BORDAS = [
  ['07870000', 'R$30', 'Franco da Rocha'], ['07998000', 'R$30', 'Francisco Morato'],
  ['06934000', 'R$30', 'Embu-Guacu'], ['18145000', 'R$40', 'Sao Roque'],
  ['11200000', 'R$40', 'Santos'], ['11271000', 'R$40', 'Bertioga'],
  ['11757000', 'R$49', 'Itanhaem'], ['11786000', 'R$49', 'Peruibe'],
];
for (const [cep, esperado, nome] of BORDAS) {
  const got = lab(cotar(cep, 30));
  if (got !== esperado) erros.push(`borda ${nome} ${cep}: esperado ${esperado}, veio ${got}`);
}

console.log('Cidades verificadas:', Object.keys(CIDADES).length, resumo);
if (erros.length) {
  console.error('COBERTURA PARCIAL / FAIXA ERRADA:\n  ' + erros.join('\n  '));
  assert.fail(`${erros.length} cidade(s) com CEPs em situacoes diferentes`);
}
console.log('RESULTADO: nenhuma cidade com cobertura parcial; bordas OK.');
