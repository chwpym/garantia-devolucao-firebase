'use client';

import { useState, Fragment } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import { cn, formatCpfCnpj } from '@/lib/utils';
import {
  getRegimeBadgeStyle,
  type ErpRegimeCode,
  type RegimeFilterValue,
  type SupplierLookupRow,
  type TaxRegimeStats,
} from '@/lib/tax-regime-types';
import { TaxRegimeFilterBar } from '@/components/calculators/tax-regime/tax-regime-filter-bar';
import { TaxRegimeRowDetails } from '@/components/calculators/tax-regime/tax-regime-row-details';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';

interface TaxRegimeResultsTableProps {
  allRows: SupplierLookupRow[];
  rows: SupplierLookupRow[];
  stats: TaxRegimeStats;
  searchFilter: string;
  onSearchFilterChange: (value: string) => void;
  regimeFilter: RegimeFilterValue;
  onRegimeFilterChange: (value: RegimeFilterValue) => void;
  onRetryCnpj: (cnpj: string) => void;
  onRemoveRow: (cnpj: string) => void;
  onClearAll: () => void;
  onExportCsv: () => void;
  onExportPdf: (selectedCodes: ErpRegimeCode[]) => void;
  onExportSimplesXlsx: () => void;
}

export function TaxRegimeResultsTable({
  allRows,
  rows,
  stats,
  searchFilter,
  onSearchFilterChange,
  regimeFilter,
  onRegimeFilterChange,
  onRetryCnpj,
  onRemoveRow,
  onClearAll,
  onExportCsv,
  onExportPdf,
  onExportSimplesXlsx,
}: TaxRegimeResultsTableProps) {
  const { toast } = useToast();
  const [expandedCnpjs, setExpandedCnpjs] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, label: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast({ title: `${label} copiado!`, description: text });
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  return (
    <Card className="border-border shadow-sm rounded-2xl overflow-hidden">
      <CardContent className="p-4 space-y-3">
        <TaxRegimeFilterBar
          allRows={allRows}
          stats={stats}
          searchFilter={searchFilter}
          onSearchFilterChange={onSearchFilterChange}
          regimeFilter={regimeFilter}
          onRegimeFilterChange={onRegimeFilterChange}
          onClearAll={onClearAll}
          onExportCsv={onExportCsv}
          onExportPdf={onExportPdf}
          onExportSimplesXlsx={onExportSimplesXlsx}
        />

        <div className="rounded-xl border border-border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="w-[36px]" />
                <TableHead className="text-xs font-bold">Fornecedor / CNPJ</TableHead>
                <TableHead className="text-xs font-bold">Opção para o ERP</TableHead>
                <TableHead className="text-xs font-bold">Origem & Cruzamento</TableHead>
                <TableHead className="text-xs font-bold">XML (CRT / PIS-COFINS)</TableHead>
                <TableHead className="text-xs font-bold">Receita / Última ECF</TableHead>
                <TableHead className="text-xs font-bold text-right w-[100px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                    Nenhum fornecedor corresponde ao filtro atual.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const isExpanded = !!expandedCnpjs[row.cnpj];
                  const latestEcf = row.api?.regime_tributario?.[0];
                  const displayName =
                    row.api?.razao_social || row.xml?.xNome || row.erpName || 'Consultando...';
                  const displayUf = row.api?.uf || row.xml?.uf || '';

                  return (
                    <Fragment key={row.cnpj}>
                      <TableRow
                        className={cn(
                          'hover:bg-muted/30 transition-colors',
                          row.resolved.hasDivergence && 'bg-amber-500/5'
                        )}
                      >
                        <TableCell className="p-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() =>
                              setExpandedCnpjs((prev) => ({ ...prev, [row.cnpj]: !prev[row.cnpj] }))
                            }
                          >
                            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </Button>
                        </TableCell>

                        <TableCell className="py-2.5">
                          <div className="space-y-0.5 max-w-[280px]">
                            <div className="flex items-center gap-1.5">
                              {row.erpCode && (
                                <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0 h-4 shrink-0">
                                  {row.erpCode}
                                </Badge>
                              )}
                              <span className="text-xs font-semibold text-foreground truncate" title={displayName}>
                                {displayName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground">
                              <span>{formatCpfCnpj(row.cnpj)}</span>
                              {displayUf && (
                                <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">
                                  {displayUf}
                                </Badge>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopy(row.cnpj, 'CNPJ', `cnpj-${row.cnpj}`)}
                                className="hover:text-primary transition-colors"
                                title="Copiar CNPJ sem pontuação"
                              >
                                {copiedKey === `cnpj-${row.cnpj}` ? (
                                  <Check className="h-3 w-3 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-2.5">
                          {row.status === 'loading' && !row.xml ? (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Consultando...
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={cn('text-xs font-bold px-2.5 py-0.5 whitespace-nowrap', getRegimeBadgeStyle(row.resolved.code))}
                              >
                                {row.resolved.shortLabel}
                              </Badge>
                              {row.status === 'loading' && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="py-2.5">
                          <div className="flex items-center gap-1.5 text-xs">
                            {row.resolved.confidence === 'alta' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                            {row.resolved.confidence === 'media' && <Info className="h-3.5 w-3.5 text-blue-500 shrink-0" />}
                            {row.resolved.confidence === 'atencao' && <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                            {row.resolved.confidence === 'indefinido' && <HelpCircle className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                            <span
                              className={cn(
                                'text-[11px] font-medium',
                                row.resolved.hasDivergence ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-muted-foreground'
                              )}
                            >
                              {row.resolved.sourceSummary}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-2.5">
                          {row.xml ? (
                            <div className="space-y-0.5 text-[11px]">
                              <div className="font-semibold text-foreground">
                                CRT {row.xml.crt || '—'}{' '}
                                <span className="text-muted-foreground font-normal">
                                  ({row.xml.xmlCount} NF{row.xml.xmlCount > 1 ? 's' : ''})
                                </span>
                              </div>
                              {row.xml.pisCofinsHint && (
                                <div className="text-muted-foreground">
                                  PIS/COFINS:{' '}
                                  <span className="font-semibold text-foreground">
                                    {row.xml.pisCofinsHint === 'LUCRO_REAL' ? '1,65% / 7,6%' : '0,65% / 3%'}
                                  </span>
                                </div>
                              )}
                              {row.xml.hasIbsCbs && (
                                <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
                                  IBS/CBS no XML
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground/60">Sem XML</span>
                          )}
                        </TableCell>

                        <TableCell className="py-2.5">
                          {row.status === 'error' ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="text-[11px] text-destructive font-medium cursor-help underline decoration-dotted">
                                  Erro na consulta
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs text-xs">{row.errorMessage}</TooltipContent>
                            </Tooltip>
                          ) : row.api ? (
                            <div className="space-y-0.5 text-[11px]">
                              {row.api.opcao_pelo_mei ? (
                                <span className="font-semibold text-amber-600 dark:text-amber-400">MEI Ativo</span>
                              ) : row.api.opcao_pelo_simples ? (
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Simples Ativo</span>
                              ) : latestEcf ? (
                                <div className="space-y-0.5">
                                  <span className="font-semibold text-foreground">
                                    {latestEcf.ano}: {latestEcf.forma_de_tributacao}
                                  </span>
                                  {row.api.ecf_from_matriz && (
                                    <div className="text-[10px] text-primary font-medium">
                                      via Matriz ({formatCpfCnpj(row.api.ecf_from_matriz)})
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Sem ECF</span>
                              )}
                              {row.api.situacao_cadastral && (
                                <div
                                  className={cn(
                                    'text-[10px] uppercase',
                                    row.api.situacao_cadastral.toUpperCase() === 'ATIVA'
                                      ? 'text-muted-foreground'
                                      : 'text-destructive font-bold'
                                  )}
                                >
                                  Situação: {row.api.situacao_cadastral}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground/60">—</span>
                          )}
                        </TableCell>

                        <TableCell className="py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => handleCopy(row.resolved.label, 'Regime Tributário', `reg-${row.cnpj}`)}
                                >
                                  {copiedKey === `reg-${row.cnpj}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="text-xs">Copiar opção do ERP</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={row.status === 'loading'}
                                  onClick={() => onRetryCnpj(row.cnpj)}
                                >
                                  <RefreshCw className={cn('h-3.5 w-3.5', row.status === 'loading' && 'animate-spin')} />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="text-xs">Reconsultar Receita/ECF</TooltipContent>
                            </Tooltip>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => onRemoveRow(row.cnpj)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>

                      {isExpanded && <TaxRegimeRowDetails row={row} />}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
