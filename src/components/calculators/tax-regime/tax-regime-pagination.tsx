'use client';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TaxRegimePaginationProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function TaxRegimePagination({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: TaxRegimePaginationProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border/60 text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>
          Mostrando <strong className="text-foreground">{startIdx}–{endIdx}</strong> de{' '}
          <strong className="text-foreground">{totalItems}</strong>
        </span>
        <span className="text-muted-foreground/40">•</span>
        <div className="flex items-center gap-1.5">
          <span>Por página:</span>
          <Select
            value={String(pageSize)}
            onValueChange={(val) => {
              onPageSizeChange(Number(val));
              onPageChange(1);
            }}
          >
            <SelectTrigger className="h-7 w-[68px] text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={String(opt)} className="text-xs font-semibold">
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs font-semibold"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          title="Primeira página"
        >
          &lt;&lt;
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs font-semibold"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          &lt; Ant
        </Button>
        <span className="px-2 text-xs text-muted-foreground whitespace-nowrap">
          Pág <strong className="text-foreground">{safePage}</strong> de{' '}
          <strong className="text-foreground">{totalPages}</strong>
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs font-semibold"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Próx &gt;
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs font-semibold"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(totalPages)}
          title="Última página"
        >
          &gt;&gt;
        </Button>
      </div>
    </div>
  );
}
