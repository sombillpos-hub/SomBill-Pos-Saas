/** Prints a SomBill print page in a same-origin iframe (zero popup blocker issues). */
export function printDocument(path: string): Promise<void> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    // Keep non-zero width and avoid visibility:hidden so Chrome/Safari/Brave lay out and print the 80mm receipt
    iframe.style.cssText =
      'position:fixed;right:0;bottom:0;width:80mm;height:1px;border:0;opacity:0;pointer-events:none';
    const done = () => {
      window.removeEventListener('message', onMsg);
      setTimeout(() => iframe.remove(), 800);
      resolve();
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source === iframe.contentWindow && e.data === 'sombill-printed') done();
    };
    window.addEventListener('message', onMsg);
    setTimeout(done, 45000);
    iframe.src = `${path}${path.includes('?') ? '&' : '?'}autoprint=1`;
    document.body.appendChild(iframe);
  });
}

/** Prints raw HTML in a same-origin hidden iframe (never blocked by popup blockers). */
export function printHtml(html: string, width = '80mm'): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = `position:fixed;right:0;bottom:0;width:${width};height:1px;border:0;opacity:0;pointer-events:none`;
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    window.print();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.focus();
  setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  }, 150);
}
