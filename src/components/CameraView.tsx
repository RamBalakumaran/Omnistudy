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
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [isCameraReady, setIsCameraReady] = useState(false);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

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

    if (videoRef.current) {
      videoRef.current.srcObject = mediaStream;
      await videoRef.current.play().catch(() => undefined);
    }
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

  const startCamera = async () => {
    try {
      const mediaStream = await requestCameraStream();
      await attachStream(mediaStream);
    } catch (error) {
      console.error('Camera access denied', error);
      const message = error instanceof Error ? error.message : 'Unable to start the camera.';
      setCameraError(`${message} You can still upload an image file.`);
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

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    stopCamera();

    const reader = new FileReader();
    reader.onloadend = () => onCapture(reader.result as string, 'upload');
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
          <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

      {cameraError ? <p className="mt-4 text-sm text-red-300">{cameraError}</p> : null}
    </div>
  );
};
