import * as XLSX from 'xlsx';
import type { SupplierLookupRow } from '@/lib/tax-regime-types';

/**
 * Cabeçalho canônico de 71 colunas (A até BS) compatível com a planilha de importação
 * de cadastro de pessoas do ERP. Na atualização, colunas em branco são ignoradas pelo ERP;
 * apenas a coluna D (CNPJ\CPF) e a coluna BB (Optante Simples Nacional) são preenchidas.
 */
const ERP_PEOPLE_HEADERS: readonly string[] = [
  'Código Antigo',
  'Nome da Pessoa',
  'Fantasia',
  'CNPJ\\CPF',
  'Inscrição Municipal',
  'Inscrição Estadual',
  'Endereço',
  'Endereço Número',
  'Bairro',
  'Cidade',
  'Estado',
  'CEP',
  'País',
  'Região',
  'Cidade Natal',
  'Telefone 1',
  'Telefone 2',
  'Celular',
  'Celular 2',
  'Data de Nascimento',
  'Filiação Pai',
  'Filiação Mãe',
  'Renda Mensal',
  'Data de Cadastro',
  'Forma de Pagamento',
  'Endereço de Cobrança',
  'Número de Cobrança',
  'Bairro de Cobrança',
  'Cidade de Cobrança',
  'CEP de Cobrança',
  'Estado de Cobrança',
  'Desconto Especial',
  'Desconto Especial de Serviços',
  'Empresa',
  'Telefone da Empresa',
  'Data de Admissão',
  'Estado Civil',
  'Nome Conjugue',
  'Função do Conjugue',
  'Data do Casamento',
  'Renda do Conjugue',
  'Empresa do Conjugue',
  'Telefone da Empresa do Conjugue',
  'Valor da Maior Compra',
  'Data da Última Compra',
  'Suframa',
  'Registro Geral (R.G.)',
  'Data Emissão R.G.',
  'Órgão Emissor ',
  'E-Mail',
  'E-mail Nota Fiscal Eletrônica',
  'Home Page',
  'Tipo Cadastro',
  'Optante Simples Nacional',
  'Observações',
  'Sexo',
  'Referência Bancária',
  'Referência Pessoal 1',
  'Referência Pessoal 2',
  'Referência Comerciais',
  'Limite',
  'Limite Mensal',
  'Situação Cliente',
  'Data Maior Compra',
  'Valor Última Compra',
  'Valor Acumulado de Todas  as Compras',
  'Atividade',
  'Contato 1',
  'Contato 2',
  'Vendedor',
  'Vendedor Externo',
];

const COL_CNPJ_INDEX = 3; // Coluna D
const COL_SIMPLES_INDEX = 53; // Coluna BB

/**
 * Filtra apenas fornecedores identificados como Simples Nacional (opções 1 ou 2)
 * e gera o arquivo .XLSX pronto para atualização em lote no ERP (somente colunas D e BB preenchidas).
 * Retorna a quantidade de registros exportados.
 */
export function exportErpSimplesXlsx(rows: SupplierLookupRow[]): number {
  const simplesRows = rows.filter(
    (r) => r.resolved.code === '1' || r.resolved.code === '2'
  );

  if (simplesRows.length === 0) return 0;

  const sheetData: string[][] = [Array.from(ERP_PEOPLE_HEADERS)];

  for (const row of simplesRows) {
    const line = new Array<string>(ERP_PEOPLE_HEADERS.length).fill('');
    line[COL_CNPJ_INDEX] = row.cnpj;
    line[COL_SIMPLES_INDEX] = 'Sim';
    sheetData.push(line);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Plan1');

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `importacao-erp-simples-nacional-${dateStr}.xlsx`);
  return simplesRows.length;
}
