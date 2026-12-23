'use client';

import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useTaxRegimeLookup } from '@/hooks/use-tax-regime-lookup';
import { TaxRegimeInputPanel } from '@/components/calculators/tax-regime/tax-regime-input-panel';
import { TaxRegimeResultsTable } from '@/components/calculators/tax-regime/tax-regime-results-table';
import { Loader2, X } from 'lucide-react';

export default function TaxRegimeLookupCalculator() {
  const {
    rows,
    filteredRows,
    stats,
    loadedNfeCount,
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
    retryCnpj,
    retryFailedRows,
    toggleRowDone,
    removeRow,
    clearAll,
    cancelBatch,
    exportCsv,
    exportPdf,
    exportSimplesXlsx,
  } = useTaxRegimeLookup();

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <TaxRegimeInputPanel
          isRunning={batchProgress.running}
          loadedNfeCount={loadedNfeCount}
          onLookupSingleCnpj={lookupSingleCnpj}
          onLookupBatchCnpjs={lookupBatchCnpjs}
          onImportCnpjListFile={importCnpjListFile}
          onImportXmlFiles={importXmlFiles}
          onImportLoadedNfes={importLoadedNfes}
        />

        {batchProgress.running && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/20 animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
              <span className="text-xs font-semibold text-foreground">
                Consultando fornecedores na Receita/ECF: {batchProgress.completed} de {batchProgress.total}...
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={cancelBatch}
              className="h-7 text-xs text-destructive hover:bg-destructive/10"
            >
              <X className="mr-1 h-3.5 w-3.5" /> Parar
            </Button>
          </div>
        )}

        {rows.length > 0 && (
          <TaxRegimeResultsTable
            allRows={rows}
            rows={filteredRows}
            stats={stats}
            isRunning={batchProgress.running}
            searchFilter={searchFilter}
            onSearchFilterChange={setSearchFilter}
            regimeFilter={regimeFilter}
            onRegimeFilterChange={setRegimeFilter}
            hideInactive={hideInactive}
            onHideInactiveChange={setHideInactive}
            hideDone={hideDone}
            onHideDoneChange={setHideDone}
            sortKey={sortKey}
            sortDir={sortDir}
            onToggleSort={toggleSort}
            onToggleRowDone={toggleRowDone}
            onRetryCnpj={retryCnpj}
            onRetryFailed={retryFailedRows}
            onRemoveRow={removeRow}
            onClearAll={clearAll}
            onExportCsv={exportCsv}
            onExportPdf={exportPdf}
            onExportSimplesXlsx={exportSimplesXlsx}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
