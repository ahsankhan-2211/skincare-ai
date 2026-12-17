import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FolderOpen,
  Lock,
  UploadCloud,
  X,
} from 'lucide-react';
import { uploadSubmissionWithProgress } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

export function UploadPage() {
  const navigate = useNavigate();
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [captureSource, setCaptureSource] = useState<'desktop' | 'gallery' | 'camera'>('desktop');
  const [bodyRegion, setBodyRegion] = useState('forearm');
  const [notes, setNotes] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const selectFile = (chosen: File, source: 'desktop' | 'gallery' | 'camera') => {
    setError('');
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(chosen.type.toLowerCase()) && !/\.(jpe?g|png)$/i.test(chosen.name)) {
      setError('Unsupported file format. Please select a JPG, JPEG, or PNG image.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(chosen);
    setCaptureSource(source);
    setPreviewUrl(URL.createObjectURL(chosen));
  };

  const startWebcam = async () => {
    setError('');
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setStream(mediaStream);
      setWebcamOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      }, 50);
    } catch {
      // Fallback to native mobile camera file input
      cameraInputRef.current?.click();
    }
  };

  const stopWebcam = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setWebcamOpen(false);
  };

  const captureFromWebcam = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) {
        const captured = new File([blob], `camera-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        selectFile(captured, 'camera');
      }
      stopWebcam();
    }, 'image/jpeg', 0.92);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!file) {
      setError('Please choose or capture a JPG/JPEG/PNG skin photograph.');
      return;
    }
    if (!consentGranted) {
      setError('You must provide explicit consent before the image can be processed.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('body_region', bodyRegion);
    formData.append('user_notes', notes);
    formData.append('capture_source', captureSource);
    formData.append('consent_granted', String(consentGranted));
    formData.append('run_analysis_if_suitable', 'true');

    setUploading(true);
    setProgress(10);
    try {
      const submission = await uploadSubmissionWithProgress(formData, setProgress);
      if (submission.quality_status === 'unsuitable' || !submission.analysis) {
        navigate(`/quality/${submission.id}`);
      } else {
        navigate(`/analysis/${submission.id}`);
      }
    } catch (err: any) {
      setError(err.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Skin Image Upload &amp; Quality Check</h1>
        <p className="text-sm text-slate-600 mt-1">
          Images are encrypted at rest, checked for blur/lighting/framing first, and analyzed only in documented educational mode.
        </p>
      </div>

      <DisclaimerBanner compact />

      <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
        {/* Source Buttons */}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={startWebcam}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-medical-50 text-medical-700 border border-medical-200 text-sm font-semibold hover:bg-medical-100"
          >
            <Camera className="h-4 w-4" />
            Use Camera
          </button>
          <button
            type="button"
            onClick={() => desktopInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200"
          >
            <FolderOpen className="h-4 w-4" />
            Select File / Mobile Gallery
          </button>

          <input
            ref={desktopInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) selectFile(chosen, 'desktop');
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) selectFile(chosen, 'camera');
            }}
          />
        </div>

        {/* Live Webcam Modal */}
        {webcamOpen && (
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Camera Capture</span>
              <button type="button" onClick={stopWebcam} className="p-1 rounded hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <video ref={videoRef} autoPlay playsInline className="w-full max-h-72 rounded-xl object-contain bg-black" />
            <button
              type="button"
              onClick={captureFromWebcam}
              className="px-4 py-2 rounded-xl bg-medical-500 text-white text-sm font-semibold"
            >
              Capture Photo
            </button>
          </div>
        )}

        {/* Drag and Drop Area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) selectFile(dropped, 'desktop');
          }}
          onClick={() => desktopInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
            dragOver
              ? 'border-medical-500 bg-medical-50/70'
              : 'border-slate-300 hover:border-medical-400 bg-slate-50/60'
          }`}
        >
          {previewUrl ? (
            <div className="space-y-3">
              <img
                src={previewUrl}
                alt="Selected skin preview"
                className="max-h-64 mx-auto rounded-xl object-contain border border-slate-200 shadow-sm"
              />
              <p className="text-xs text-slate-600 font-medium">
                {file?.name} ({((file?.size || 0) / 1024).toFixed(1)} KB) • Click to replace
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <UploadCloud className="h-10 w-10 text-medical-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                Drag and drop a skin photograph here, or click to browse
              </p>
              <p className="text-xs text-slate-500">
                Supported formats: JPG, JPEG, PNG (max 10 MB) • Soft indirect daylight works best
              </p>
            </div>
          )}
        </div>

        {/* Metadata inputs */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Body Area</label>
            <select
              value={bodyRegion}
              onChange={(e) => setBodyRegion(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="face">Face / Cheek / Forehead</option>
              <option value="forearm">Arm / Forearm</option>
              <option value="hand">Hand / Wrist</option>
              <option value="neck">Neck / Chest</option>
              <option value="back">Back / Shoulder</option>
              <option value="leg">Leg / Ankle</option>
              <option value="scalp">Scalp / Hairline</option>
              <option value="unspecified">Other / Unspecified</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Optional Personal Notes</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Dry patch noticed 4 days ago"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        {/* Explicit Consent Gate */}
        <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
          <input
            type="checkbox"
            checked={consentGranted}
            onChange={(e) => setConsentGranted(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-medical-600 focus:ring-medical-500"
          />
          <div className="text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900 flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-medical-600" />
              Explicit Processing &amp; Privacy Consent (Required)
            </span>
            I consent to SkinCare AI storing this image in private encrypted storage, evaluating image quality,
            and generating an educational demonstration analysis. I understand this is NOT a medical diagnosis and
            my images will never be shared publicly or used for model training without separate opt-in consent.
          </div>
        </label>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 text-sm flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Encrypting &amp; running image quality check...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-medical-600 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={uploading}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-medical-600 text-white font-semibold text-sm hover:bg-medical-700 transition disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {uploading ? 'Processing Image...' : 'Verify Quality & Run Educational Analysis'}
        </button>
      </form>
    </div>
  );
}
