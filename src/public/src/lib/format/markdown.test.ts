import { describe, expect, it } from "vitest";
import { escapeHtml, formatInlineMarkdown, formatSummaryMarkdown } from "./markdown.js";

describe("escapeHtml", () => {
  it("escapes HTML-significant characters", () => {
    expect(escapeHtml(`<img src=x onerror=alert(1)>`)).toBe("&lt;img src=x onerror=alert(1)&gt;");
    expect(escapeHtml(`"&'`)).toBe("&quot;&amp;&#39;");
  });
});

describe("formatInlineMarkdown", () => {
  it("bolds **text** while escaping the rest", () => {
    expect(formatInlineMarkdown("**CRITICAL:** chest pain <x>")).toBe("<strong>CRITICAL:</strong> chest pain &lt;x&gt;");
  });
});

describe("formatSummaryMarkdown", () => {
  it("renders headings, bullets, and paragraphs without unsafe HTML", () => {
    const html = formatSummaryMarkdown(
      "**Clinical Status Note**\n\n**Risk Signals**\n* **CRITICAL:** severe chest pain <img src=x onerror=alert(1)>.",
    );
    expect(html).toContain('<div class="clinical-summary-heading"><strong>Clinical Status Note</strong></div>');
    expect(html).toContain("<ul>");
    expect(html).toContain("<li><strong>CRITICAL:</strong> severe chest pain &lt;img src=x onerror=alert(1)&gt;.</li>");
    expect(html).not.toContain("<img");
  });

  it("wraps plain lines in paragraphs", () => {
    expect(formatSummaryMarkdown("Stable.")).toBe("<p>Stable.</p>");
  });
});
