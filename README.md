# escaseven-frete

API de frete da EscaSeven. Calcula o frete da Rodonaves em dois lugares:
no **checkout da Yampi** e na **página do produto** no Shopify.

Rodando em: `https://escaseven-frete.vercel.app` (região `gru1`, São Paulo).

---

## A regra de negócio, em uma frase

**Frete fixo por anel de distância (nov/2026):** **SP Capital é grátis**. A partir dela,
o frete cresce por anel de cidades: **Grande SP (~40 km) = R$ 30**, **40–60 km = R$ 40**,
**60–90 km = R$ 49**. **Fora do estado de SP = "fale no WhatsApp"** (desde dez/2026; antes
Sudeste+Sul tinha R$ 50 fixo). Interior de SP distante ou item grande demais também = **"fale no WhatsApp"**.

- **Grátis**: só a cidade de São Paulo — CEP `01000-05999` e `08000-08499` (zona leste).
- **R$ 30** (Grande SP, ~40 km): Guarulhos, Osasco, Santo André, SBC, São Caetano, Diadema,
  Mauá, Ribeirão Pires, Rio Grande da Serra, Suzano, Poá, Ferraz, Itaquaquecetuba, Arujá,
  Carapicuíba, Barueri, Santana de Parnaíba, Jandira, Itapevi, Cotia, Embu, Taboão,
  Itapecerica, Embu-Guaçu, Caieiras, Franco da Rocha, Francisco Morato, Mairiporã, Cajamar, Cubatão.
- **R$ 40** (40–60 km): Mogi das Cruzes, Santa Isabel, Atibaia, Jundiaí, Várzea Paulista,
  Campo Limpo Paulista, Jarinu, Cabreúva, São Roque, Mairinque, Pirapora, São Lourenço da
  Serra, Santos, São Vicente, Praia Grande, Guarujá, Bertioga, Nazaré Paulista.
- **R$ 49** (60–90 km): Itatiba, Louveira, Itupeva, Vinhedo, Valinhos, Bragança, Piracaia,
  Bom Jesus dos Perdões, Ibiúna, Itu, Salto, Guararema, Biritiba Mirim, Igaratá, Jacareí,
  Santa Branca, Salesópolis, Juquitiba, Mongaguá, Itanhaém, Campinas, Sorocaba, SJC, Piedade, Peruíbe.
- **Outros estados**: sem frete online, vão para o WhatsApp. O R$ 50 fixo de MG, RJ, ES, PR, SC e RS foi desativado em dez/2026 (`ESTADOS_R50` está vazio; para reativar um estado, volte a linha dele nos dois arquivos).
- **WhatsApp (sob consulta)**: peso taxado (cubado@300) acima de **`TETO_PESO_KG`**
  (80 kg) — plataformas/escadas gigantes —, **ou** qualquer CEP fora das listas acima
  (CO, Norte, Nordeste, interior de SP distante).

As cidades, valores e o teto ficam no topo do `_engine.js`/`rodonaves.js` (`ANEIS`,
`ZONAS_GRATIS`, `ESTADOS_R50`, `TETO_PESO_KG`). Cada cidade é uma linha `{ p, nome, startZip, endZip }`.
Mexer é editar **nos dois arquivos** (o teste de consistência garante que batem).
> As faixas de CEP por município são um mapeamento best-effort por prefixo dos Correios —
> confira pontualmente e ajuste a linha da cidade se algum CEP cair no anel errado.

---

## Estrutura

```
api/shipping/
  rodonaves.js      ROTA  → checkout da Yampi (servidor chama servidor)
  calculadora.js    ROTA  → página do produto (navegador chama)
  _engine.js        ────── regras de frete compartilhadas
  _dimensoes.js     ────── peso e medidas por SKU

theme/
  calculadora-frete.liquid    → bloco pro Shopify (NÃO vai pra Vercel)

scripts/
  test-consistencia.mjs       → garante que os dois lugares dão o mesmo preço

docs/                         → documentação do ecossistema (ML, coleta, etc.)
db/                           → SQL do Supabase
```

**Arquivos com `_` na frente não viram rota.** É assim que a Vercel funciona:
`_engine.js` e `_dimensoes.js` são bibliotecas, não endpoints. Ninguém acessa de fora.

---

## As duas rotas, e por que são separadas

| | `rodonaves.js` | `calculadora.js` |
|---|---|---|
| Quem chama | Servidor da Yampi | Navegador do cliente |
| Quando | No checkout, ao fechar a compra | Na página do produto, ao digitar o CEP |
| Precisa de CORS? | Não | **Sim** (senão o navegador bloqueia) |
| Valida HMAC? | Sim | Não (é só consulta de preço) |
| De onde vêm as medidas | A Yampi manda no payload | Busca no `_dimensoes.js` pelo SKU |

Elas são separadas porque o contrato é diferente. Misturar as duas significaria
colocar CORS e regras de navegador num endpoint que fecha venda — não vale o risco.

### Por que o `_dimensoes.js` existe

O Shopify **não tem campo de dimensão**. Só peso. E o frete da Rodonaves é por
cubagem: em 279 dos 280 SKUs, o peso cubado é maior que o real e é ele que manda.

Sem as medidas, a calculadora usaria só o peso real e mostraria um preço mais barato
que o checkout. O cliente veria um valor na página e outro, maior, na hora de pagar.

Então o `_dimensoes.js` guarda peso + medidas dos 280 SKUs, extraídos da base do
Bling — a mesma fonte que alimenta a Yampi.

**Validado contra log real da Yampi:** SKU `8US5V7PPR`, 17×58×180 cm e 13,5 kg,
dá cubado 35,496 kg. O log de produção da Yampi mostrou exatamente `PESO TAXADO
(cubado): 35.496`. Bate.

---

## Como o frete é calculado

1. **CEP é SP Capital** (`01000-05999` / `08000-08499`)? → **grátis**, acabou —
   vale até para itens grandes (entrega própria/local).

2. **Peso taxado** = maior valor entre o peso real e o cubado
   (cubado = altura × largura × comprimento em m³ × **300 kg/m³**, fator do contrato).
   Acima de `TETO_PESO_KG` (80 kg) → **"fale no WhatsApp"** (plataforma/escada gigante).

3. **CEP cai num anel** (`ANEIS`, cidade a cidade)? → **R$ 30 / 40 / 49** conforme o anel.

4. **Senão** (outros estados, interior de SP distante) → **"fale no WhatsApp"** (sob consulta).

> Modelo anterior (tabela RM Escadas por faixa de peso × distância × 2,0x) foi
> substituído por frete fixo por anel de distância em nov/2026. O cálculo por
> tabela/cubagem continua sendo feito pós-pedido no n8n; aqui é só a vitrine de preço.

---

## Testes

```bash
node scripts/test-consistencia.mjs
```

Compara a calculadora com o checkout em 1.760 casos (40 SKUs × 22 CEPs × 2 qtds).
**Tem que dar 100%.** Se divergir, o cliente vai ver um preço na página do produto e
outro no checkout — que é exatamente o que não pode acontecer.

Rode sempre que mexer em `_engine.js` ou `rodonaves.js`.

Teste rápido das rotas, depois do deploy:

```
/api/shipping/rodonaves                                  → deve dizer "v8"
/api/shipping/calculadora?cep=01310100&sku=8US5V7PPR     → gratis: true  (SP Capital)
/api/shipping/calculadora?cep=07115000&sku=8US5V7PPR     → price: 30     (Guarulhos)
/api/shipping/calculadora?cep=08740060&sku=8US5V7PPR     → price: 40     (Mogi)
/api/shipping/calculadora?cep=13015000&sku=8US5V7PPR     → price: 49     (Campinas)
/api/shipping/calculadora?cep=30140071&sku=8US5V7PPR     → atende:false, motivo: regiao_cotar (MG)
/api/shipping/calculadora?cep=14010000&sku=8US5V7PPR     → atende:false, motivo: regiao_cotar
/api/shipping/calculadora?cep=13015000&sku=PLAT300L      → atende:false, motivo: consultar_whatsapp
```

---

## O que sobe onde

**Vercel** (deploy automático no push da `main`): tudo em `api/` + `vercel.json`.

**Shopify** (na mão, pelo editor de tema): `theme/calculadora-frete.liquid`.
Vai como bloco **Liquid personalizado** dentro da seção "Página de produto",
logo abaixo de "Botões de compra".

⚠️ **O site está no ar e vendendo.** Mexa sempre numa cópia do tema, teste no
preview (computador e celular), e só depois publique.

Ao testar a calculadora, use CEPs de vários anéis: Capital (01310-100 → grátis),
Grande SP (07115-000 Guarulhos → R$ 30), 40–60 km (08740-060 Mogi → R$ 40), 60–90 km
(13015-000 Campinas → R$ 49), outro estado (30140-071 MG → WhatsApp) e um fora (14010-000
Ribeirão → WhatsApp). Teste também um item grande (`PLAT300L`) num CEP pago → WhatsApp.

---

## Dívidas conhecidas

**1. (Resolvido) Nordeste não mostra mais preço impossível.**
No modelo flat, CEP fora da lista de estados atendidos responde
`regiao_nao_atendida` → "fale no WhatsApp", em vez de cotar uma entrega que não sai.

**2. (Resolvido) Faixas de CEP agora começam em `...0000`.**
Rio Branco (69900-000) e os primeiros CEPs de cada estado deixaram de escapar.

**2b. (Resolvido) Fora do estado de SP não há mais fixo.**
Desde dez/2026 todo CEP fora de SP vai para o WhatsApp (frete sob consulta), porque o
custo real é alto demais para um fixo de R$ 50 (era o caso de RJ, MG, ES, PR, SC e RS).
Para dar fixo a um estado de novo, inclua-o em `ESTADOS_R50` nos dois arquivos.

**3. Tabela de cidades duplicada.**
`rodonaves.js` e `_engine.js` têm cópias idênticas de `ANEIS`/`ZONAS_GRATIS`/`ESTADOS_R50`.
Ao editar uma cidade, edite **nas duas**. O `test-consistencia.mjs` compara os dois e
quebra se divergirem — rode-o sempre depois de mexer.

**4. TAF-7 com peso errado no Shopify.**
SKU `TAFESCESC7DE` está cadastrado com **11 gramas** em vez de 11 kg. A calculadora
não erra (busca pelo SKU no `_dimensoes.js`), mas **o checkout da Yampi pode estar
errando o frete desse produto**. Corrigir no Bling/Shopify.

---

## Contexto

- Tabela contratada: **RM Escadas** (Rodonaves), CNPJ 66.593.708/0001-01 — diferente
  do CNPJ da loja. Fator cúbico 200 kg/m³ (DF usa 300).
- Origem das entregas: loja em São Paulo, CEP 03402-001 (Vila Carrão).
- A Rodonaves atende 18 estados saindo de SP. Nordeste não entra.
- A cotação real, pós-pedido, continua sendo feita no n8n. As rotas daqui são a
  estimativa mostrada e cobrada na hora da compra.
