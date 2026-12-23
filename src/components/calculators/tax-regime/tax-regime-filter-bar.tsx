'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type {
  ErpRegimeCode,
  RegimeFilterValue,
  SupplierLookupRow,
  TaxRegimeStats,
} from '@/lib/tax-regime-types';
import { TaxRegimePdfPopover } from '@/components/calculators/tax-regime/tax-regime-pdf-popover';
import { Search, AlertTriangle, Trash2, FileSpreadsheet, RefreshCw } from 'lucide-react';

interface TaxRegimeFilterBarProps {
  allRows: SupplierLookupRow[];
  stats: TaxRegimeStats;
  isRunning: boolean;
  searchFilter: string;
  onSearchFilterChange: (value: string) => void;
  regimeFilter: RegimeFilterValue;
  onRegimeFilterChange: (value: RegimeFilterValue) => void;
  hideInactive: boolean;
  onHideInactiveChange: (value: boolean) => void;
  hideDone: boolean;
  onHideDoneChange: (value: boolean) => void;
  onRetryFailed: () => void;
  onClearAll: () => void;
  onExportCsv: () => void;
  onExportPdf: (selectedCodes: ErpRegimeCode[], excludeInactive: boolean) => void;
  onExportSimplesXlsx: () => void;
}

export function TaxRegimeFilterBar({
  allRows,
  stats,
  isRunning,
  searchFilter,
  onSearchFilterChange,
  regimeFilter,
  onRegimeFilterChange,
  hideInactive,
  onHideInactiveChange,
  hideDone,
  onHideDoneChange,
  onRetryFailed,
  onClearAll,
  onExportCsv,
  onExportPdf,
  onExportSimplesXlsx,
}: TaxRegimeFilterBarProps) {
  const toggleFilter = (target: RegimeFilterValue) => {
    onRegimeFilterChange(regimeFilter === target ? 'ALL' : target);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant={regimeFilter === 'ALL' ? 'default' : 'outline'}
            size="sm"
            onClick={() => onRegimeFilterChange('ALL')}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            Todos ({stats.total})
          </Button>
          <Button
            variant={regimeFilter === '3' ? 'default' : 'outline'}
            size="sm"
            onClick={() => toggleFilter('3')}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            3 - Real ({stats.real})
          </Button>
          <Button
            variant={regimeFilter === '4' ? 'default' : 'outline'}
            size="sm"
            onClick={() => toggleFilter('4')}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            4 - Presumido ({stats.presumido})
          </Button>
          <Button
            variant={regimeFilter === 'SIMPLES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => toggleFilter('SIMPLES')}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            1/2 - Simples ({stats.simples})
          </Button>
          <Button
            variant={regimeFilter === '5' ? 'default' : 'outline'}
            size="sm"
            onClick={() => toggleFilter('5')}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            5 - MEI ({stats.mei})
          </Button>
          {stats.pf > 0 && (
            <Button
              variant={regimeFilter === '8' ? 'default' : 'outline'}
              size="sm"
              onClick={() => toggleFilter('8')}
              className="h-7 px-2.5 text-xs font-semibold"
            >
              8 - PF ({stats.pf})
            </Button>
          )}
          {stats.divergencias > 0 && (
            <Button
              variant={regimeFilter === 'DIVERGENCE' ? 'destructive' : 'outline'}
              size="sm"
              onClick={() => toggleFilter('DIVERGENCE')}
              className={cn(
                'h-7 px-2.5 text-xs font-semibold gap-1',
                regimeFilter !== 'DIVERGENCE' &&
                  'border-amber-500/40 text-amber-600 dark:text-amber-400'
              )}
            >
              <AlertTriangle className="h-3 w-3" />
              Divergências ({stats.divergencias})
            </Button>
          )}
          {stats.erpMismatch > 0 && (
            <Button
              variant={regimeFilter === 'ERP_MISMATCH' ? 'destructive' : 'outline'}
              size="sm"
              onClick={() => toggleFilter('ERP_MISMATCH')}
              className={cn(
                'h-7 px-2.5 text-xs font-semibold gap-1',
                regimeFilter !== 'ERP_MISMATCH' &&
                  'border-orange-500/40 text-orange-600 dark:text-orange-400'
              )}
            >
              <AlertTriangle className="h-3 w-3" />
              Desatualizados ERP ({stats.erpMismatch})
            </Button>
          )}
          {stats.errors > 0 && (
            <Button
              variant={regimeFilter === 'ERRORS' ? 'destructive' : 'outline'}
              size="sm"
              onClick={() => toggleFilter('ERRORS')}
              className={cn(
                'h-7 px-2.5 text-xs font-semibold gap-1',
                regimeFilter !== 'ERRORS' &&
                  'border-destructive/50 text-destructive hover:bg-destructive/10'
              )}
            >
              <AlertTriangle className="h-3 w-3" />
              Erros ({stats.errors})
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stats.errors > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={isRunning}
              onClick={onRetryFailed}
              className="h-8 text-xs font-semibold border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
            >
              <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', isRunning && 'animate-spin')} />
              Reconsultar erros ({stats.errors})
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={onExportSimplesXlsx}
            disabled={stats.simples === 0}
            title="Gera planilha .XLSX no layout de importação do ERP apenas com fornecedores do Simples Nacional (colunas D e BB)"
            className="h-8 text-xs font-semibold border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            XLSX Simples ({stats.simples})
          </Button>
          <TaxRegimePdfPopover
            rows={allRows}
            defaultExcludeInactive={hideInactive}
            onGeneratePdf={onExportPdf}
          />
          <Button variant="outline" size="sm" onClick={onExportCsv} className="h-8 text-xs font-semibold">
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            Exportar CSV
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearAll}
            className="h-8 text-xs font-semibold text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Limpar
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchFilter}
            onChange={(e) => onSearchFilterChange(e.target.value)}
            placeholder="Buscar em qualquer campo (código, razão social, CNPJ, UF, BAIXADA, Matriz, 2024, CRT...)"
            className="pl-8 h-8 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
            <Checkbox
              checked={hideDone}
              onCheckedChange={(v) => onHideDoneChange(Boolean(v))}
            />
            Só pendentes ({stats.doneCount}/{stats.total} feitos)
          </label>
          {stats.inactiveCount > 0 && (
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
              <Checkbox
                checked={hideInactive}
                onCheckedChange={(v) => onHideInactiveChange(Boolean(v))}
              />
              Ocultar Baixadas/Inaptas ({stats.inactiveCount})
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
