'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { ErpRegimeCode, SupplierLookupRow } from '@/lib/tax-regime-types';
import { isRowInactive } from '@/lib/tax-regime-utils';
import { FileText, ChevronDown } from 'lucide-react';

interface TaxRegimePdfPopoverProps {
  rows: SupplierLookupRow[];
  defaultExcludeInactive: boolean;
  onGeneratePdf: (selectedCodes: ErpRegimeCode[], excludeInactive: boolean) => void;
}

interface PdfOptionGroup {
  id: string;
  label: string;
  codes: ErpRegimeCode[];
}

const PDF_GROUPS: readonly PdfOptionGroup[] = [
  { id: 'real', label: '3 - Lucro Real', codes: ['3'] },
  { id: 'presumido', label: '4 - Lucro Presumido', codes: ['4'] },
  { id: 'simples', label: '1/2 - Simples Nacional', codes: ['1', '2'] },
  { id: 'mei', label: '5 - MEI', codes: ['5'] },
  { id: 'pf', label: '8 - Pessoa Física', codes: ['8'] },
  {
    id: 'outros',
    label: 'Outros / Não identificado',
    codes: ['IMUNE_ISENTA', 'ARBITRADO', 'INDEFINIDO'],
  },
];

export function TaxRegimePdfPopover({
  rows,
  defaultExcludeInactive,
  onGeneratePdf,
}: TaxRegimePdfPopoverProps) {
  const [open, setOpen] = useState(false);
  const [excludeInactive, setExcludeInactive] = useState(defaultExcludeInactive);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({
    real: true,
    presumido: true,
    simples: true,
    mei: true,
    pf: true,
    outros: true,
  });

  const baseRows = useMemo(
    () => (excludeInactive ? rows.filter((r) => !isRowInactive(r)) : rows),
    [rows, excludeInactive]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of PDF_GROUPS) {
      counts[g.id] = baseRows.filter((r) => g.codes.includes(r.resolved.code)).length;
    }
    return counts;
  }, [baseRows]);

  const selectedCodes = useMemo(() => {
    const codes: ErpRegimeCode[] = [];
    for (const g of PDF_GROUPS) {
      if (selectedIds[g.id]) codes.push(...g.codes);
    }
    return codes;
  }, [selectedIds]);

  const selectedRowCount = useMemo(
    () => baseRows.filter((r) => selectedCodes.includes(r.resolved.code)).length,
    [baseRows, selectedCodes]
  );

  const selectAll = () => {
    setSelectedIds({
      real: true,
      presumido: true,
      simples: true,
      mei: true,
      pf: true,
      outros: true,
    });
  };

  const selectRealPresumido = () => {
    setSelectedIds({
      real: true,
      presumido: true,
      simples: false,
      mei: false,
      pf: false,
      outros: false,
    });
  };

  const handleConfirm = () => {
    if (selectedRowCount === 0) return;
    onGeneratePdf(selectedCodes, excludeInactive);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 text-xs font-semibold gap-1.5">
          <FileText className="h-3.5 w-3.5 text-rose-600" />
          Exportar PDF
          <ChevronDown className="h-3 w-3 opacity-70" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3 space-y-3">
        <div className="space-y-1">
          <p className="text-xs font-bold text-foreground">Escolha o que imprimir no PDF</p>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={selectRealPresumido}
              className="text-[11px] font-semibold text-primary hover:underline"
            >
              Só Real + Presumido
            </button>
            <span className="text-muted-foreground/50 text-[11px]">•</span>
            <button
              type="button"
              onClick={selectAll}
              className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline"
            >
              Marcar todos
            </button>
          </div>
        </div>

        <div className="space-y-2 border-y border-border/60 py-2.5">
          {PDF_GROUPS.map((g) => {
            const count = groupCounts[g.id] || 0;
            return (
              <label
                key={g.id}
                className="flex items-center justify-between gap-2 text-xs cursor-pointer select-none"
              >
                <span className="flex items-center gap-2">
                  <Checkbox
                    checked={!!selectedIds[g.id]}
                    onCheckedChange={(v) =>
                      setSelectedIds((prev) => ({ ...prev, [g.id]: Boolean(v) }))
                    }
                  />
                  <span className={count === 0 ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                    {g.label}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">({count})</span>
              </label>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
          <Checkbox
            checked={excludeInactive}
            onCheckedChange={(v) => setExcludeInactive(Boolean(v))}
          />
          Ocultar Baixadas / Inaptas no PDF
        </label>

        <Button
          size="sm"
          className="w-full h-8 text-xs font-semibold"
          disabled={selectedRowCount === 0}
          onClick={handleConfirm}
        >
          <FileText className="mr-1.5 h-3.5 w-3.5" />
          Gerar PDF ({selectedRowCount} {selectedRowCount === 1 ? 'registro' : 'registros'})
        </Button>
      </PopoverContent>
    </Popover>
  );
}
