// Renders pre-formatted clinical-summary HTML. The HTML is produced by
// formatSummaryMarkdown, which escapes all interpolated values, so injecting it is safe.
export function ClinicalSummary({ html, className }: { html: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
