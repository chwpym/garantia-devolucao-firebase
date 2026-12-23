'use client';

import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useNfeStore } from '@/store/use-nfe-store';
import { parseNfeXml, type ParsedNfe } from '@/lib/nfe-parser';
import type { CnpjTaxApiResponse } from '@/app/api/cnpj/[cnpj]/route';
import {
  extractSuppliersFromFile,
  type FileImportOptions,
} from '@/lib/tax-regime-file-import';
import { exportTaxRegimePdf } from '@/lib/tax-regime-pdf';
import { exportErpSimplesXlsx } from '@/lib/tax-regime-erp-xlsx';
import {
  buildTaxRegimeCsv,
  cleanDigits,
  extractCnpjsFromText,
  type ErpRegimeCode,
  type ImportedSupplierMeta,
  type RegimeFilterValue,
  type SortDirection,
  type SupplierLookupRow,
  type TaxRegimeSortKey,
  type XmlSupplierInfo,
} from '@/lib/tax-regime-types';
import {
  extractXmlSupplierInfo,
  hasErpRegimeMismatch,
  isRowInactive,
  isValidCnpj,
  matchesUniversalSearch,
  mergeXmlSupplierInfo,
  resolveCpfRegime,
  resolveTaxRegime,
  sortSupplierRows,
} from '@/lib/tax-regime-utils';

const STORAGE_KEY = 'synergia:tax-regime-lookup:v1';

export interface BatchProgressState {
  running: boolean;
  completed: number;
  total: number;
}

export function useTaxRegimeLookup() {
  const { toast } = useToast();
  const { allNfes } = useNfeStore();

  const [rows, setRows] = useState<SupplierLookupRow[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilterValue>('ALL');
  const [hideInactive, setHideInactive] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [sortKey, setSortKey] = useState<TaxRegimeSortKey>('default');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [batchProgress, setBatchProgress] = useState<BatchProgressState>({
    running: false,
    completed: 0,
    total: 0,
  });

  const cancelBatchRef = useRef(false);

  // Restaura histórico salvo no navegador ao abrir a ferramenta
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SupplierLookupRow[];
        if (Array.isArray(parsed)) {
          setRows(
            parsed.map((row) => ({
              ...row,
              status:
                row.cnpj.length === 11
                  ? 'done'
                  : row.status === 'loading'
                    ? row.api
                      ? 'done'
                      : 'idle'
                    : row.status,
              resolved:
                row.cnpj.length === 11
                  ? resolveCpfRegime()
                  : resolveTaxRegime(row.xml, row.api),
            }))
          );
        }
      }
    } catch {
      // Ignora storage corrompido
    } finally {
      setHydrated(true);
    }
  }, []);

  // Salva automaticamente no navegador sempre que a lista mudar
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
    } catch {
      // Ignora quota cheia do navegador
    }
  }, [rows, hydrated]);

  const fetchSingleCnpj = useCallback(
    async (
      cnpj: string
    ): Promise<{ ok: true; data: CnpjTaxApiResponse } | { ok: false; error: string }> => {
      if (!isValidCnpj(cnpj)) {
        return { ok: false, error: 'CNPJ com dígitos verificadores inválidos.' };
      }
      try {
        const res = await fetch(`/api/cnpj/${cnpj}`);
        const data = (await res.json()) as CnpjTaxApiResponse & { error?: string };
        if (!res.ok) {
          return { ok: false, error: data?.error || `Erro HTTP ${res.status}` };
        }
        return { ok: true, data };
      } catch {
        return { ok: false, error: 'Falha de rede ao consultar a API.' };
      }
    },
    []
  );

  const runBatchApiLookups = useCallback(
    async (cnpjsToFetch: string[]) => {
      const uniqueList = Array.from(new Set(cnpjsToFetch));
      if (uniqueList.length === 0) return;

      cancelBatchRef.current = false;
      setBatchProgress({ running: true, completed: 0, total: uniqueList.length });

      setRows((prev) =>
        prev.map((row) =>
          uniqueList.includes(row.cnpj)
            ? { ...row, status: 'loading', errorMessage: undefined }
            : row
        )
      );

      let completed = 0;
      let cursor = 0;
      const concurrency = 2;

      const worker = async () => {
        while (cursor < uniqueList.length) {
          if (cancelBatchRef.current) break;
          const cnpj = uniqueList[cursor++];
          const result = await fetchSingleCnpj(cnpj);

          setRows((prev) =>
            prev.map((row) => {
              if (row.cnpj !== cnpj) return row;
              if (result.ok) {
                return {
                  ...row,
                  status: 'done',
                  api: result.data,
                  errorMessage: undefined,
                  resolved: resolveTaxRegime(row.xml, result.data),
                };
              }
              return {
                ...row,
                status: 'error',
                errorMessage: result.error,
                resolved: resolveTaxRegime(row.xml, row.api),
              };
            })
          );

          completed++;
          setBatchProgress({ running: true, completed, total: uniqueList.length });

          if (cursor < uniqueList.length && !cancelBatchRef.current) {
            await new Promise((r) => setTimeout(r, 280));
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, uniqueList.length) }, () => worker())
      );

      setBatchProgress((prev) => ({ ...prev, running: false }));
    },
    [fetchSingleCnpj]
  );

  const lookupSingleCnpj = useCallback(
    async (rawInput: string): Promise<boolean> => {
      const digits = cleanDigits(rawInput);
      if (digits.length !== 14 && digits.length !== 11) {
        toast({
          variant: 'destructive',
          title: 'Documento inválido',
          description: 'Digite um CNPJ (14 números) ou CPF (11 números).',
        });
        return false;
      }

      const isCpf = digits.length === 11;
      setRows((prev) => {
        if (prev.some((r) => r.cnpj === digits)) return prev;
        return [
          {
            cnpj: digits,
            status: isCpf ? 'done' : 'loading',
            resolved: isCpf ? resolveCpfRegime() : resolveTaxRegime(undefined, undefined),
          },
          ...prev,
        ];
      });

      if (!isCpf) await runBatchApiLookups([digits]);
      return true;
    },
    [runBatchApiLookups, toast]
  );

  const lookupBatchCnpjs = useCallback(
    async (rawText: string): Promise<boolean> => {
      const cnpjs = extractCnpjsFromText(rawText);
      if (cnpjs.length === 0) {
        toast({
          variant: 'destructive',
          title: 'Nenhum CNPJ encontrado',
          description: 'Cole um ou mais CNPJs válidos (14 dígitos, com ou sem pontuação).',
        });
        return false;
      }

      const toFetch: string[] = [];
      setRows((prev) => {
        const map = new Map(prev.map((r) => [r.cnpj, r]));
        for (const cnpj of cnpjs) {
          const existing = map.get(cnpj);
          if (!existing) {
            map.set(cnpj, {
              cnpj,
              status: 'loading',
              resolved: resolveTaxRegime(undefined, undefined),
            });
            toFetch.push(cnpj);
          } else if (!existing.api) {
            toFetch.push(cnpj);
          }
        }
        return Array.from(map.values());
      });

      toast({
        title: `${cnpjs.length} CNPJ(s) adicionado(s)`,
        description:
          toFetch.length > 0
            ? `Consultando ${toFetch.length} fornecedor(es) na Receita/ECF...`
            : 'Todos já estavam consultados na lista.',
      });

      if (toFetch.length > 0) await runBatchApiLookups(toFetch);
      return true;
    },
    [runBatchApiLookups, toast]
  );

  const processParsedNfes = useCallback(
    async (nfes: ParsedNfe[]) => {
      const xmlByCnpj = new Map<string, XmlSupplierInfo>();
      let skipped = 0;

      for (const nfe of nfes) {
        const info = extractXmlSupplierInfo(nfe);
        if (!info) {
          skipped++;
          continue;
        }
        const existing = xmlByCnpj.get(info.cnpj);
        xmlByCnpj.set(info.cnpj, existing ? mergeXmlSupplierInfo(existing, info) : info);
      }

      if (xmlByCnpj.size === 0) {
        toast({
          variant: 'destructive',
          title: 'Nenhum fornecedor encontrado',
          description: 'Verifique se os arquivos são XMLs válidos de NF-e (modelo 55).',
        });
        return;
      }

      const cnpjsToQuery: string[] = [];
      setRows((prev) => {
        const map = new Map(prev.map((r) => [r.cnpj, r]));
        for (const [cnpj, xmlInfo] of xmlByCnpj.entries()) {
          const existing = map.get(cnpj);
          if (existing) {
            const mergedXml = existing.xml
              ? mergeXmlSupplierInfo(existing.xml, xmlInfo)
              : xmlInfo;
            map.set(cnpj, {
              ...existing,
              xml: mergedXml,
              resolved: resolveTaxRegime(mergedXml, existing.api),
            });
            if (!existing.api) cnpjsToQuery.push(cnpj);
          } else {
            map.set(cnpj, {
              cnpj,
              status: 'loading',
              xml: xmlInfo,
              resolved: resolveTaxRegime(xmlInfo, undefined),
            });
            cnpjsToQuery.push(cnpj);
          }
        }
        return Array.from(map.values());
      });

      toast({
        title: `${xmlByCnpj.size} fornecedor(es) extraído(s) de ${nfes.length - skipped} XML(s)`,
        description:
          cnpjsToQuery.length > 0
            ? 'Cruzando automaticamente com a base da Receita/ECF...'
            : 'Cruzamento atualizado com os dados já consultados.',
      });

      if (cnpjsToQuery.length > 0) await runBatchApiLookups(cnpjsToQuery);
    },
    [runBatchApiLookups, toast]
  );

  const importXmlFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files).filter((f) => f.name.toLowerCase().endsWith('.xml'));
      if (fileArray.length === 0) {
        toast({
          variant: 'destructive',
          title: 'Arquivo inválido',
          description: 'Selecione arquivos no formato .xml de NF-e.',
        });
        return;
      }

      const parsed: ParsedNfe[] = [];
      let failed = 0;
      for (const file of fileArray) {
        try {
          parsed.push(parseNfeXml(await file.text()));
        } catch {
          failed++;
        }
      }

      if (failed > 0 && parsed.length > 0) {
        toast({
          title: `${failed} arquivo(s) ignorado(s)`,
          description: 'Alguns XMLs não eram NF-e válidas (ex.: eventos/CC-e).',
        });
      }

      if (parsed.length > 0) {
        await processParsedNfes(parsed);
      } else {
        toast({
          variant: 'destructive',
          title: 'Erro ao ler XMLs',
          description: 'Nenhum arquivo continha uma estrutura válida de NF-e (<infNFe>).',
        });
      }
    },
    [processParsedNfes, toast]
  );

  const importSupplierMetas = useCallback(
    async (items: ImportedSupplierMeta[], summaryDesc?: string) => {
      const toFetch: string[] = [];
      setRows((prev) => {
        const map = new Map(prev.map((r) => [r.cnpj, r]));
        for (const item of items) {
          // Se o mesmo Código ERP voltou com um CNPJ corrigido diferente, remove o registro antigo com erro/obsoleto
          if (item.erpCode) {
            for (const [oldCnpj, oldRow] of map.entries()) {
              if (oldRow.erpCode === item.erpCode && oldCnpj !== item.cnpj) {
                map.delete(oldCnpj);
              }
            }
          }

          const isCpf = item.cnpj.length === 11;
          const existing = map.get(item.cnpj);
          if (!existing) {
            map.set(item.cnpj, {
              cnpj: item.cnpj,
              status: isCpf ? 'done' : 'loading',
              erpCode: item.erpCode,
              erpName: item.erpName,
              personType: item.personType,
              currentErpRegime: item.currentErpRegime,
              resolved: isCpf ? resolveCpfRegime() : resolveTaxRegime(undefined, undefined),
            });
            if (!isCpf) toFetch.push(item.cnpj);
          } else {
            map.set(item.cnpj, {
              ...existing,
              erpCode: item.erpCode || existing.erpCode,
              erpName: item.erpName || existing.erpName,
              personType: item.personType || existing.personType,
              currentErpRegime: item.currentErpRegime || existing.currentErpRegime,
            });
            if (!isCpf && !existing.api) toFetch.push(item.cnpj);
          }
        }
        return Array.from(map.values());
      });

      toast({
        title: `${items.length} registro(s) importado(s)`,
        description:
          summaryDesc ||
          (toFetch.length > 0
            ? `Consultando ${toFetch.length} CNPJ(s) na Receita/ECF...`
            : 'Registros prontos na lista.'),
      });

      if (toFetch.length > 0) await runBatchApiLookups(toFetch);
    },
    [runBatchApiLookups, toast]
  );

  const importCnpjListFile = useCallback(
    async (file: File, options: FileImportOptions) => {
      try {
        const res = await extractSuppliersFromFile(file, options);
        if (res.items.length === 0) {
          toast({
            variant: 'destructive',
            title: 'Nenhum CNPJ selecionado',
            description: res.isStructuredReport
              ? `Encontrados ${res.totalDetected} CNPJs no relatório, mas todos foram filtrados (${res.skippedByPersonType} não-fornecedor, ${res.skippedWithRegime} já preenchidos).`
              : `Não encontramos CNPJs válidos em "${file.name}".`,
          });
          return;
        }

        const parts: string[] = [];
        if (res.skippedByPersonType > 0) parts.push(`${res.skippedByPersonType} cliente(s) ignorado(s)`);
        if (res.skippedWithRegime > 0) parts.push(`${res.skippedWithRegime} já preenchido(s) ignorado(s)`);
        const extra = parts.length > 0 ? ` (${parts.join(', ')})` : '';

        await importSupplierMetas(
          res.items,
          `Consultando ${res.items.length} CNPJ(s) na Receita/ECF${extra}...`
        );
      } catch (err) {
        toast({
          variant: 'destructive',
          title: 'Erro ao ler arquivo',
          description:
            err instanceof Error ? err.message : 'Verifique se o arquivo é .txt, .csv, .xls ou .xlsx.',
        });
      }
    },
    [importSupplierMetas, toast]
  );

  const importLoadedNfes = useCallback(async () => {
    if (allNfes.length > 0) await processParsedNfes(allNfes);
  }, [allNfes, processParsedNfes]);

  const removeRow = useCallback((cnpj: string) => {
    setRows((prev) => prev.filter((r) => r.cnpj !== cnpj));
  }, []);

  const toggleRowDone = useCallback((cnpj: string) => {
    setRows((prev) =>
      prev.map((r) => (r.cnpj === cnpj ? { ...r, done: !r.done } : r))
    );
  }, []);

  const retryFailedRows = useCallback(async () => {
    const failedCnpjs = rows.filter((r) => r.status === 'error').map((r) => r.cnpj);
    if (failedCnpjs.length === 0) return;
    await runBatchApiLookups(failedCnpjs);
  }, [rows, runBatchApiLookups]);

  const toggleSort = useCallback((key: TaxRegimeSortKey) => {
    setSortKey((prevKey) => {
      if (prevKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prevKey;
      }
      setSortDir('asc');
      return key;
    });
  }, []);

  const clearAll = useCallback(() => {
    cancelBatchRef.current = true;
    setBatchProgress({ running: false, completed: 0, total: 0 });
    setRows([]);
  }, []);

  const cancelBatch = useCallback(() => {
    cancelBatchRef.current = true;
  }, []);

  const exportCsv = useCallback(() => {
    if (rows.length === 0) return;
    const blob = new Blob([buildTaxRegimeCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `regime-tributario-fornecedores-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'Planilha CSV exportada!',
      description: `${rows.length} fornecedor(es) pronto(s) para abrir no Excel.`,
    });
  }, [rows, toast]);

  const stats = useMemo(() => {
    const counts = {
      total: rows.length,
      simples: 0,
      real: 0,
      presumido: 0,
      mei: 0,
      pf: 0,
      divergencias: 0,
      erpMismatch: 0,
      errors: 0,
      doneCount: 0,
      inactiveCount: 0,
    };
    for (const r of rows) {
      if (r.resolved.code === '1' || r.resolved.code === '2') counts.simples++;
      else if (r.resolved.code === '3') counts.real++;
      else if (r.resolved.code === '4') counts.presumido++;
      else if (r.resolved.code === '5') counts.mei++;
      else if (r.resolved.code === '8') counts.pf++;
      if (r.resolved.hasDivergence) counts.divergencias++;
      if (hasErpRegimeMismatch(r)) counts.erpMismatch++;
      if (r.status === 'error') counts.errors++;
      if (r.done) counts.doneCount++;
      if (isRowInactive(r)) counts.inactiveCount++;
    }
    return counts;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const matched = rows.filter((row) => {
      if (hideInactive && isRowInactive(row)) return false;
      if (hideDone && row.done) return false;
      if (regimeFilter === 'DIVERGENCE' && !row.resolved.hasDivergence) return false;
      if (regimeFilter === 'ERP_MISMATCH' && !hasErpRegimeMismatch(row)) return false;
      if (regimeFilter === 'ERRORS' && row.status !== 'error') return false;
      if (regimeFilter === 'SIMPLES' && row.resolved.code !== '1' && row.resolved.code !== '2') return false;
      if (
        regimeFilter !== 'ALL' &&
        regimeFilter !== 'DIVERGENCE' &&
        regimeFilter !== 'ERP_MISMATCH' &&
        regimeFilter !== 'ERRORS' &&
        regimeFilter !== 'SIMPLES' &&
        row.resolved.code !== regimeFilter
      ) {
        return false;
      }
      return matchesUniversalSearch(row, searchFilter);
    });
    return sortSupplierRows(matched, sortKey, sortDir);
  }, [rows, hideInactive, hideDone, regimeFilter, searchFilter, sortKey, sortDir]);

  const exportPdf = useCallback(
    (selectedCodes?: ErpRegimeCode[], excludeInactive?: boolean) => {
      let target =
        selectedCodes && selectedCodes.length > 0
          ? rows.filter((r) => selectedCodes.includes(r.resolved.code))
          : filteredRows.length > 0
            ? filteredRows
            : rows;

      if (excludeInactive) {
        target = target.filter((r) => !isRowInactive(r));
      }

      target = sortSupplierRows(target, sortKey, sortDir);
      if (target.length === 0) return;

      const pdfStats = {
        total: target.length,
        simples: target.filter((r) => r.resolved.code === '1' || r.resolved.code === '2').length,
        real: target.filter((r) => r.resolved.code === '3').length,
        presumido: target.filter((r) => r.resolved.code === '4').length,
        mei: target.filter((r) => r.resolved.code === '5').length,
        pf: target.filter((r) => r.resolved.code === '8').length,
        divergencias: target.filter((r) => r.resolved.hasDivergence).length,
        erpMismatch: target.filter((r) => hasErpRegimeMismatch(r)).length,
        errors: target.filter((r) => r.status === 'error').length,
        doneCount: target.filter((r) => r.done).length,
        inactiveCount: target.filter((r) => isRowInactive(r)).length,
      };

      exportTaxRegimePdf(target, pdfStats);
      toast({
        title: 'PDF gerado com sucesso!',
        description: `${target.length} registro(s) exportado(s) em A4 paisagem.`,
      });
    },
    [filteredRows, rows, sortDir, sortKey, toast]
  );

  const exportSimplesXlsx = useCallback(() => {
    const count = exportErpSimplesXlsx(rows);
    if (count === 0) {
      toast({
        variant: 'destructive',
        title: 'Nenhum optante do Simples na lista',
        description: 'Apenas fornecedores com opção 1 ou 2 (Simples Nacional) entram nesta planilha.',
      });
      return;
    }
    toast({
      title: 'Planilha .XLSX do Simples gerada!',
      description: `${count} fornecedor(es) do Simples Nacional exportado(s) (colunas D e BB).`,
    });
  }, [rows, toast]);

  return {
    rows,
    filteredRows,
    stats,
    loadedNfeCount: allNfes.length,
    batchProgress,
    searchFilter,
    setSearchFilter,
    regimeFilter,
    setRegimeFilter,
    hideInactive,
    setHideInactive,
    hideDone,
    setHideDone,
    sortKey,
    sortDir,
    toggleSort,
    lookupSingleCnpj,
    lookupBatchCnpjs,
    importCnpjListFile,
    importXmlFiles,
    importLoadedNfes,
    retryCnpj: (cnpj: string) => runBatchApiLookups([cnpj]),
    retryFailedRows,
    toggleRowDone,
    removeRow,
    clearAll,
    cancelBatch,
    exportCsv,
    exportPdf,
    exportSimplesXlsx,
  };
}
