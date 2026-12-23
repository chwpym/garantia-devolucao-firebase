import { formatCpfCnpj } from '@/lib/utils';
import type { CnpjTaxApiResponse } from '@/app/api/cnpj/[cnpj]/route';

export type ErpRegimeCode =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '8'
  | 'IMUNE_ISENTA'
  | 'ARBITRADO'
  | 'INDEFINIDO';

export type RegimeFilterValue =
  | 'ALL'
  | 'SIMPLES'
  | '3'
  | '4'
  | '5'
  | '8'
  | 'DIVERGENCE'
  | 'ERP_MISMATCH'
  | 'ERRORS';

export type TaxRegimeSortKey =
  | 'default'
  | 'erpCode'
  | 'name'
  | 'regime'
  | 'source'
  | 'situacao'
  | 'done';

export type SortDirection = 'asc' | 'desc';

export interface XmlSupplierInfo {
  cnpj: string;
  xNome: string;
  xFant?: string;
  uf?: string;
  municipio?: string;
  ie?: string;
  crt: string;
  nNF: string;
  dhEmi: string;
  xmlCount: number;
  nfNumbers: string[];
  pisCofinsHint: 'LUCRO_REAL' | 'LUCRO_PRESUMIDO' | null;
  pisRates: number[];
  cofinsRates: number[];
  hasIbsCbs: boolean;
  totalIbs: number;
  totalCbs: number;
}

export interface ResolvedRegime {
  code: ErpRegimeCode;
  label: string;
  shortLabel: string;
  confidence: 'alta' | 'media' | 'atencao' | 'indefinido';
  sourceSummary: string;
  hasDivergence: boolean;
  notes: string[];
}

export interface ImportedSupplierMeta {
  cnpj: string;
  erpCode?: string;
  erpName?: string;
  personType?: string;
  currentErpRegime?: string;
}

export interface SupplierLookupRow {
  cnpj: string;
  status: 'idle' | 'loading' | 'done' | 'error';
  errorMessage?: string;
  done?: boolean;
  erpCode?: string;
  erpName?: string;
  personType?: string;
  currentErpRegime?: string;
  xml?: XmlSupplierInfo;
  api?: CnpjTaxApiResponse;
  resolved: ResolvedRegime;
}

export interface TaxRegimeStats {
  total: number;
  simples: number;
  real: number;
  presumido: number;
  mei: number;
  pf: number;
  divergencias: number;
  erpMismatch: number;
  errors: number;
  doneCount: number;
  inactiveCount: number;
}

export const ERP_LABELS: Record<ErpRegimeCode, { label: string; shortLabel: string }> = {
  '1': { label: '1 - Simples Nacional', shortLabel: '1 - Simples Nacional' },
  '2': {
    label: '2 - Simples Nacional - Excesso de Sublimite da Receita Bruta',
    shortLabel: '2 - Simples (Excesso Sublimite)',
  },
  '3': { label: '3 - Lucro Real', shortLabel: '3 - Lucro Real' },
  '4': { label: '4 - Lucro Presumido', shortLabel: '4 - Lucro Presumido' },
  '5': { label: '5 - MEI', shortLabel: '5 - MEI' },
  '8': {
    label: '8 - Não contribuinte / Pessoa física',
    shortLabel: '8 - Pessoa Física',
  },
  IMUNE_ISENTA: { label: 'Imune / Isenta (ECF)', shortLabel: 'Imune / Isenta' },
  ARBITRADO: { label: 'Lucro Arbitrado (ECF)', shortLabel: 'Lucro Arbitrado' },
  INDEFINIDO: { label: 'Não identificado', shortLabel: 'Não identificado' },
};

export const CRT_DESCRIPTIONS: Record<string, string> = {
  '1': 'CRT 1 — Simples Nacional',
  '2': 'CRT 2 — Simples Nacional (Excesso de Sublimite)',
  '3': 'CRT 3 — Regime Normal (Real / Presumido)',
  '4': 'CRT 4 — MEI',
};

export function cleanDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

export function extractCnpjsFromText(text: string): string[] {
  const matches = text.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const digits = cleanDigits(m);
    if (digits.length === 14) unique.add(digits);
  }
  return Array.from(unique);
}

export function formatDateBr(raw?: string | null): string {
  if (!raw) return '—';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
}

export function getRegimeBadgeStyle(code: ErpRegimeCode): string {
  switch (code) {
    case '1':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case '2':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case '3':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
    case '4':
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30';
    case '5':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case '8':
      return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
    case 'IMUNE_ISENTA':
    case 'ARBITRADO':
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
    default:
      return 'bg-muted text-muted-foreground border-border';
  }
}

export function buildTaxRegimeCsv(rows: SupplierLookupRow[]): string {
  const header = [
    'Código ERP', 'CNPJ', 'Razão Social', 'Tipo Pessoa', 'UF',
    'Opção ERP (Regime Tributário)', 'Regime Atual no Arquivo',
    'Origem / Confiança', 'Divergência', 'CRT XML', 'Indício PIS/COFINS XML',
    'Última ECF (Ano)', 'Última ECF (Regime)', 'ECF via Matriz',
    'Simples Nacional (RFB)', 'MEI (RFB)', 'Situação Cadastral',
    'Possui IBS/CBS no XML', 'Observações',
  ];
  const esc = (v: string | number | boolean | undefined | null) =>
    `"${String(v ?? '').replace(/"/g, '""')}"`;

  const lines = rows.map((row) => {
    const ecf = row.api?.regime_tributario?.[0];
    return [
      row.erpCode || '',
      formatCpfCnpj(row.cnpj),
      row.api?.razao_social || row.xml?.xNome || row.erpName || '',
      row.personType || '',
      row.api?.uf || row.xml?.uf || '',
      row.resolved.label,
      row.currentErpRegime || '',
      row.resolved.sourceSummary,
      row.resolved.hasDivergence ? 'SIM' : 'NÃO',
      row.xml?.crt || '',
      row.xml?.pisCofinsHint === 'LUCRO_REAL'
        ? 'Lucro Real (1,65% / 7,60%)'
        : row.xml?.pisCofinsHint === 'LUCRO_PRESUMIDO'
          ? 'Lucro Presumido (0,65% / 3,00%)'
          : '',
      ecf?.ano || '',
      ecf?.forma_de_tributacao || '',
      row.api?.ecf_from_matriz ? formatCpfCnpj(row.api.ecf_from_matriz) : '',
      row.api?.opcao_pelo_simples === true ? 'SIM' : row.api?.opcao_pelo_simples === false ? 'NÃO' : '',
      row.api?.opcao_pelo_mei === true ? 'SIM' : row.api?.opcao_pelo_mei === false ? 'NÃO' : '',
      row.api?.situacao_cadastral || '',
      row.xml ? (row.xml.hasIbsCbs ? 'SIM' : 'NÃO') : '',
      row.resolved.notes.join(' | '),
    ].map(esc).join(';');
  });

  return '\uFEFF' + [header.map(esc).join(';'), ...lines].join('\r\n');
}
