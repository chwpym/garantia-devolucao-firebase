import { NextResponse } from 'next/server';

export interface EcfRegimeEntry {
  ano: number;
  forma_de_tributacao: string;
  quantidade_de_escrituracoes?: number;
  cnpj_da_scp?: string | null;
}

export interface CnpjTaxApiResponse {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string;
  uf: string;
  municipio: string;
  porte: string;
  situacao_cadastral: string;
  cnae_fiscal_descricao: string;
  opcao_pelo_simples: boolean | null;
  data_opcao_pelo_simples: string | null;
  data_exclusao_do_simples: string | null;
  opcao_pelo_mei: boolean | null;
  data_opcao_pelo_mei: string | null;
  data_exclusao_do_mei: string | null;
  regime_tributario: EcfRegimeEntry[];
  ecf_from_matriz?: string | null;
  source: 'BrasilAPI' | 'MinhaReceita' | 'CNPJá (Open)';
}

// Cache simples em memória no servidor (TTL 15 minutos) para evitar rate-limit em consultas repetidas
const memoryCache = new Map<string, { expiresAt: number; data: CnpjTaxApiResponse }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function normalizePayload(
  raw: Record<string, unknown>,
  source: 'BrasilAPI' | 'MinhaReceita'
): CnpjTaxApiResponse {
  const regimeRaw = Array.isArray(raw.regime_tributario) ? raw.regime_tributario : [];
  const regime_tributario: EcfRegimeEntry[] = regimeRaw
    .map((entry: Record<string, unknown>) => ({
      ano: Number(entry.ano) || 0,
      forma_de_tributacao: String(entry.forma_de_tributacao || '').trim().toUpperCase(),
      quantidade_de_escrituracoes: entry.quantidade_de_escrituracoes
        ? Number(entry.quantidade_de_escrituracoes)
        : undefined,
      cnpj_da_scp: entry.cnpj_da_scp ? String(entry.cnpj_da_scp) : null,
    }))
    .filter((entry) => entry.ano > 0 && entry.forma_de_tributacao.length > 0)
    .sort((a, b) => b.ano - a.ano);

  return {
    cnpj: String(raw.cnpj || '').replace(/\D/g, ''),
    razao_social: String(raw.razao_social || ''),
    nome_fantasia: String(raw.nome_fantasia || ''),
    uf: String(raw.uf || ''),
    municipio: String(raw.municipio || ''),
    porte: String(raw.porte || ''),
    situacao_cadastral: String(raw.descricao_situacao_cadastral || raw.situacao_cadastral || ''),
    cnae_fiscal_descricao: String(raw.cnae_fiscal_descricao || ''),
    opcao_pelo_simples:
      typeof raw.opcao_pelo_simples === 'boolean' ? raw.opcao_pelo_simples : null,
    data_opcao_pelo_simples: raw.data_opcao_pelo_simples
      ? String(raw.data_opcao_pelo_simples)
      : null,
    data_exclusao_do_simples: raw.data_exclusao_do_simples
      ? String(raw.data_exclusao_do_simples)
      : null,
    opcao_pelo_mei: typeof raw.opcao_pelo_mei === 'boolean' ? raw.opcao_pelo_mei : null,
    data_opcao_pelo_mei: raw.data_opcao_pelo_mei ? String(raw.data_opcao_pelo_mei) : null,
    data_exclusao_do_mei: raw.data_exclusao_do_mei ? String(raw.data_exclusao_do_mei) : null,
    regime_tributario,
    source,
  };
}

function normalizeCnpjaPayload(raw: Record<string, unknown>): CnpjTaxApiResponse {
  const company = (raw.company as Record<string, unknown>) || {};
  const size = (company.size as Record<string, unknown>) || {};
  const simples = (company.simples as Record<string, unknown>) || {};
  const simei = (company.simei as Record<string, unknown>) || {};
  const status = (raw.status as Record<string, unknown>) || {};
  const address = (raw.address as Record<string, unknown>) || {};
  const mainActivity = (raw.mainActivity as Record<string, unknown>) || {};

  return {
    cnpj: String(raw.taxId || '').replace(/\D/g, ''),
    razao_social: String(company.name || ''),
    nome_fantasia: String(raw.alias || ''),
    uf: String(address.state || ''),
    municipio: String(address.city || ''),
    porte: String(size.text || size.acronym || ''),
    situacao_cadastral: String(status.text || ''),
    cnae_fiscal_descricao: String(mainActivity.text || ''),
    opcao_pelo_simples: typeof simples.optant === 'boolean' ? simples.optant : null,
    data_opcao_pelo_simples: simples.since ? String(simples.since) : null,
    data_exclusao_do_simples: null,
    opcao_pelo_mei: typeof simei.optant === 'boolean' ? simei.optant : null,
    data_opcao_pelo_mei: simei.since ? String(simei.since) : null,
    data_exclusao_do_mei: null,
    regime_tributario: [],
    source: 'CNPJá (Open)',
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SynergiaOS-TaxRegimeLookup/1.0',
      },
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer);
  }
}

function computeMatrizCnpj(cnpj14: string): string | null {
  if (cnpj14.length !== 14) return null;
  // Já é matriz (/0001)
  if (cnpj14.slice(8, 12) === '0001') return null;

  const base12 = cnpj14.slice(0, 8) + '0001';
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum1 = 0;
  for (let i = 0; i < 12; i++) sum1 += Number(base12[i]) * w1[i];
  const d1 = sum1 % 11 < 2 ? 0 : 11 - (sum1 % 11);

  const base13 = base12 + String(d1);
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum2 = 0;
  for (let i = 0; i < 13; i++) sum2 += Number(base13[i]) * w2[i];
  const d2 = sum2 % 11 < 2 ? 0 : 11 - (sum2 % 11);

  return `${base13}${d2}`;
}

async function fetchCnpjDirect(
  cnpj: string
): Promise<{ ok: true; data: CnpjTaxApiResponse } | { ok: false; status: number; error: string }> {
  const cached = memoryCache.get(cnpj);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, data: cached.data };
  }

  const providers: Array<{
    name: 'BrasilAPI' | 'MinhaReceita' | 'CNPJá (Open)';
    url: string;
    parse: (raw: Record<string, unknown>) => CnpjTaxApiResponse;
  }> = [
    {
      name: 'BrasilAPI',
      url: `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`,
      parse: (raw) => normalizePayload(raw, 'BrasilAPI'),
    },
    {
      name: 'MinhaReceita',
      url: `https://minhareceita.org/${cnpj}`,
      parse: (raw) => normalizePayload(raw, 'MinhaReceita'),
    },
    {
      name: 'CNPJá (Open)',
      url: `https://open.cnpja.com/office/${cnpj}`,
      parse: (raw) => normalizeCnpjaPayload(raw),
    },
  ];

  let lastStatus = 502;
  let lastError = 'Não foi possível consultar o CNPJ nas bases públicas no momento.';

  for (const provider of providers) {
    try {
      const res = await fetchWithTimeout(provider.url);

      if (res.ok) {
        const raw = (await res.json()) as Record<string, unknown>;
        const normalized = provider.parse(raw);
        memoryCache.set(cnpj, {
          expiresAt: Date.now() + CACHE_TTL_MS,
          data: normalized,
        });
        return { ok: true, data: normalized };
      }

      if (res.status === 404) {
        lastStatus = 404;
        lastError = 'CNPJ não encontrado na base da Receita Federal.';
        continue;
      }

      lastStatus = res.status;
      lastError = `Serviço ${provider.name} retornou status ${res.status}.`;
    } catch (err) {
      lastError =
        err instanceof Error && err.name === 'AbortError'
          ? `Tempo limite excedido ao consultar ${provider.name}.`
          : `Erro de conexão com ${provider.name}.`;
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

function isValidCnpjDigits(cnpj14: string): boolean {
  if (cnpj14.length !== 14 || /^(\d)\1{13}$/.test(cnpj14)) return false;
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let s1 = 0;
  for (let i = 0; i < 12; i++) s1 += Number(cnpj14[i]) * w1[i];
  const d1 = s1 % 11 < 2 ? 0 : 11 - (s1 % 11);
  if (Number(cnpj14[12]) !== d1) return false;

  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let s2 = 0;
  for (let i = 0; i < 13; i++) s2 += Number(cnpj14[i]) * w2[i];
  const d2 = s2 % 11 < 2 ? 0 : 11 - (s2 % 11);
  return Number(cnpj14[13]) === d2;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ cnpj: string }> }
) {
  const { cnpj: rawCnpj } = await context.params;
  const cnpj = (rawCnpj || '').replace(/\D/g, '');

  if (cnpj.length !== 14) {
    return NextResponse.json(
      { error: 'CNPJ inválido. Informe exatamente 14 dígitos numéricos.' },
      { status: 400 }
    );
  }

  if (!isValidCnpjDigits(cnpj)) {
    return NextResponse.json(
      { error: 'CNPJ com dígitos verificadores inválidos.' },
      { status: 400 }
    );
  }

  const result = await fetchCnpjDirect(cnpj);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  let data = result.data;

  // Filiais (/0002, /0027, etc.) não entregam ECF própria — a Receita registra na Matriz (/0001).
  // Se não for Simples/MEI e vier sem ECF, consulta automaticamente a Matriz para herdar o regime.
  const needsMatrizEcf =
    data.opcao_pelo_simples !== true &&
    data.opcao_pelo_mei !== true &&
    data.regime_tributario.length === 0;

  if (needsMatrizEcf) {
    const matrizCnpj = computeMatrizCnpj(cnpj);
    if (matrizCnpj) {
      const matrizRes = await fetchCnpjDirect(matrizCnpj);
      if (matrizRes.ok && matrizRes.data.regime_tributario.length > 0) {
        data = {
          ...data,
          regime_tributario: matrizRes.data.regime_tributario,
          ecf_from_matriz: matrizCnpj,
        };
        memoryCache.set(cnpj, {
          expiresAt: Date.now() + CACHE_TTL_MS,
          data,
        });
      }
    }
  }

  return NextResponse.json(data, { status: 200 });
}
