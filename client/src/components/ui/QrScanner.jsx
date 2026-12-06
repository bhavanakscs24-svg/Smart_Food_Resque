import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Upload, AlertCircle } from 'lucide-react';

const QrScanner = ({ onScan, disabled = false }) => {
  const rawId = useId();
  const readerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef(null);
  const scannedRef = useRef(false);
  const onScanRef = useRef(onScan);
  const [status, setStatus] = useState('starting'); // starting | active | error
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let cancelled = false;
    scannedRef.current = false;
    const html5QrCode = new Html5Qrcode(readerId);
    scannerRef.current = html5QrCode;

    const stopSafely = async () => {
      try {
        if (html5QrCode.isScanning) await html5QrCode.stop();
      } catch {}
      try {
        html5QrCode.clear();
      } catch {}
    };

    const handleDecode = async (decodedText) => {
      if (scannedRef.current || !decodedText) return;
      scannedRef.current = true;
      await stopSafely();
      onScanRef.current?.(decodedText.trim());
    };

    const config = { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1.0 };

    const startCamera = async () => {
      try {
        await html5QrCode.start({ facingMode: 'environment' }, config, handleDecode, () => {});
        if (!cancelled) setStatus('active');
        else await stopSafely();
      } catch {
        // Fallback to any available camera (e.g., laptop webcam)
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cancelled) return;
          if (!cameras?.length) {
            setStatus('error');
            setErrorMsg('No camera detected on this device. Use "Scan from Photo" or enter the 6-character code.');
            return;
          }
          await html5QrCode.start(cameras[0].id, config, handleDecode, () => {});
          if (!cancelled) setStatus('active');
          else await stopSafely();
        } catch (err) {
          if (!cancelled) {
            setStatus('error');
            setErrorMsg(
              err?.message?.toLowerCase().includes('permission') || err?.name === 'NotAllowedError'
                ? 'Camera permission was denied. Allow camera access in your browser, use "Scan from Photo", or enter the 6-character code.'
                : 'Could not start camera. Use "Scan from Photo" or switch to the 6-character code tab.'
            );
          }
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopSafely();
    };
  }, [readerId]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || disabled) return;
    try {
      const html5QrCode = scannerRef.current || new Html5Qrcode(readerId);
      if (html5QrCode.isScanning) {
        try { await html5QrCode.stop(); } catch {}
      }
      const decodedText = await html5QrCode.scanFile(file, false);
      if (decodedText) {
        scannedRef.current = true;
        onScanRef.current?.(decodedText.trim());
      }
    } catch {
      setErrorMsg('Could not find a QR code in that photo. Try a clearer photo or enter the 6-character code.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative rounded-xl overflow-hidden bg-black border border-gray-200 min-h-[240px] flex items-center justify-center">
        <div id={readerId} className="w-full" />
        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 text-white text-sm gap-2 pointer-events-none">
            <Camera className="w-6 h-6 animate-pulse" />
            <span>Starting camera...</span>
          </div>
        )}
      </div>

      {status === 'active' && (
        <p className="text-xs text-center text-gray-500">
          Point your camera at the volunteer&apos;s QR code — handover confirms automatically.
        </p>
      )}

      {errorMsg && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <label className="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2 cursor-pointer">
        <Upload className="w-4 h-4" />
        Scan QR from Photo / Camera
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileUpload}
          disabled={disabled}
        />
      </label>
    </div>
  );
};

export default QrScanner;
