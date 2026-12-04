import { useMutation } from '@tanstack/react-query'
import { ApiError, apiGetDownload, seg } from '../../lib/api-client'

type ExportFormat = 'json' | 'csv'

export function RunExportButtons({ runId }: { runId: string }) {
  const exportMutation = useMutation({
    mutationFn: async (format: ExportFormat) =>
      apiGetDownload(
        `/runs/${seg(runId)}/export`,
        format,
        `run-${runId}.${format}`,
      ),
  })

  return (
    <section
      aria-label="Export run results"
      className="flex flex-wrap items-center gap-2"
    >
      <span className="mr-1 text-sm font-medium text-[var(--color-dark-slate)]">
        Export:
      </span>
      {(['json', 'csv'] as const).map((format) => (
        <button
          key={format}
          type="button"
          disabled={exportMutation.isPending}
          onClick={() => exportMutation.mutate(format)}
          className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] px-3 py-1.5 text-sm font-medium text-[var(--color-dark-slate)] hover:bg-[var(--color-flash-white)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {exportMutation.isPending && exportMutation.variables === format
            ? `Preparing ${format.toUpperCase()}…`
            : `Export ${format.toUpperCase()}`}
        </button>
      ))}
      {exportMutation.isError ? (
        <p role="alert" className="w-full text-sm text-[var(--color-status-danger)]">
          {exportMutation.error instanceof ApiError
            ? exportMutation.error.message
            : 'The export could not be downloaded.'}
        </p>
      ) : null}
    </section>
  )
}
