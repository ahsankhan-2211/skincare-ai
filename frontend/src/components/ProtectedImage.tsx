import React, { useEffect, useState } from 'react';
import { fetchProtectedImageUrl } from '../api/client';

interface ProtectedImageProps {
  submissionId: string;
  kind: 'original' | 'heatmap' | 'overlay';
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

export function ProtectedImage({
  submissionId,
  kind,
  alt,
  className = '',
  style,
}: ProtectedImageProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setError(false);

    fetchProtectedImageUrl(submissionId, kind)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [submissionId, kind]);

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-xs text-slate-500 ${className}`}>
        Protected image unavailable
      </div>
    );
  }
  if (!blobUrl) {
    return (
      <div className={`animate-pulse bg-slate-200 ${className}`} aria-label="Loading encrypted image" />
    );
  }
  return <img src={blobUrl} alt={alt} className={className} style={style} />;
}
