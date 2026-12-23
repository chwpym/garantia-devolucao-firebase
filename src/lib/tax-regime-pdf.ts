import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCpfCnpj } from '@/lib/utils';
import type { SupplierLookupRow, TaxRegimeStats } from '@/lib/tax-regime-types';

/**
 * Gera um PDF em formato A4 Paisagem com a lista de fornecedores e seus regimes tributários.
 */
export function exportTaxRegimePdf(rows: SupplierLookupRow[], stats: TaxRegimeStats): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('pt-BR');

  // Cabeçalho
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Relatório de Regime Tributário de Fornecedores', 14, 15);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Gerado em ${nowStr}`, 14, 21);

  const summary = [
    `Listados: ${rows.length}`,
    `Lucro Real (3): ${stats.real}`,
    `Lucro Presumido (4): ${stats.presumido}`,
    `Simples (1/2): ${stats.simples}`,
    `MEI (5): ${stats.mei}`,
    stats.pf > 0 ? `Pessoa Física (8): ${stats.pf}` : null,
    stats.divergencias > 0 ? `Divergências: ${stats.divergencias}` : null,
  ]
    .filter(Boolean)
    .join('   |   ');

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(summary, 14, 27);

  const body = rows.map((row) => {
    const ecf = row.api?.regime_tributario?.[0];
    const ecfText =
      row.cnpj.length === 11
        ? 'Pessoa Física'
        : row.api?.opcao_pelo_mei
          ? 'MEI Ativo'
          : row.api?.opcao_pelo_simples
            ? 'Simples Ativo'
            : ecf
              ? `${ecf.ano}: ${ecf.forma_de_tributacao}${row.api?.ecf_from_matriz ? ' (Matriz)' : ''}`
              : 'Sem ECF';

    const name = row.api?.razao_social || row.xml?.xNome || row.erpName || '—';
    const uf = row.api?.uf || row.xml?.uf || '—';
    const situacao = row.api?.situacao_cadastral || '—';

    return [
      row.erpCode || '—',
      name,
      formatCpfCnpj(row.cnpj),
      uf,
      row.resolved.shortLabel,
      row.resolved.sourceSummary,
      ecfText,
      situacao,
    ];
  });

  autoTable(doc, {
    startY: 31,
    head: [
      [
        'Cód.',
        'Fornecedor / Razão Social',
        'CNPJ',
        'UF',
        'Opção ERP',
        'Origem / Cruzamento',
        'Receita / ECF',
        'Situação',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 18, fontStyle: 'bold' },
      1: { cellWidth: 68 },
      2: { cellWidth: 33 },
      3: { cellWidth: 10, halign: 'center' },
      4: { cellWidth: 42, fontStyle: 'bold' },
      5: { cellWidth: 38 },
      6: { cellWidth: 40 },
      7: { cellWidth: 20, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        // Destaca situação diferente de ATIVA em vermelho
        if (data.column.index === 7) {
          const val = String(data.cell.raw || '').toUpperCase();
          if (val !== 'ATIVA' && val !== '—') {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        // Destaca linhas com divergência em âmbar suave
        const rowObj = rows[data.row.index];
        if (rowObj?.resolved.hasDivergence) {
          data.cell.styles.fillColor = [254, 243, 199];
        }
      }
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Página ${data.pageNumber} de ${pageCount}`,
        doc.internal.pageSize.getWidth() - 14,
        doc.internal.pageSize.getHeight() - 8,
        { align: 'right' }
      );
    },
  });

  doc.save(`regime-tributario-fornecedores-${new Date().toISOString().slice(0, 10)}.pdf`);
}
