import * as XLSX from 'xlsx';
import {
  cleanDigits,
  extractCnpjsFromText,
  type ImportedSupplierMeta,
} from '@/lib/tax-regime-types';

export interface FileImportOptions {
  onlySuppliers: boolean;
  onlyWithoutRegime: boolean;
  includeCpfs: boolean;
}

export interface FileImportResult {
  items: ImportedSupplierMeta[];
  totalDetected: number;
  skippedByPersonType: number;
  skippedWithRegime: number;
  skippedCpf: number;
  isStructuredReport: boolean;
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // Se houver caractere de substituição (U+FFFD), redecodifica em Windows-1252 (padrão de relatórios legados)
  if (utf8.includes('\uFFFD')) {
    return new TextDecoder('windows-1252').decode(buffer);
  }
  return utf8;
}

interface FixedWidthColumns {
  codeStart: number;
  nameStart: number;
  regimeStart: number;
  docStart: number;
  typeStart: number;
}

function detectFixedWidthHeader(lines: string[]): FixedWidthColumns | null {
  for (const line of lines.slice(0, 30)) {
    const lower = line.toLowerCase();
    const docIdx = lower.indexOf('cnpj/cpf');
    const typeIdx = lower.indexOf('tipo de pessoa');
    if (docIdx > 0 && typeIdx > docIdx) {
      const nameIdx = lower.indexOf('nome');
      const regimeIdx = lower.indexOf('regime tribut');
      return {
        codeStart: 0,
        nameStart: nameIdx > 0 ? nameIdx : 8,
        regimeStart: regimeIdx > 0 ? regimeIdx : -1,
        docStart: docIdx,
        typeStart: typeIdx,
      };
    }
  }
  return null;
}

function parseStructuredLines(
  lines: string[],
  cols: FixedWidthColumns,
  options: FileImportOptions
): FileImportResult {
  const byCnpj = new Map<string, ImportedSupplierMeta>();
  let totalDetected = 0;
  let skippedByPersonType = 0;
  let skippedWithRegime = 0;
  let skippedCpf = 0;

  for (const line of lines) {
    if (line.length < cols.docStart + 11) continue;
    const code = line.slice(cols.codeStart, cols.nameStart).trim();
    if (!/^\d{3,10}$/.test(code)) continue;

    // Extrai documento na região da coluna Cnpj/cpf (tolerando pequeno deslocamento)
    const docRegion = line.slice(Math.max(0, cols.docStart - 4), cols.typeStart);
    const docMatch = docRegion.match(/\d{11,14}/);
    if (!docMatch) continue;

    const docDigits = cleanDigits(docMatch[0]);
    const isCpf = docDigits.length === 11;
    const isCnpj = docDigits.length === 14;
    if (!isCpf && !isCnpj) continue;

    if (isCpf && !options.includeCpfs) {
      skippedCpf++;
      continue;
    }

    const personType = line.slice(cols.typeStart).trim();
    const nameEnd = cols.regimeStart > cols.nameStart ? cols.regimeStart : cols.docStart;
    const erpName = line.slice(cols.nameStart, nameEnd).trim();
    const currentErpRegime =
      cols.regimeStart > 0
        ? line.slice(cols.regimeStart, Math.max(cols.regimeStart, cols.docStart - 4)).trim()
        : '';

    totalDetected++;

    if (options.onlySuppliers && personType && !personType.toLowerCase().includes('fornecedor')) {
      skippedByPersonType++;
      continue;
    }

    if (options.onlyWithoutRegime && currentErpRegime.length > 0) {
      skippedWithRegime++;
      continue;
    }

    if (!byCnpj.has(docDigits)) {
      byCnpj.set(docDigits, {
        cnpj: docDigits,
        erpCode: code,
        erpName: erpName || undefined,
        personType: personType || undefined,
        currentErpRegime: currentErpRegime || undefined,
      });
    }
  }

  return {
    items: Array.from(byCnpj.values()),
    totalDetected,
    skippedByPersonType,
    skippedWithRegime,
    skippedCpf,
    isStructuredReport: true,
  };
}

/**
 * Extrai CNPJs e metadados de relatórios .txt, .csv, .xls ou .xlsx.
 * Detecta automaticamente relatórios tabulares de cadastro (com Código, Regime Tributário, Cnpj/cpf e Tipo De Pessoa)
 * e também funciona com planilhas ou textos livres contendo CNPJs em qualquer coluna.
 */
export async function extractSuppliersFromFile(
  file: File,
  options: FileImportOptions
): Promise<FileImportResult> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.txt') || lowerName.endsWith('.csv')) {
    const buffer = await file.arrayBuffer();
    const text = decodeTextBuffer(buffer);
    const lines = text.split(/\r?\n/);

    const cols = detectFixedWidthHeader(lines);
    if (cols) {
      return parseStructuredLines(lines, cols, options);
    }

    const cnpjs = extractCnpjsFromText(text);
    return {
      items: cnpjs.map((cnpj) => ({ cnpj })),
      totalDetected: cnpjs.length,
      skippedByPersonType: 0,
      skippedWithRegime: 0,
      skippedCpf: 0,
      isStructuredReport: false,
    };
  }

  if (lowerName.endsWith('.xls') || lowerName.endsWith('.xlsx')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', raw: false });

    // 1. Verifica se é um relatório de largura fixa exportado dentro da coluna A
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    if (firstSheet) {
      const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
        header: 1,
        defval: '',
        raw: false,
      });
      const colALines = sheetRows
        .map((r) => (Array.isArray(r) && r.length > 0 ? String(r[0] ?? '') : ''))
        .filter((s) => s.length > 0);

      const cols = detectFixedWidthHeader(colALines);
      if (cols) {
        return parseStructuredLines(colALines, cols, options);
      }
    }

    // 2. Planilha genérica: varre todas as abas e células buscando CNPJs
    const unique = new Set<string>();
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        raw: false,
      });

      for (const row of rows) {
        if (!Array.isArray(row)) continue;
        for (const cell of row) {
          if (cell === null || cell === undefined) continue;
          const str = String(cell).trim();
          if (!str) continue;

          const matches = extractCnpjsFromText(str);
          for (const cnpj of matches) unique.add(cnpj);

          if (matches.length === 0 && /^[\d.\-\/\s]+$/.test(str)) {
            const digits = cleanDigits(str);
            if (digits.length >= 12 && digits.length <= 14) {
              unique.add(digits.padStart(14, '0'));
            }
          }
        }
      }
    }

    const items = Array.from(unique).map((cnpj) => ({ cnpj }));
    return {
      items,
      totalDetected: items.length,
      skippedByPersonType: 0,
      skippedWithRegime: 0,
      skippedCpf: 0,
      isStructuredReport: false,
    };
  }

  throw new Error('Formato não suportado. Use arquivos .txt, .csv, .xls ou .xlsx.');
}
