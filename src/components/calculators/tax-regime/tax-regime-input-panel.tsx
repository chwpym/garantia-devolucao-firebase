'use client';

import { useState, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn, formatCpfCnpj } from '@/lib/utils';
import { extractCnpjsFromText, getRegimeBadgeStyle } from '@/lib/tax-regime-types';
import type { FileImportOptions } from '@/lib/tax-regime-file-import';
import {
  Search,
  Upload,
  FileCode2,
  Building2,
  ExternalLink,
  ListChecks,
  Info,
  FileSpreadsheet,
  BookOpen,
} from 'lucide-react';

interface TaxRegimeInputPanelProps {
  isRunning: boolean;
  loadedNfeCount: number;
  onLookupSingleCnpj: (cnpj: string) => Promise<boolean>;
  onLookupBatchCnpjs: (text: string) => Promise<boolean>;
  onImportCnpjListFile: (file: File, options: FileImportOptions) => Promise<void>;
  onImportXmlFiles: (files: FileList | File[]) => Promise<void>;
  onImportLoadedNfes: () => Promise<void>;
}

const ERP_LEGEND_ITEMS = [
  { code: '1' as const, label: 'Simples Nacional' },
  { code: '2' as const, label: 'Simples - Excesso Sublimite' },
  { code: '3' as const, label: 'Lucro Real' },
  { code: '4' as const, label: 'Lucro Presumido' },
  { code: '5' as const, label: 'MEI' },
  { code: '8' as const, label: 'Não contribuinte / Pessoa física' },
];

export function TaxRegimeInputPanel({
  isRunning,
  loadedNfeCount,
  onLookupSingleCnpj,
  onLookupBatchCnpjs,
  onImportCnpjListFile,
  onImportXmlFiles,
  onImportLoadedNfes,
}: TaxRegimeInputPanelProps) {
  const [singleCnpj, setSingleCnpj] = useState('');
  const [batchCnpjsText, setBatchCnpjsText] = useState('');
  const [onlySuppliers, setOnlySuppliers] = useState(true);
  const [onlyWithoutRegime, setOnlyWithoutRegime] = useState(true);
  const [includeCpfs, setIncludeCpfs] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cnpjFileInputRef = useRef<HTMLInputElement>(null);

  const handleSingleSubmit = async () => {
    const ok = await onLookupSingleCnpj(singleCnpj);
    if (ok) setSingleCnpj('');
  };

  const handleBatchSubmit = async () => {
    const ok = await onLookupBatchCnpjs(batchCnpjsText);
    if (ok) setBatchCnpjsText('');
  };

  const detectedBatchCount = batchCnpjsText.trim()
    ? extractCnpjsFromText(batchCnpjsText).length
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-8 border-border shadow-sm rounded-2xl">
        <CardContent className="p-4 space-y-3">
          <Tabs defaultValue="xml" className="w-full">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <TabsList className="grid grid-cols-2 w-full sm:w-auto">
                <TabsTrigger value="xml" className="text-xs font-semibold gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5" />
                  Importar XML (Individual ou Lote)
                </TabsTrigger>
                <TabsTrigger value="cnpj" className="text-xs font-semibold gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  Consultar por CNPJ (1 ou Lote)
                </TabsTrigger>
              </TabsList>

              {loadedNfeCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isRunning}
                  onClick={onImportLoadedNfes}
                  className="h-8 text-xs font-semibold border-primary/30 text-primary hover:bg-primary/5"
                >
                  <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                  Usar {loadedNfeCount} XML(s) já carregados
                </Button>
              )}
            </div>

            <TabsContent value="xml" className="mt-0">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) onImportXmlFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all',
                  isDragging
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:border-primary/50 hover:bg-muted/30'
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xml"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      onImportXmlFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Arraste 1 ou vários arquivos XML de NF-e aqui (ou clique para selecionar)
                  </p>
                  <p className="text-xs text-muted-foreground max-w-lg">
                    A ferramenta lê o <strong>CRT</strong> e <strong>PIS/COFINS</strong> de cada XML, agrupa fornecedores repetidos e consulta automaticamente o CNPJ na Receita/ECF.
                  </p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="cnpj" className="mt-0 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={singleCnpj}
                    onChange={(e) => setSingleCnpj(formatCpfCnpj(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSingleSubmit();
                    }}
                    placeholder="Digite um CNPJ (ex: 00.000.000/0001-00) e pressione Enter"
                    className="pl-9 h-9 text-sm font-mono"
                    maxLength={18}
                  />
                </div>
                <Button
                  onClick={handleSingleSubmit}
                  disabled={isRunning}
                  size="sm"
                  className="h-9 px-4 font-semibold"
                >
                  <Search className="mr-1.5 h-4 w-4" />
                  Consultar CNPJ
                </Button>
              </div>

              <div className="space-y-2 pt-1 border-t border-border/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Ou cole vários CNPJs em lote (um por linha, vírgula ou direto de uma planilha):
                  </label>
                  {detectedBatchCount > 0 && (
                    <span className="text-[11px] font-bold text-primary">
                      {detectedBatchCount} CNPJ(s) detectado(s)
                    </span>
                  )}
                </div>
                <Textarea
                  value={batchCnpjsText}
                  onChange={(e) => setBatchCnpjsText(e.target.value)}
                  placeholder={'33.000.167/0001-01\n00.000.000/0001-91\n...'}
                  className="min-h-[76px] text-xs font-mono resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={cnpjFileInputRef}
                      type="file"
                      accept=".txt,.csv,.xls,.xlsx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          onImportCnpjListFile(file, {
                            onlySuppliers,
                            onlyWithoutRegime,
                            includeCpfs,
                          });
                          e.target.value = '';
                        }
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRunning}
                      onClick={() => cnpjFileInputRef.current?.click()}
                      className="h-8 text-xs font-semibold"
                    >
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                      Importar arquivo (.TXT, .CSV, .XLS, .XLSX)
                    </Button>

                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={onlySuppliers}
                        onCheckedChange={(v) => setOnlySuppliers(Boolean(v))}
                      />
                      Somente Fornecedores
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={onlyWithoutRegime}
                        onCheckedChange={(v) => setOnlyWithoutRegime(Boolean(v))}
                      />
                      Somente sem Regime
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={includeCpfs}
                        onCheckedChange={(v) => setIncludeCpfs(Boolean(v))}
                      />
                      Incluir CPFs (opção 8)
                    </label>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isRunning || !batchCnpjsText.trim()}
                    onClick={handleBatchSubmit}
                    className="h-8 text-xs font-semibold"
                  >
                    <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                    Consultar Lote de CNPJs
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card className="lg:col-span-4 border-border shadow-sm rounded-2xl bg-muted/20">
        <CardContent className="p-4 flex flex-col justify-between h-full gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                <Info className="h-3.5 w-3.5 text-primary" />
                Mapa de Opções do ERP
              </div>
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[11px] font-semibold gap-1 border-primary/30 text-primary hover:bg-primary/10"
                  >
                    <BookOpen className="h-3 w-3" />
                    Cola Rápida
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                  <DialogHeader>
                    <DialogTitle className="text-base font-bold">
                      Cola Rápida — Consulta do Simples Nacional (Reforma Tributária)
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-border overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-muted/50 border-b border-border">
                            <th className="p-2 font-bold">No site do Simples Nacional</th>
                            <th className="p-2 font-bold">O que marcar no ERP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          <tr>
                            <td className="p-2"><strong>Simples:</strong> Optante + <strong>SIMEI:</strong> Enquadrado</td>
                            <td className="p-2 font-semibold text-amber-600 dark:text-amber-400">5 - MEI</td>
                          </tr>
                          <tr>
                            <td className="p-2"><strong>Simples:</strong> Optante + <strong>IBS/CBS:</strong> Não optante</td>
                            <td className="p-2 font-semibold text-emerald-600 dark:text-emerald-400">
                              1 - Simples Nacional + checkbox IBS/CBS <u>DESMARCADO</u>
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2"><strong>Simples:</strong> Optante + <strong>IBS/CBS:</strong> Optante</td>
                            <td className="p-2 font-semibold text-teal-600 dark:text-teal-400">
                              1 - Simples Nacional + checkbox IBS/CBS <u>MARCADO</u> (Híbrido)
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2"><strong>Simples:</strong> NÃO optante</td>
                            <td className="p-2 font-semibold text-blue-600 dark:text-blue-400">
                              3 - Lucro Real ou 4 - Lucro Presumido (checkbox fica travado)
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2"><strong>Pessoa Física (CPF)</strong></td>
                            <td className="p-2 font-semibold text-cyan-600 dark:text-cyan-400">
                              8 - Não contribuinte / Pessoa física
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="rounded-lg bg-muted/40 border border-border/60 p-3 space-y-1.5 text-[11px] text-muted-foreground leading-relaxed">
                      <p>
                        <strong className="text-foreground">Filiais:</strong> a opção pelo Simples Nacional e a ECF da Receita valem para a <strong>Matriz e todas as filiais</strong>.
                      </p>
                      <p>
                        <strong className="text-foreground">Simples tradicional vs. Híbrido:</strong> <em>Não optante</em> pelo Regime Regular de IBS/CBS significa que a empresa paga tudo dentro do DAS (checkbox desmarcado). Só marque o checkbox de Simples Híbrido se aparecer <strong>Optante</strong> para IBS/CBS.
                      </p>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
            <div className="space-y-1 text-xs">
              {ERP_LEGEND_ITEMS.map((item) => (
                <div key={item.code} className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn('text-[10px] font-bold', getRegimeBadgeStyle(item.code))}
                  >
                    {item.code}
                  </Badge>
                  <span className="text-foreground/90 font-medium">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 space-y-1.5">
            <p className="text-[11px] text-muted-foreground leading-snug">
              <strong>Reforma Tributária (IBS/CBS):</strong> para confirmar se um fornecedor do Simples optou pelo regime regular (híbrido), consulte no portal oficial:
            </p>
            <a
              href="https://www8.receita.fazenda.gov.br/SimplesNacional/aplicacoes.aspx?id=21"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Portal do Simples Nacional (Consulta Optantes)
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
