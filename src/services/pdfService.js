import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import PrintView, { PRINT_PAGE } from '../components/PrintView';

const CAPTURE_SCALE = 2;

function pdfFileName(record) {
  const name = String(record?.name || '').replace(/[\\/:*?"<>|]+/g, '').trim();
  return name ? `Employee Information Form - ${name}.pdf` : 'Employee Information Form.pdf';
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Saves one employee's form as an A4 PDF that looks like the printed copy.
 * The form is rendered off screen and laid out into A4 pages by PrintView (the same
 * pages the browser prints); each page is captured as one image.
 */
export async function downloadEmployeePdf(record) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  // Fonts must be ready before PrintView measures the form to split it into pages
  if (document.fonts?.ready) await document.fonts.ready;

  const host = document.createElement('div');
  host.className = 'pdf-capture-host';
  host.style.cssText = 'position:absolute;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    flushSync(() => {
      root.render(createElement(PrintView, { record, id: 'pdf-capture-view' }));
    });
    for (let i = 0; i < 10 && !host.querySelector('[data-paginated]'); i++) {
      await nextFrame();
    }
    // Wait for the logo so it is in the capture
    await Promise.all([...host.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const { marginMm, widthMm, widthPx } = PRINT_PAGE;
    const mmPerPx = widthMm / widthPx;
    const pages = [...host.querySelectorAll('.pf-page')];

    for (const [index, page] of pages.entries()) {
      const canvas = await html2canvas(page, {
        scale: CAPTURE_SCALE,
        backgroundColor: '#ffffff',
        logging: false,
      });
      if (index > 0) pdf.addPage();
      pdf.addImage(
        canvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        marginMm,
        marginMm,
        page.offsetWidth * mmPerPx,
        page.offsetHeight * mmPerPx
      );
    }

    pdf.save(pdfFileName(record));
  } finally {
    root.unmount();
    host.remove();
  }
}
