import React, { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { isImageDataUrl, isSafeMediaDataUrl } from '../../utils/kycMediaUtils';

export interface KycLightboxDocument {
  customerName: string;
  label: string;
  dataUrl: string;
  fileName: string;
  fileType: string;
  fileSizeKb?: number;
  uploadedAt?: string;
}

interface KycDocumentLightboxModalProps {
  doc: KycLightboxDocument | null;
  onClose: () => void;
}

export const KycDocumentLightboxModal: React.FC<KycDocumentLightboxModalProps> = ({
  doc,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [doc?.dataUrl]);

  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc || !isSafeMediaDataUrl(doc.dataUrl)) {
    return null;
  }

  const isImg = isImageDataUrl(doc.dataUrl, doc.fileType);

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-slate-950/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${doc.label} preview`}
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-900/95 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
            {doc.label} — {doc.customerName}
          </h3>
          <p className="text-[11px] text-slate-300 truncate">
            {doc.fileName}
            {doc.fileSizeKb ? ` · ${doc.fileSizeKb} KB` : ''}
            {doc.uploadedAt ? ` · Uploaded ${doc.uploadedAt}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {isImg && (
            <div className="inline-flex items-center rounded-lg border border-white/15 bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 0.75}
                title="Zoom Out"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[52px] text-center font-mono text-xs font-bold text-white tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2.5}
                title="Zoom In"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title="Reset Zoom"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white hover:bg-white/15 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <a
            href={doc.dataUrl}
            download={doc.fileName || 'kyc-document.jpg'}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#e55a00] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4 sm:p-6"
        onClick={onClose}
      >
        <div
          className="flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          {isImg ? (
            <img
              src={doc.dataUrl}
              alt={`${doc.label} for ${doc.customerName}`}
              onClick={() => setZoom((z) => (z === 1 ? 1.75 : 1))}
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className={`max-h-[82vh] max-w-[92vw] rounded-xl border border-white/15 bg-white object-contain shadow-2xl transition-transform duration-150 ${
                zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />
          ) : (
            <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 text-center text-white shadow-2xl space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300">
                <FileText className="h-7 w-7" />
              </div>
              <div>
                <p className="text-base font-bold text-white">{doc.fileName}</p>
                <p className="mt-1 text-xs text-slate-300">
                  PDF Document{doc.fileSizeKb ? ` · ${doc.fileSizeKb} KB` : ''}
                </p>
              </div>
              <a
                href={doc.dataUrl}
                download={doc.fileName || 'kyc-document.pdf'}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D63C9] hover:bg-[#0B4FB3] px-5 py-2.5 text-sm font-bold text-white transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF Document</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
