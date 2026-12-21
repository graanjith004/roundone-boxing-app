import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';

interface QrCodeCardProps {
  value: string;
  title: string;
  subtitle?: string;
  fileName?: string;
  testId?: string;
}

/**
 * Generates a QR code locally in the browser using the MIT `qrcode` package
 * (no external QR web service), with "Download QR (PNG)" and "Print" actions.
 */
export const QrCodeCard: React.FC<QrCodeCardProps> = ({
  value,
  title,
  subtitle,
  fileName = 'roundone-club-qr.png',
  testId = 'qr-code-card',
}) => {
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setPngUrl(null);
      setSvgMarkup(null);
      return;
    }
    void QRCode.toString(value, { type: 'svg', width: 220, margin: 2 })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => undefined);

    void QRCode.toDataURL(value, { width: 480, margin: 2 })
      .then((url) => {
        if (!cancelled) setPngUrl(url);
      })
      .catch(() => {
        // Canvas may be unavailable in test environments; SVG fallback still renders.
      });

    return () => {
      cancelled = true;
    };
  }, [value]);

  const handleDownload = () => {
    const href =
      pngUrl ??
      (svgMarkup ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}` : null);
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    a.download = pngUrl ? fileName : fileName.replace(/\.png$/i, '.svg');
    a.click();
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div
      data-testid={testId}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '16px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '10px',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>{title}</div>
      {subtitle && <div style={{ fontSize: '11px', color: '#64748b' }}>{subtitle}</div>}

      <div
        data-testid={`${testId}-graphic`}
        style={{
          width: '180px',
          height: '180px',
          padding: '8px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          backgroundColor: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {pngUrl ? (
          <img
            src={pngUrl}
            alt={`QR code for ${title}`}
            data-testid={`${testId}-img`}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        ) : svgMarkup ? (
          <div
            data-testid={`${testId}-svg`}
            style={{ width: '100%', height: '100%' }}
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Generating QR…</span>
        )}
      </div>

      <div style={{ fontSize: '10px', color: '#64748b', wordBreak: 'break-all', maxWidth: '100%' }}>
        {value}
      </div>

      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
        <button
          type="button"
          data-testid={`${testId}-download`}
          onClick={handleDownload}
          disabled={!pngUrl && !svgMarkup}
          style={{
            flex: 1,
            minHeight: '38px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
          }}
        >
          <Download size={14} /> Download QR (PNG)
        </button>
        <button
          type="button"
          data-testid={`${testId}-print`}
          onClick={handlePrint}
          style={{
            minHeight: '38px',
            padding: '0 14px',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            color: '#111318',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <Printer size={14} /> Print
        </button>
      </div>
    </div>
  );
};
