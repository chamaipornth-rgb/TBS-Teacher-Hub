import { useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import type { Submission } from '../types';
import { isValidHttpsUrl } from '../utils/helpers';

interface AttachmentListProps {
  submission: Submission;
  compact?: boolean;
  onPreviewImage: (url: string, title: string) => void;
}

export function AttachmentList({
  submission,
  compact = false,
  onPreviewImage,
}: AttachmentListProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const hasLink = isValidHttpsUrl(submission.link);
  const files = submission.files || [];

  if (!hasLink && files.length === 0) {
    return (
      <span className="text-xs text-neutral-500 dark:text-neutral-400">
        ไม่มีไฟล์แนบ
      </span>
    );
  }

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {hasLink && (
          <a
            href={submission.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            <span>🔗</span>
            <span>เปิดลิงก์</span>
          </a>
        )}
        {files.map((f, idx) => {
          const isPdf = f.mimeType === 'application/pdf';
          const href = f.driveUrl && isValidHttpsUrl(f.driveUrl) ? f.driveUrl : f.url;
          return (
            <a
              key={f.id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>{isPdf ? '📄' : '🖼️'}</span>
              <span>{f.driveUrl ? `Drive ไฟล์ ${idx + 1}` : `ไฟล์ ${idx + 1}`}</span>
            </a>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2.5">
      {hasLink && (
        <div>
          <a
            href={submission.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
          >
            <span aria-hidden="true">🔗</span>
            <span className="truncate max-w-md">{submission.link}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>
      )}

      {files.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {files.map((f, idx) => {
            const isPdf = f.mimeType === 'application/pdf';
            const imgFailed = failedImages[f.id];
            const safeDriveUrl =
              f.driveUrl && isValidHttpsUrl(f.driveUrl) ? f.driveUrl : '';
            const previewUrl = f.url || safeDriveUrl;

            if (isPdf || imgFailed) {
              return (
                <a
                  key={f.id}
                  href={safeDriveUrl || f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-medium text-neutral-800 transition-colors hover:border-blue-500 hover:bg-blue-100/80 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-blue-400"
                >
                  <FileText className="h-4 w-4 text-rose-500" />
                  <span className="max-w-[160px] truncate">
                    📄 {f.originalName || `ไฟล์แนบ ${idx + 1}`}
                  </span>
                  {safeDriveUrl && (
                    <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      (Drive)
                    </span>
                  )}
                </a>
              );
            }

            return (
              <div key={f.id} className="inline-flex flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage(previewUrl, f.originalName || `ภาพที่ ${idx + 1}`)
                  }
                  className="group relative h-20 w-28 overflow-hidden rounded-lg border border-neutral-300 bg-neutral-100 transition-transform duration-150 hover:scale-[1.02] hover:border-blue-500 dark:border-neutral-700 dark:bg-neutral-800"
                  title={f.originalName || `ดูภาพที่ ${idx + 1}`}
                >
                  <img
                    src={f.url}
                    alt={f.originalName || `ไฟล์ ${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [f.id]: true }))
                    }
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-neutral-950/75 px-1.5 py-0.5 text-[10px] text-blue-200 opacity-0 transition-opacity group-hover:opacity-100 truncate">
                    🔍 ดูภาพเต็ม
                  </span>
                </button>
                {safeDriveUrl && (
                  <a
                    href={safeDriveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>เปิดใน Drive</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
