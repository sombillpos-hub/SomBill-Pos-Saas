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
