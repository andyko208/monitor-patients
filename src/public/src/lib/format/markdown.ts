// Clinical-summary markdown -> safe HTML. Ported verbatim from the prototype so
// rendering (and its XSS escaping) is unchanged. Output is injected via
// dangerouslySetInnerHTML, so escapeHtml must run on every interpolated value.

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatInlineMarkdown(value: string): string {
  return escapeHtml(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

export function formatSummaryMarkdown(value: string): string {
  const lines = value.split(/\r?\n/);
  const html: string[] = [];
  let inList = false;

  function closeList(): void {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    const heading = line.match(/^\*\*(.+)\*\*$/);
    if (heading) {
      closeList();
      html.push(`<div class="clinical-summary-heading"><strong>${escapeHtml(heading[1])}</strong></div>`);
      continue;
    }

    const bullet = line.match(/^[*-]\s+(.*)$/);
    if (bullet) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${formatInlineMarkdown(bullet[1])}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${formatInlineMarkdown(line)}</p>`);
  }

  closeList();
  return html.join("");
}
