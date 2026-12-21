// api/shipping/_log.js
// Registra cada consulta de frete no Supabase (escaseven.frete_consultas) para
// diagnosticar CEPs/produtos que caem fora do frete automatico.
//
// Seguranca: usa a chave PUBLICAVEL do Supabase (feita para ficar exposta) e so
// consegue chamar a funcao insert-only public.registrar_consulta_frete — nao le nada.
// Nunca quebra o frete: erro ou demora > LOG_TIMEOUT_MS e ignorado em silencio.

const SUPABASE_URL = process.env.FRETE_LOG_SUPABASE_URL || 'https://xtvyjbtpttfrwefaoape.supabase.co';
const SUPABASE_KEY = process.env.FRETE_LOG_SUPABASE_KEY || 'sb_publishable_sRZaJAlDqlSWE1axl_vBIw_txz_BBLy';
const LOG_TIMEOUT_MS = 800;

export async function registrarConsulta({
  origem, cep, cidade = null, sku = null, quantidade = 1, pesoTaxado = null,
  atende = null, gratis = null, preco = null, motivo = null,
}) {
  if (process.env.FRETE_LOG_DESLIGADO === '1') return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LOG_TIMEOUT_MS);
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/registrar_consulta_frete`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_origem: origem, p_cep: cep, p_cidade: cidade, p_sku: sku,
        p_quantidade: quantidade,
        p_peso_taxado: pesoTaxado == null ? null : Number(Number(pesoTaxado).toFixed(3)),
        p_atende: atende, p_gratis: gratis, p_preco: preco, p_motivo: motivo,
      }),
    });
  } catch (e) {
    console.warn('LOG FRETE falhou:', e.name);
  } finally {
    clearTimeout(timer);
  }
}
