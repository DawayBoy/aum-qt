// PDF = each rendered .a4-page captured as an image on an A4 page.
const A4 = { w: 595.28, h: 841.89 };

export function pdfFilename(q) {
  const name = (q.customer?.name || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  return `${q.fullNo}${name ? '_' + name : ''}.pdf`;
}

export async function exportPdf(pages, opts = {}) {
  const scale = opts.scale ?? 2;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  await document.fonts.ready;
  for (let i = 0; i < pages.length; i++) {
    const canvas = await window.html2canvas(pages[i], {
      scale, backgroundColor: '#ffffff', useCORS: true, logging: false,
      width: 794, height: 1123, windowWidth: 794,
    });
    if (i > 0) doc.addPage('a4', 'portrait');
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4.w, A4.h);
  }
  return doc.output('blob');
}

export async function sharePdf(blob, filename) {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
