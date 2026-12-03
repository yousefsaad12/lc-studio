import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card } from '@/components/ui/primitives';
import { formatShortDate } from '@/lib/utils';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<any>(null);
  const [commitResult, setCommitResult] = React.useState<any>(null);

  const { data: batches } = useQuery({
    queryKey: ['import-batches'],
    queryFn: api.listImportBatches,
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
      queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
    },
  });

  return (
    <div className="px-6 py-8 sm:px-10">
      <div className="mb-6">
        <h1 className="font-mono text-[22px] font-semibold tracking-tight text-[#F4F4F5]">
          Settings &amp; Data
        </h1>
        <p className="mt-1 text-[13px] text-[#8B8D98]">
          Import Excel workbooks idempotently or export your tracked problems to CSV / XLSX.
        </p>
      </div>

      <div className="space-y-6">
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#5278E8]" />
            <h2 className="font-mono text-[13px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
              Excel Workbook Import &amp; Export
            </h2>
          </div>
          <p className="mt-1.5 text-[13px] text-[#8B8D98]">
            Upload <code>LeetCode (1).xlsx</code> or a NeetCode roadmap template. Imports are idempotent and never overwrite your existing edits or notes.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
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
              className="text-[12px] text-[#A1A1AA] file:mr-3 file:rounded-lg file:border file:border-[#262832] file:bg-[#14161C] file:px-3 file:py-1.5 file:font-mono file:text-[11px] file:text-[#F4F4F5] hover:file:bg-[#1B1D24]"
            />
            <a
              href="/api/imports/export?format=csv"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#262832] bg-[#060709] px-3 text-[12px] text-[#F4F4F5] hover:bg-[#14161C]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <a
              href="/api/imports/export?format=xlsx"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#262832] bg-[#060709] px-3 text-[12px] text-[#F4F4F5] hover:bg-[#14161C]"
            >
              <Download className="h-3.5 w-3.5" /> Export XLSX
            </a>
          </div>

          {previewMutation.error && (
            <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 font-mono text-[12px] text-red-400">
              {(previewMutation.error as Error).message}
            </div>
          )}

          {preview && (
            <div className="mt-4 rounded-xl border border-[#262832] bg-[#08090B] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[12px]">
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
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#1E2028] pt-3 font-mono text-[11px] sm:grid-cols-4">
                <div>Parsed: {preview.totalParsed}</div>
                <div>Existing: {preview.existingMatchCount}</div>
                <div>In-file Dups: {preview.duplicateInFileCount}</div>
                <div className="text-amber-400">Warnings: {preview.warningCount}</div>
              </div>
            </div>
          )}

          {commitResult && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 font-mono text-[12px] text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Import complete: {commitResult.summary.createdCount} created, {commitResult.summary.updatedCount} updated, {commitResult.summary.skippedCount} skipped.
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-[#22242C] bg-[#08090B] px-6 py-3 font-mono text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            Import History ({batches?.length ?? 0})
          </div>
          <div className="divide-y divide-[#1E2028]">
            {(batches ?? []).map((b: any) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 font-mono text-[12px]">
                <div>
                  <span className="text-[#F4F4F5]">{b.filename}</span>
                  <span className="ml-2 text-[#71717A]">({b.sheetName} · {b.workbookType})</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
                  <span className="text-emerald-400">+{b.createdCount}</span>
                  <span>~{b.updatedCount}</span>
                  <span className="text-[#71717A]">skip {b.skippedCount}</span>
                  <span className="text-[#52525B]">{formatShortDate(b.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
