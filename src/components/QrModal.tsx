'use client';

import { useEffect, useState } from 'react';
import { Download, ExternalLink, Printer, X } from 'lucide-react';

interface QrModalProps {
  tableNumber: number;
  label?: string;
  onClose: () => void;
}

export function QrModal({ tableNumber, label, onClose }: QrModalProps) {
  const [data, setData] = useState<{ url: string; dataUrl: string; section: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/tables/${tableNumber}/qr`)
      .then((res) => res.json())
      .then((json) => {
        if (json.error) setError(json.error);
        else setData(json);
      })
      .catch(() => setError('Failed to generate QR code'))
      .finally(() => setLoading(false));
  }, [tableNumber]);

  const downloadPng = () => {
    if (!data?.dataUrl) return;
    const a = document.createElement('a');
    a.href = data.dataUrl;
    a.download = `table-${tableNumber}-qr.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-900/50 p-4 backdrop-blur-sm">
      <div className="card relative w-full max-w-sm overflow-hidden bg-cream-50 p-6 shadow-elevated">
        <button
          onClick={onClose}
          className="no-print absolute right-4 top-4 rounded-full p-1.5 text-stone-500 transition hover:bg-cream-200 hover:text-forest-800"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brass-600">
            The Verandah Kitchen
          </p>
          <h3 className="mt-1 font-serif text-2xl font-semibold text-forest-800">
            {label || `Table ${tableNumber}`}
          </h3>
          {data?.section && (
            <p className="text-xs text-stone-500">{data.section}</p>
          )}
        </div>

        <div className="my-5 flex items-center justify-center rounded-2xl border border-cream-300 bg-white p-4">
          {loading ? (
            <div className="flex h-56 w-56 items-center justify-center text-sm text-stone-400">
              Generating QR…
            </div>
          ) : error ? (
            <div className="flex h-56 w-56 items-center justify-center text-center text-sm text-rose-600">
              {error}
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data?.dataUrl}
              alt={`QR code for Table ${tableNumber}`}
              className="h-56 w-56 rounded-lg"
            />
          )}
        </div>

        <p className="text-center text-xs text-stone-500">
          Scan with your phone camera to open the digital menu and start or join this table session.
        </p>

        {data?.url && (
          <div className="mt-3 truncate rounded-lg bg-cream-200/70 px-3 py-1.5 text-center font-mono text-[11px] text-forest-800">
            {data.url}
          </div>
        )}

        <div className="no-print mt-5 grid grid-cols-3 gap-2">
          <button onClick={downloadPng} disabled={!data} className="btn-secondary px-2 py-2 text-xs">
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
          <button onClick={() => window.print()} disabled={!data} className="btn-secondary px-2 py-2 text-xs">
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <a
            href={`/t/${tableNumber}`}
            target="_blank"
            rel="noreferrer"
            className="btn-primary px-2 py-2 text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open
          </a>
        </div>
      </div>
    </div>
  );
}
