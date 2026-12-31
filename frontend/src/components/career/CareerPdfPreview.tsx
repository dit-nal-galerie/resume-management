import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Render only pixels: no PDF links, scripts, annotations or embedded HTML are executed. */
export default function CareerPdfPreview({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<pdfjs.PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState(false);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let active = true;

    setDocument(undefined);
    setPage(1);
    setError(false);
    setRendered(false);
    const task = pdfjs.getDocument({ url, isEvalSupported: false, enableXfa: false });

    task.promise.then(
      (pdf) => {
        if (active) setDocument(pdf);
      },
      () => {
        if (active) setError(true);
      }
    );

    return () => {
      active = false;
      void task.destroy();
    };
  }, [url]);

  useEffect(() => {
    if (!document || !canvas.current) return;
    let active = true;
    let renderTask: ReturnType<pdfjs.PDFPageProxy['render']> | undefined;

    setRendered(false);
    document
      .getPage(page)
      .then(async (pdfPage) => {
        if (!active || !canvas.current) return;
        const viewport = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(1.5, 1200 / Math.max(viewport.width, viewport.height));
        const scaled = pdfPage.getViewport({ scale });
        const context = canvas.current.getContext('2d');

        if (!context) throw new Error('Canvas unavailable');
        canvas.current.width = Math.ceil(scaled.width);
        canvas.current.height = Math.ceil(scaled.height);
        renderTask = pdfPage.render({ canvasContext: context, viewport: scaled });
        await renderTask.promise;
        if (active) setRendered(true);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [document, page]);

  if (error) return <p role="alert">{t('careerFiles.pdfError')}</p>;

  return (
    <div className="min-w-0 max-w-full" role="region" aria-label={name}>
      {!rendered && <p role="status">{t('careerFiles.loading')}</p>}
      <canvas ref={canvas} aria-label={name} className="h-auto max-w-full" />
      {document && document.numPages > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-h-11 rounded border px-3"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('careerFiles.pdfPrevious')}
          </button>
          <span>{t('careerFiles.pdfPage', { page, total: document.numPages })}</span>
          <button
            type="button"
            className="min-h-11 rounded border px-3"
            disabled={page === document.numPages}
            onClick={() => setPage(page + 1)}
          >
            {t('careerFiles.pdfNext')}
          </button>
        </div>
      )}
    </div>
  );
}
