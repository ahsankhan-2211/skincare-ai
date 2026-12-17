const API_BASE = '/api/v1';

export function getStoredToken(): string | null {
  return localStorage.getItem('skincare_token');
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem('skincare_token', token);
  } else {
    localStorage.removeItem('skincare_token');
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody.detail === 'string') {
        message = errBody.detail;
      } else if (errBody.detail?.message) {
        message = errBody.detail.message;
      }
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export function uploadSubmissionWithProgress(
  formData: FormData,
  onProgress: (pct: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/submissions/upload`);
    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          const msg =
            typeof parsed.detail === 'string'
              ? parsed.detail
              : parsed.detail?.message || `Upload failed (${xhr.status})`;
          reject(new Error(msg));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading image.'));
    xhr.send(formData);
  });
}

export async function fetchProtectedImageUrl(
  submissionId: string,
  kind: 'original' | 'heatmap' | 'overlay'
): Promise<string> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/submissions/${submissionId}/media/${kind}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Unable to load protected image.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
