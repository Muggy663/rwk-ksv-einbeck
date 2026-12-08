/**
 * Druckt ein HTML-Dokument über ein unsichtbares iframe statt über window.open.
 * Grund: In der iPhone-Homescreen-App (und bei Popup-Blockern) öffnet window.open keine
 * beschreibbare Seite, der Druck blieb leer. Gedruckt wird erst nach dem Laden (Bilder, Logos).
 */
export function druckeHtml(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  let gedruckt = false;
  const aufraeumen = () => setTimeout(() => iframe.remove(), 60_000);
  iframe.onload = () => {
    if (gedruckt) return;
    gedruckt = true;
    const fenster = iframe.contentWindow;
    if (!fenster) { iframe.remove(); return; }
    fenster.focus();
    fenster.print();
    aufraeumen();
  };
  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}
