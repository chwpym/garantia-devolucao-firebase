import type { ParsedNfe } from '@/lib/nfe-parser';
import type { CnpjTaxApiResponse } from '@/app/api/cnpj/[cnpj]/route';
import { normalizeText } from '@/lib/search-utils';
import {
  cleanDigits,
  ERP_LABELS,
  type ErpRegimeCode,
  type ResolvedRegime,
  type SortDirection,
  type SupplierLookupRow,
  type TaxRegimeSortKey,
  type XmlSupplierInfo,
} from '@/lib/tax-regime-types';

export function extractXmlSupplierInfo(nfe: ParsedNfe): XmlSupplierInfo | null {
  const cnpj = cleanDigits(nfe.emit?.CNPJ || '');
  if (cnpj.length !== 14) return null;

  const pisSet = new Set<number>();
  const cofinsSet = new Set<number>();
  let realHits = 0;
  let presumidoHits = 0;
  let hasIbsCbs = (nfe.totals?.vIBS || 0) > 0 || (nfe.totals?.vCBS || 0) > 0;

  for (const item of nfe.items || []) {
    const pPis = Number(item.taxes?.pPIS || 0);
    const pCofins = Number(item.taxes?.pCOFINS || 0);
    if (pPis > 0) pisSet.add(Number(pPis.toFixed(2)));
    if (pCofins > 0) cofinsSet.add(Number(pCofins.toFixed(2)));

    if ((pPis >= 1.6 && pPis <= 1.7) || (pCofins >= 7.5 && pCofins <= 7.7)) realHits++;
    else if ((pPis >= 0.6 && pPis <= 0.7) || (pCofins >= 2.95 && pCofins <= 3.05)) presumidoHits++;

    if ((item.taxes?.vIBS || 0) > 0 || (item.taxes?.vCBS || 0) > 0) hasIbsCbs = true;
  }

  const pisCofinsHint =
    realHits > 0 && realHits >= presumidoHits
      ? 'LUCRO_REAL'
      : presumidoHits > 0
        ? 'LUCRO_PRESUMIDO'
        : null;

  const nNF = nfe.header?.nNF || 'S/N';
  return {
    cnpj,
    xNome: nfe.emit.xNome || 'Fornecedor sem nome',
    xFant: nfe.emit.xFant || undefined,
    uf: nfe.emit.enderEmit?.UF || undefined,
    municipio: nfe.emit.enderEmit?.xMun || undefined,
    ie: nfe.emit.IE || undefined,
    crt: (nfe.emit.CRT || '').trim(),
    nNF,
    dhEmi: nfe.header?.dhEmi || '',
    xmlCount: 1,
    nfNumbers: [nNF],
    pisCofinsHint,
    pisRates: Array.from(pisSet).sort((a, b) => a - b),
    cofinsRates: Array.from(cofinsSet).sort((a, b) => a - b),
    hasIbsCbs,
    totalIbs: nfe.totals?.vIBS || 0,
    totalCbs: nfe.totals?.vCBS || 0,
  };
}

export function mergeXmlSupplierInfo(
  existing: XmlSupplierInfo,
  incoming: XmlSupplierInfo
): XmlSupplierInfo {
  const incomingIsNewer =
    Boolean(incoming.dhEmi) && (!existing.dhEmi || incoming.dhEmi >= existing.dhEmi);
  const primary = incomingIsNewer ? incoming : existing;
  const secondary = incomingIsNewer ? existing : incoming;

  return {
    ...primary,
    xmlCount: existing.xmlCount + incoming.xmlCount,
    nfNumbers: Array.from(new Set([...existing.nfNumbers, ...incoming.nfNumbers])),
    pisRates: Array.from(new Set([...existing.pisRates, ...incoming.pisRates])).sort((a, b) => a - b),
    cofinsRates: Array.from(new Set([...existing.cofinsRates, ...incoming.cofinsRates])).sort((a, b) => a - b),
    pisCofinsHint: primary.pisCofinsHint || secondary.pisCofinsHint,
    hasIbsCbs: existing.hasIbsCbs || incoming.hasIbsCbs,
    totalIbs: existing.totalIbs + incoming.totalIbs,
    totalCbs: existing.totalCbs + incoming.totalCbs,
  };
}

function makeResolved(
  code: ErpRegimeCode,
  confidence: ResolvedRegime['confidence'],
  sourceSummary: string,
  notes: string[],
  hasDivergence = false
): ResolvedRegime {
  return { code, ...ERP_LABELS[code], confidence, sourceSummary, hasDivergence, notes };
}

function detectApiRegime(api?: CnpjTaxApiResponse): {
  code: ErpRegimeCode | null;
  ecfYear?: number;
  ecfText?: string;
} {
  if (!api) return { code: null };
  if (api.opcao_pelo_mei === true) return { code: '5' };
  if (api.opcao_pelo_simples === true) return { code: '1' };

  const latest = api.regime_tributario?.[0];
  if (!latest) return { code: null };
  const forma = latest.forma_de_tributacao.toUpperCase();
  if (forma.includes('REAL')) return { code: '3', ecfYear: latest.ano, ecfText: latest.forma_de_tributacao };
  if (forma.includes('PRESUMIDO')) return { code: '4', ecfYear: latest.ano, ecfText: latest.forma_de_tributacao };
  if (forma.includes('ARBITRADO')) return { code: 'ARBITRADO', ecfYear: latest.ano, ecfText: latest.forma_de_tributacao };
  if (forma.includes('IMUNE') || forma.includes('ISENT')) {
    return { code: 'IMUNE_ISENTA', ecfYear: latest.ano, ecfText: latest.forma_de_tributacao };
  }
  return { code: null };
}

export function resolveCpfRegime(): ResolvedRegime {
  return makeResolved('8', 'alta', 'CPF (Pessoa Física)', [
    'Documento com 11 dígitos (CPF) — enquadramento automático em 8 - Não contribuinte / Pessoa física (sem consulta à Receita).',
  ]);
}

export function resolveTaxRegime(xml?: XmlSupplierInfo, api?: CnpjTaxApiResponse): ResolvedRegime {
  const apiInfo = detectApiRegime(api);
  const crt = xml?.crt || '';
  const hintCode: ErpRegimeCode | null =
    xml?.pisCofinsHint === 'LUCRO_REAL'
      ? '3'
      : xml?.pisCofinsHint === 'LUCRO_PRESUMIDO'
        ? '4'
        : null;

  if (xml && api) {
    if (crt === '2') {
      const div = api.opcao_pelo_simples === false;
      return makeResolved('2', div ? 'atencao' : 'alta', div ? 'Divergência: XML × Receita' : 'XML (CRT 2) + Receita', [
        div
          ? 'XML informa CRT 2 (Excesso de Sublimite), mas a Receita indica não optante pelo Simples.'
          : 'Confirmado pelo XML (CRT 2) e optante pelo Simples na Receita Federal.',
      ], div);
    }
    if (crt === '4') {
      const div = api.opcao_pelo_mei === false;
      return makeResolved('5', div ? 'atencao' : 'alta', div ? 'Divergência: XML × Receita' : 'XML (CRT 4) + Receita', [
        div
          ? 'XML informa CRT 4 (MEI), mas o cadastro da Receita não indica MEI ativo.'
          : 'MEI confirmado no XML (CRT 4) e na Receita Federal.',
      ], div);
    }
    if (crt === '1') {
      if (api.opcao_pelo_mei === true) {
        return makeResolved('5', 'atencao', 'Atenção: XML CRT 1 × Receita MEI', [
          'XML veio com CRT 1 (Simples), porém o cadastro da Receita aponta MEI ativo (opção 5).',
        ], true);
      }
      const div = api.opcao_pelo_simples === false;
      return makeResolved('1', div ? 'atencao' : 'alta', div ? 'Divergência: XML × Receita' : 'XML (CRT 1) + Receita', [
        div
          ? 'XML informa CRT 1 (Simples Nacional), mas na Receita consta como não optante.'
          : 'Simples Nacional confirmado no XML (CRT 1) e na Receita Federal.',
      ], div);
    }
    if (crt === '3') {
      if (apiInfo.code === '1' || apiInfo.code === '5') {
        const notes = [`XML emitido com CRT 3 (Normal), mas a Receita ainda aponta ${ERP_LABELS[apiInfo.code].shortLabel}.`];
        if (hintCode) notes.push(`PIS/COFINS do XML sugere ${ERP_LABELS[hintCode].shortLabel}.`);
        return makeResolved(hintCode || 'INDEFINIDO', 'atencao', 'Divergência: XML CRT 3 × Receita Simples', notes, true);
      }
      if (apiInfo.code === '3' || apiInfo.code === '4') {
        if (hintCode && hintCode === apiInfo.code) {
          return makeResolved(apiInfo.code, 'alta', `XML + ECF ${apiInfo.ecfYear} (Confirmado)`, [
            `Confirmado em 3 camadas: XML CRT 3 + PIS/COFINS compatível + ECF ${apiInfo.ecfYear} (${apiInfo.ecfText}).`,
          ]);
        }
        if (hintCode && hintCode !== apiInfo.code) {
          return makeResolved(apiInfo.code, 'atencao', `Atenção: ECF ${apiInfo.ecfYear} × PIS/COFINS XML`, [
            `ECF ${apiInfo.ecfYear} aponta ${apiInfo.ecfText}, mas o PIS/COFINS do XML sugere ${ERP_LABELS[hintCode].shortLabel}.`,
          ], true);
        }
        return makeResolved(apiInfo.code, 'alta', `XML (CRT 3) + ECF ${apiInfo.ecfYear}`, [
          `XML informa CRT 3 (Regime Normal) e a última ECF (${apiInfo.ecfYear}) indica ${apiInfo.ecfText}.`,
        ]);
      }
      if (apiInfo.code === 'IMUNE_ISENTA' || apiInfo.code === 'ARBITRADO') {
        return makeResolved(apiInfo.code, 'media', `XML + ECF ${apiInfo.ecfYear}`, [
          `XML CRT 3 + ECF ${apiInfo.ecfYear} (${apiInfo.ecfText}).`,
        ]);
      }
      if (hintCode) {
        return makeResolved(hintCode, 'media', 'XML (CRT 3 + PIS/COFINS)', [
          `Sem histórico de ECF na Receita. Inferido como ${ERP_LABELS[hintCode].shortLabel} pelas alíquotas de PIS/COFINS do XML.`,
        ]);
      }
      return makeResolved('INDEFINIDO', 'indefinido', 'CRT 3 sem ECF/PIS-COFINS', [
        'XML informa CRT 3 (Regime Normal), mas não há histórico de ECF nem alíquota de PIS/COFINS destacada nesta nota.',
      ]);
    }
  }

  if (api) {
    if (apiInfo.code === '5') return makeResolved('5', 'alta', `Receita (${api.source})`, ['Optante pelo SIMEI (MEI) na Receita Federal.']);
    if (apiInfo.code === '1') {
      return makeResolved('1', 'alta', `Receita (${api.source})`, [
        'Optante pelo Simples Nacional. (Para confirmar Excesso de Sublimite — opção 2 — importe o XML.)',
      ]);
    }
    if (apiInfo.code) {
      return makeResolved(apiInfo.code, 'media', `ECF ${apiInfo.ecfYear} (${api.source})`, [
        `Identificado pela última ECF (${apiInfo.ecfYear}: ${apiInfo.ecfText}). Importe um XML recente para confirmar o ano atual.`,
      ]);
    }
    return makeResolved('INDEFINIDO', 'indefinido', `Receita sem ECF (${api.source})`, [
      'Não optante pelo Simples/MEI e sem histórico de ECF disponível na base aberta. Importe um XML ou confirme com o fornecedor.',
    ]);
  }

  if (xml) {
    if (crt === '1') return makeResolved('1', 'media', 'Apenas XML (CRT 1)', ['Identificado pelo XML (CRT 1 — Simples Nacional).']);
    if (crt === '2') return makeResolved('2', 'alta', 'Apenas XML (CRT 2)', ['Identificado pelo XML (CRT 2 — Excesso de Sublimite).']);
    if (crt === '4') return makeResolved('5', 'alta', 'Apenas XML (CRT 4)', ['Identificado pelo XML (CRT 4 — MEI).']);
    if (crt === '3' && hintCode) {
      return makeResolved(hintCode, 'media', 'Apenas XML (PIS/COFINS)', [
        `XML CRT 3 com indício de ${ERP_LABELS[hintCode].shortLabel} pelas alíquotas de PIS/COFINS.`,
      ]);
    }
  }

  return makeResolved('INDEFINIDO', 'indefinido', 'Aguardando dados', []);
}

export function isValidCnpj(cnpj14: string): boolean {
  const d = cleanDigits(cnpj14);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let s1 = 0;
  for (let i = 0; i < 12; i++) s1 += Number(d[i]) * w1[i];
  const d1 = s1 % 11 < 2 ? 0 : 11 - (s1 % 11);
  if (Number(d[12]) !== d1) return false;

  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let s2 = 0;
  for (let i = 0; i < 13; i++) s2 += Number(d[i]) * w2[i];
  const d2 = s2 % 11 < 2 ? 0 : 11 - (s2 % 11);
  return Number(d[13]) === d2;
}

export function isRowInactive(row: SupplierLookupRow): boolean {
  const sit = (row.api?.situacao_cadastral || '').trim().toUpperCase();
  return sit.length > 0 && sit !== 'ATIVA';
}

export function hasErpRegimeMismatch(row: SupplierLookupRow): boolean {
  const current = normalizeText(row.currentErpRegime || '');
  const resolved = row.resolved.code;
  if (!current || resolved === 'INDEFINIDO') return false;

  let erpCode: ErpRegimeCode | null = null;
  if (current.includes('mei')) erpCode = '5';
  else if (current.includes('excesso') || current.includes('sublimite')) erpCode = '2';
  else if (current.includes('simples')) erpCode = '1';
  else if (current.includes('lucro real') || current.includes('real')) erpCode = '3';
  else if (current.includes('presumido')) erpCode = '4';
  else if (current.includes('nao contribuinte') || current.includes('pessoa fisica')) erpCode = '8';

  if (!erpCode) return false;
  // Simples (1) e Simples Excesso (2) sem XML não são tratados como divergência crítica entre si
  if ((erpCode === '1' || erpCode === '2') && (resolved === '1' || resolved === '2')) {
    return false;
  }
  return erpCode !== resolved;
}

export function matchesUniversalSearch(row: SupplierLookupRow, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;

  const latestEcf = row.api?.regime_tributario?.[0];
  const haystack = normalizeText([
    row.erpCode,
    row.cnpj,
    row.api?.razao_social,
    row.api?.nome_fantasia,
    row.xml?.xNome,
    row.xml?.xFant,
    row.erpName,
    row.api?.uf || row.xml?.uf,
    row.api?.municipio || row.xml?.municipio,
    row.api?.situacao_cadastral,
    row.personType,
    row.currentErpRegime,
    row.resolved.label,
    row.resolved.sourceSummary,
    row.xml?.crt ? `crt ${row.xml.crt}` : '',
    latestEcf ? `${latestEcf.ano} ${latestEcf.forma_de_tributacao}` : '',
    row.api?.ecf_from_matriz ? `matriz ${row.api.ecf_from_matriz}` : '',
    row.done ? 'concluido atualizado' : 'pendente',
    row.resolved.hasDivergence ? 'divergencia' : '',
    hasErpRegimeMismatch(row) ? 'desatualizado erp' : '',
    row.status === 'error' ? `erro ${row.errorMessage || ''}` : '',
  ]);

  return haystack.includes(q);
}

export function sortSupplierRows(
  rows: SupplierLookupRow[],
  sortKey: TaxRegimeSortKey,
  sortDir: SortDirection
): SupplierLookupRow[] {
  if (sortKey === 'default') return rows;
  const factor = sortDir === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'erpCode') {
      cmp = (a.erpCode || 'ZZZZZZ').localeCompare(b.erpCode || 'ZZZZZZ', 'pt-BR', { numeric: true });
    } else if (sortKey === 'name') {
      const nameA = a.api?.razao_social || a.xml?.xNome || a.erpName || a.cnpj;
      const nameB = b.api?.razao_social || b.xml?.xNome || b.erpName || b.cnpj;
      cmp = nameA.localeCompare(nameB, 'pt-BR');
    } else if (sortKey === 'regime') {
      cmp = a.resolved.label.localeCompare(b.resolved.label, 'pt-BR', { numeric: true });
    } else if (sortKey === 'source') {
      cmp = a.resolved.sourceSummary.localeCompare(b.resolved.sourceSummary, 'pt-BR');
    } else if (sortKey === 'situacao') {
      const sitA = a.api?.situacao_cadastral || (a.cnpj.length === 11 ? 'PF' : 'ZZZ');
      const sitB = b.api?.situacao_cadastral || (b.cnpj.length === 11 ? 'PF' : 'ZZZ');
      cmp = sitA.localeCompare(sitB, 'pt-BR');
    } else if (sortKey === 'done') {
      cmp = Number(Boolean(a.done)) - Number(Boolean(b.done));
    }
    return cmp * factor;
  });
}
