import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import type { ImageSource } from '../lib/ai-pipeline';

type CameraViewProps = {
  imageBase64: string | null;
  onCapture: (base64: string, source: ImageSource) => void;
  onClear: () => void;
};

export const CameraView = ({ imageBase64, onCapture, onClear }: CameraViewProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [isCameraReady, setIsCameraReady] = useState(false);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const videoElement = videoRef.current;

    if (!videoElement || !stream) {
      if (videoElement) {
        videoElement.srcObject = null;
      }

      return undefined;
    }

    videoElement.srcObject = stream;
    void videoElement.play().catch(() => {
      setCameraError('Camera access was granted, but the preview could not start. Try the device camera fallback below.');
    });

    return () => {
      if (videoElement.srcObject === stream) {
        videoElement.srcObject = null;
      }
    };
  }, [stream]);

  const isSecureCameraContext = () =>
    window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  const getCameraErrorMessage = (error: unknown) => {
    if (!isSecureCameraContext()) {
      return 'Camera access needs HTTPS or localhost. Open this app on https:// or http://localhost and try again.';
    }

    if (error instanceof DOMException) {
      switch (error.name) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
          return 'Camera permission was blocked. Allow camera access in your browser settings and try again.';
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          return 'No camera device was found on this system.';
        case 'NotReadableError':
        case 'TrackStartError':
          return 'Your camera is busy in another app or browser tab. Close that app and try again.';
        case 'OverconstrainedError':
        case 'ConstraintNotSatisfiedError':
          return 'The requested camera settings are not supported on this device.';
        case 'SecurityError':
          return 'Camera access was blocked by browser security settings.';
        default:
          return error.message || 'Unable to start the camera.';
      }
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'Unable to start the camera.';
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
    setIsCameraReady(false);

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const attachStream = async (mediaStream: MediaStream) => {
    streamRef.current = mediaStream;
    setStream(mediaStream);
    setCameraError('');
    setIsCameraReady(false);
  };

  const requestCameraStream = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera access is not supported in this browser.');
    }

    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          height: { ideal: 1080 },
          width: { ideal: 1920 },
        },
      });
    } catch {
      return navigator.mediaDevices.getUserMedia({
        audio: false,
        video: true,
      });
    }
  };

  const openNativeCameraCapture = () => {
    captureInputRef.current?.click();
  };

  const startCamera = async () => {
    if (!isSecureCameraContext() || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera preview is not available here. Opening the device camera/file picker instead.');
      openNativeCameraCapture();
      return;
    }

    try {
      setCameraError('');
      stopCamera();
      const mediaStream = await requestCameraStream();
      await attachStream(mediaStream);
    } catch (error) {
      console.error('Camera access denied', error);
      setCameraError(`${getCameraErrorMessage(error)} You can still upload a file or use the device camera fallback.`);
      openNativeCameraCapture();
    }
  };

  const takeSnapshot = () => {
    if (!videoRef.current || videoRef.current.videoWidth === 0 || videoRef.current.videoHeight === 0) {
      setCameraError('Camera preview is not ready yet. Wait a moment and try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);

    const base64 = canvas.toDataURL('image/jpeg', 0.95);
    stopCamera();
    onCapture(base64, 'camera');
  };

  const handleImageSelection = (event: ChangeEvent<HTMLInputElement>, source: ImageSource) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    stopCamera();

    const input = event.currentTarget;
    const reader = new FileReader();
    reader.onloadend = () => {
      onCapture(reader.result as string, source);
      input.value = '';
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col items-center w-full mx-auto p-4 bg-gray-800 rounded-xl shadow-lg border border-gray-700">
      {stream ? (
        <div className="relative w-full">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => {
              setIsCameraReady(true);
            }}
            className="w-full h-64 rounded-lg bg-black object-cover"
          />
          <button onClick={stopCamera} className="absolute top-2 right-2 p-1 bg-red-500 rounded-full text-white">
            <X size={20} />
          </button>
          {!isCameraReady ? (
            <div className="absolute inset-x-4 bottom-4 rounded-lg bg-black/60 px-3 py-2 text-sm text-gray-200">
              Starting camera preview...
            </div>
          ) : null}
        </div>
      ) : imageBase64 ? (
        <div className="relative w-full">
          <img
            src={imageBase64}
            alt="Selected study input"
            className="w-full h-64 rounded-lg bg-black object-cover"
          />
          <button onClick={onClear} className="absolute top-2 right-2 p-1 bg-red-500 rounded-full text-white">
            <X size={20} />
          </button>
        </div>
      ) : (
        <div className="w-full h-64 bg-gray-900 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-600">
          <p className="text-gray-400">Camera off. Start the camera or upload an image.</p>
        </div>
      )}

      <div className="flex gap-4 mt-6 w-full">
        {!stream ? (
          <button
            onClick={startCamera}
            className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-lg font-medium transition-colors"
          >
            <Camera size={20} /> Start Camera
          </button>
        ) : (
          <button
            onClick={takeSnapshot}
            disabled={!isCameraReady}
            className="flex-1 bg-green-500 hover:bg-green-400 disabled:bg-green-900/40 text-white py-3 rounded-lg font-medium transition-colors"
          >
            {isCameraReady ? 'Snap Homework' : 'Preparing Camera'}
          </button>
        )}

        <label className="flex-1 flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-medium cursor-pointer transition-colors">
          <Upload size={20} /> Upload File
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => handleImageSelection(event, 'upload')}
          />
        </label>
      </div>

      {!stream ? (
        <button
          type="button"
          onClick={openNativeCameraCapture}
          className="mt-3 text-sm text-blue-300 hover:text-blue-200 transition-colors"
        >
          Use device camera capture instead
        </button>
      ) : null}

      <input
        ref={captureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => handleImageSelection(event, 'camera')}
      />

      {cameraError ? <p className="mt-4 text-sm text-red-300">{cameraError}</p> : null}
    </div>
  );
};
