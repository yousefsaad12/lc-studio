import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Cpu, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input } from '@/components/ui/primitives';
import { formatShortDate } from '@/lib/utils';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<any>(null);
  const [commitResult, setCommitResult] = React.useState<any>(null);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const { data: batches } = useQuery({
    queryKey: ['import-batches'],
    queryFn: api.listImportBatches,
  });

  const { data: providersData, refetch: refetchHealth } = useQuery({
    queryKey: ['ai-providers'],
    queryFn: api.getAIProviders,
  });

  const [execPath, setExecPath] = React.useState('gemini');
  const [timeoutSec, setTimeoutSec] = React.useState('120');

  React.useEffect(() => {
    if (settings?.ai_config) {
      setExecPath(settings.ai_config.executablePath ?? 'gemini');
      setTimeoutSec(String(Math.round((settings.ai_config.timeoutMs ?? 120_000) / 1000)));
    }
  }, [settings]);

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      api.saveSetting('ai_config', {
        executablePath: execPath.trim() || 'gemini',
        timeoutMs: Math.max(10, Number.parseInt(timeoutSec, 10) || 120) * 1000,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      refetchHealth();
    },
  });

  const previewMutation = useMutation({
    mutationFn: (file: File) => api.previewWorkbook(file),
    onSuccess: (data) => {
      setPreview(data);
      setCommitResult(null);
    },
  });

  const commitMutation = useMutation({
    mutationFn: () => api.commitWorkbook(selectedFile!, preview?.selectedSheet),
    onSuccess: (data) => {
      setCommitResult(data);
      setPreview(null);
      queryClient.invalidateQueries({ queryKey: ['import-batches'] });
      queryClient.invalidateQueries({ queryKey: ['problems'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const geminiHealth = providersData?.health?.find((h: any) => h.providerId === 'gemini-cli');

  return (
    <div className="grid grid-cols-1 divide-y divide-[#292A30] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
      {/* Left: Excel Import & Export */}
      <section className="lg:col-span-7 divide-y divide-[#292A30]">
        <div className="p-5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#5278E8]" />
            <h2 className="font-mono text-[12px] font-semibold uppercase tracking-wider">
              Excel Workbook Import & Export
            </h2>
          </div>
          <p className="mt-1 text-[12px] text-[#71717A]">
            Upload <code>LeetCode (1).xlsx</code> or a NeetCode roadmap template. Imports are idempotent and never overwrite your existing edits or comments.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedFile(file);
                setPreview(null);
                setCommitResult(null);
                if (file) previewMutation.mutate(file);
              }}
              className="text-[12px] text-[#A1A1AA] file:mr-3 file:rounded-[4px] file:border file:border-[#292A30] file:bg-[#15161A] file:px-3 file:py-1 file:font-mono file:text-[11px] file:text-[#F4F4F5] hover:file:bg-[#1B1C20]"
            />
            <a
              href="/api/imports/export?format=csv"
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[#292A30] bg-[#15161A] px-2.5 text-[12px] text-[#F4F4F5] hover:bg-[#1B1C20]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <a
              href="/api/imports/export?format=xlsx"
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[#292A30] bg-[#15161A] px-2.5 text-[12px] text-[#F4F4F5] hover:bg-[#1B1C20]"
            >
              <Download className="h-3.5 w-3.5" /> Export XLSX
            </a>
          </div>

          {previewMutation.error && (
            <div className="mt-3 rounded-[4px] border border-red-500/30 bg-red-500/10 p-2.5 font-mono text-[11px] text-red-400">
              {(previewMutation.error as Error).message}
            </div>
          )}

          {preview && (
            <div className="mt-4 border border-[#292A30] bg-[#101114] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[11px]">
                  <span className="text-[#F4F4F5]">{preview.filename}</span>
                  <span className="ml-2 text-[#7A9AF2]">[{preview.detectedFormat}]</span>
                  <span className="ml-2 text-[#71717A]">Sheet: {preview.selectedSheet}</span>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={commitMutation.isPending}
                  onClick={() => commitMutation.mutate()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {commitMutation.isPending ? 'Importing...' : `Commit ${preview.totalParsed} Rows`}
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 border-t border-[#1E1F25] pt-2 font-mono text-[11px]">
                <div>Parsed: {preview.totalParsed}</div>
                <div>Existing: {preview.existingMatchCount}</div>
                <div>In-file Dups: {preview.duplicateInFileCount}</div>
                <div className="text-amber-400">Warnings: {preview.warningCount}</div>
              </div>
            </div>
          )}

          {commitResult && (
            <div className="mt-4 flex items-center gap-2 rounded-[4px] border border-emerald-500/30 bg-emerald-500/10 p-3 font-mono text-[11px] text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Import complete: {commitResult.summary.createdCount} created, {commitResult.summary.updatedCount} updated, {commitResult.summary.skippedCount} skipped.
            </div>
          )}
        </div>

        {/* Import History */}
        <div>
          <div className="border-b border-[#292A30] bg-[#101114] px-5 py-2 font-mono text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            Import History ({batches?.length ?? 0})
          </div>
          <div className="divide-y divide-[#1E1F25]">
            {(batches ?? []).map((b: any) => (
              <div key={b.id} className="flex items-center justify-between px-5 py-2.5 font-mono text-[11px]">
                <div>
                  <span className="text-[#F4F4F5]">{b.filename}</span>
                  <span className="ml-2 text-[#71717A]">({b.sheetName} · {b.workbookType})</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-[#A1A1AA]">
                  <span className="text-emerald-400">+{b.createdCount}</span>
                  <span>~{b.updatedCount}</span>
                  <span className="text-[#71717A]">skip {b.skippedCount}</span>
                  <span className="text-[#52525B]">{formatShortDate(b.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Right: AI Provider Config */}
      <section className="lg:col-span-5 p-5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#5278E8]" />
          <h2 className="font-mono text-[12px] font-semibold uppercase tracking-wider">
            AI Provider — Gemini CLI
          </h2>
        </div>
        <p className="mt-1 text-[12px] text-[#71717A]">
          Configure the local Gemini CLI executable. The tracker, analytics, and deterministic knowledge graph remain 100% functional without AI.
        </p>

        <div className="mt-4 rounded-[4px] border border-[#292A30] bg-[#101114] p-3 font-mono text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Status</span>
            <span className={geminiHealth?.available ? 'text-emerald-400' : 'text-amber-400'}>
              {geminiHealth?.available ? 'AVAILABLE' : 'UNAVAILABLE'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[#A1A1AA]">Executable</span>
            <span className="text-[#F4F4F5]">{geminiHealth?.executable ?? execPath}</span>
          </div>
          {geminiHealth?.version && (
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[#A1A1AA]">Version</span>
              <span className="text-[#71717A]">{geminiHealth.version}</span>
            </div>
          )}
          {geminiHealth?.error && (
            <div className="mt-1.5 text-[10px] text-red-400">{geminiHealth.error}</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveConfigMutation.mutate();
          }}
          className="mt-4 space-y-3"
        >
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">
              Gemini CLI Executable Path
            </label>
            <Input value={execPath} onChange={(e) => setExecPath(e.target.value)} placeholder="gemini" />
          </div>
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">
              Timeout (seconds)
            </label>
            <Input
              type="number"
              min={15}
              max={300}
              value={timeoutSec}
              onChange={(e) => setTimeoutSec(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" variant="primary" disabled={saveConfigMutation.isPending}>
              {saveConfigMutation.isPending ? 'Saving...' : 'Save & Test Connection'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
