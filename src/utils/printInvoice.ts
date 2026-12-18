const collectDesktopPrintCss = (): string => {
  const chunks: string[] = [];
  const desktopMediaPattern =
    /(min-width:\s*(640|768)px|width\s*>=\s*(40|48)rem)/i;

  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (
        rule instanceof CSSMediaRule &&
        desktopMediaPattern.test(rule.conditionText || rule.media.mediaText)
      ) {
        for (const inner of Array.from(rule.cssRules)) {
          chunks.push(inner.cssText);
        }
      }
    }
  }
  return chunks.join('\n');
};

export const printInvoiceDocument = (selector = '.printable-invoice-root'): void => {
  const source = document.querySelector(selector);
  if (!source) {
    window.print();
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '900px';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  const styleTags = Array.from(
    document.querySelectorAll('link[rel="stylesheet"], style'),
  )
    .map((node) => node.outerHTML)
    .join('\n');

  const desktopPrintCss = collectDesktopPrintCss();

  const clone = source.cloneNode(true) as HTMLElement;
  clone.classList.remove('hidden');
  clone.style.transform = 'none';
  clone.style.margin = '0';
  clone.style.width = '900px';
  clone.style.maxWidth = 'none';
  clone.style.boxShadow = 'none';
  clone.style.border = 'none';

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <base href="${window.location.origin}/" />
    ${styleTags}
    <style>
      @page {
        size: A4 portrait;
        margin: 8mm;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        width: 900px !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      @media print {
        ${desktopPrintCss}
        body {
          zoom: 0.78;
          width: 900px !important;
        }
        .invoice-document {
          width: 900px !important;
          max-width: none !important;
          min-height: auto !important;
          border: none !important;
          box-shadow: none !important;
          padding: 0 !important;
        }
        .invoice-document .whitespace-nowrap {
          white-space: nowrap !important;
        }
        .invoice-document th,
        .invoice-document td {
          word-break: normal !important;
          overflow-wrap: break-word !important;
        }
        tr {
          break-inside: avoid;
        }
      }
    </style>
  </head>
  <body></body>
</html>`);
  doc.close();

  doc.body.appendChild(clone);

  const triggerPrint = () => {
    const win = iframe.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  setTimeout(triggerPrint, 250);
};
