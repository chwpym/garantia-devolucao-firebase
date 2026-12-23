'use client';

import { Badge } from '@/components/ui/badge';
import { TableCell, TableRow } from '@/components/ui/table';
import { formatCpfCnpj } from '@/lib/utils';
import {
  CRT_DESCRIPTIONS,
  formatDateBr,
  type SupplierLookupRow,
} from '@/lib/tax-regime-types';

export function TaxRegimeRowDetails({ row }: { row: SupplierLookupRow }) {
  return (
    <TableRow className="bg-muted/20">
      <TableCell colSpan={7} className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1.5">
            <div className="font-bold text-foreground">Diagnóstico do Enquadramento</div>
            <p className="font-semibold text-primary">{row.resolved.label}</p>
            <ul className="space-y-1 text-muted-foreground list-disc pl-4">
              {row.resolved.notes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            {row.api?.cnae_fiscal_descricao && (
              <p className="text-[11px] text-muted-foreground pt-1">
                <strong>CNAE Principal:</strong> {row.api.cnae_fiscal_descricao}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-foreground">
              Histórico Receita / ECF ({row.api?.source || '—'})
            </div>
            {row.api?.ecf_from_matriz && (
              <p className="text-[11px] text-primary font-medium">
                ECF herdada automaticamente da Matriz: {formatCpfCnpj(row.api.ecf_from_matriz)}
              </p>
            )}
            {row.api ? (
              <>
                <div className="text-[11px] text-muted-foreground space-y-0.5">
                  <div>
                    <strong>Simples Nacional:</strong>{' '}
                    {row.api.opcao_pelo_simples === true
                      ? `Sim (desde ${formatDateBr(row.api.data_opcao_pelo_simples)})`
                      : row.api.opcao_pelo_simples === false
                        ? `Não${row.api.data_exclusao_do_simples ? ` (excluído em ${formatDateBr(row.api.data_exclusao_do_simples)})` : ''}`
                        : 'Não informado'}
                  </div>
                  <div>
                    <strong>MEI:</strong>{' '}
                    {row.api.opcao_pelo_mei === true
                      ? `Sim (desde ${formatDateBr(row.api.data_opcao_pelo_mei)})`
                      : 'Não'}
                  </div>
                </div>
                {row.api.regime_tributario.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {row.api.regime_tributario.slice(0, 6).map((ecf) => (
                      <Badge
                        key={`${ecf.ano}-${ecf.forma_de_tributacao}`}
                        variant="outline"
                        className="text-[10px] font-mono"
                      >
                        {ecf.ano}: {ecf.forma_de_tributacao}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Sem registros de ECF na base pública.
                  </p>
                )}
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                {row.errorMessage || 'Sem dados retornados da API.'}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-foreground">Detalhes Extraídos do XML</div>
            {row.xml ? (
              <div className="text-[11px] text-muted-foreground space-y-1">
                <div>
                  <strong>CRT:</strong>{' '}
                  {CRT_DESCRIPTIONS[row.xml.crt] || row.xml.crt || 'Não informado'}
                </div>
                <div>
                  <strong>NF-e analisadas ({row.xml.xmlCount}):</strong>{' '}
                  {row.xml.nfNumbers.slice(0, 8).join(', ')}
                  {row.xml.nfNumbers.length > 8 ? '...' : ''}
                </div>
                <div>
                  <strong>Última emissão:</strong> {formatDateBr(row.xml.dhEmi)}
                </div>
                <div>
                  <strong>Alíquotas PIS:</strong>{' '}
                  {row.xml.pisRates.length > 0
                    ? row.xml.pisRates.map((r) => `${r}%`).join(', ')
                    : 'Nenhuma destacada'}
                </div>
                <div>
                  <strong>Alíquotas COFINS:</strong>{' '}
                  {row.xml.cofinsRates.length > 0
                    ? row.xml.cofinsRates.map((r) => `${r}%`).join(', ')
                    : 'Nenhuma destacada'}
                </div>
                {row.xml.ie && (
                  <div>
                    <strong>Inscrição Estadual:</strong> {row.xml.ie}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Consulta feita apenas pelo CNPJ (sem XML importado).
              </p>
            )}
          </div>
        </div>
      </TableCell>
    </TableRow>
  );
}
