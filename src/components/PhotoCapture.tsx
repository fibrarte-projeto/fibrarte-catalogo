import React, { useRef, useState } from 'react';
import '../admin-photo.css';
import { processPhoto } from '../services/photoProcessing';
import { Camera, Image as ImageIcon, CheckCircle2 } from 'lucide-react';

interface PhotoCaptureProps {
  photoAlt?: string;
  guidance?: string;
  disabled?: boolean;
  onProcessingChange?: (processing: boolean) => void;
  photoData: string | null;
  onPhotoSelected: (base64: string) => void;
  onResetPhoto: () => void;
}

export const PhotoCapture: React.FC<PhotoCaptureProps> = ({
  photoAlt = 'Foto da peça de artesanato',
  guidance = 'JPEG, PNG ou WebP, até 10 MiB. A foto será reduzida para publicação.',
  disabled = false,
  onProcessingChange,
  photoData,
  onPhotoSelected,
  onResetPhoto
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);


  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const processingRef = useRef(false);
  const processFile = async (file?: File) => {
    if (!file || processingRef.current || disabled) return;
    processingRef.current = true; setProcessing(true); onProcessingChange?.(true); setError('');
    try { onPhotoSelected(await processPhoto(file)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Não foi possível processar a fotografia. Tente outra imagem.'); }
    finally { processingRef.current = false; setProcessing(false); onProcessingChange?.(false); }
  };

  const triggerCamera = () => {
    if (cameraInputRef.current) {
      cameraInputRef.current.value = '';
      cameraInputRef.current.click();
    }
  };

  const triggerGallery = () => {
    if (galleryInputRef.current) {
      galleryInputRef.current.value = '';
      galleryInputRef.current.click();
    }
  };

  return (
    <div className="photo-capture w-full flex flex-col items-center" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(event.dataTransfer.files.length !== 1){setError('Escolha somente uma fotografia.');return;}void processFile(event.dataTransfer.files[0]);}}>
      <p className="photo-capture-guidance mb-3 text-sm">{guidance}</p>
      {processing && <p role="status">Preparando fotografia…</p>}
      {error && <p role="alert" className="mb-3 text-red-800">{error} A foto anterior foi mantida.</p>}
      {/* Input 1: Câmera traseira do celular */}
      <input
        type="file"
        ref={cameraInputRef}
        disabled={disabled || processing}
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={event=>{void processFile(event.target.files?.[0]);}}
        className="hidden"
      />

      {/* Input 2: Biblioteca de fotos / Galeria local */}
      <input
        type="file"
        ref={galleryInputRef}
        disabled={disabled || processing}
        accept="image/jpeg,image/png,image/webp"
        onChange={event=>{void processFile(event.target.files?.[0]);}}
        className="hidden"
      />

      {photoData ? (
        // Prévia da foto em tamanho grande
        <div className="photo-capture-selection w-full flex flex-col items-center animate-fadeIn">
          <div className="photo-capture-image relative w-full aspect-[4/3] max-w-sm rounded-xl overflow-hidden border border-[#3C5C2D] shadow-xl bg-black/5">
            <img
              src={photoData}
              alt={photoAlt}
              className="w-full h-full object-contain"
            />
            <div className="photo-capture-ready absolute top-3 right-3 bg-[#3C5C2D] text-white px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-md font-bold text-sm">
              <CheckCircle2 size={18} />
              <span>Foto pronta</span>
            </div>
          </div>

          {/* Opções para trocar a foto */}
          <div className="photo-capture-actions w-full max-w-sm grid grid-cols-2 gap-2.5 mt-4">
            <button
              disabled={disabled || processing}
              type="button"
              onClick={triggerCamera}
              className="photo-capture-replace tactile-button py-3 px-3 rounded-2xl bg-[#FFFBE7] border-2 border-[#3C5C2D] text-[#3C5C2D] hover:bg-[#3C5C2D] hover:text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition"
            >
              <Camera size={18} />
              <span>Tirar outra foto</span>
            </button>

            <button
              disabled={disabled || processing}
              type="button"
              onClick={triggerGallery}
              className="photo-capture-replace tactile-button py-3 px-3 rounded-2xl bg-[#FFFBE7] border-2 border-[#BD0239] text-[#BD0239] hover:bg-[#BD0239] hover:text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition"
            >
              <ImageIcon size={18} />
              <span>Pegar da galeria</span>
            </button>
          </div>
        </div>
      ) : (
        // Dois Botões Táteis: Câmera ou Galeria Local
        <div className="w-full flex flex-col items-center gap-3.5">
          <button disabled={disabled || processing} type="button" onClick={triggerCamera}
            className="brand-button flex w-full items-center justify-center gap-2">
            <Camera size={20} aria-hidden="true" /> Tirar foto
          </button>
          <button disabled={disabled || processing} type="button" onClick={triggerGallery}
            className="brand-button brand-button-outline flex w-full items-center justify-center gap-2">
            <ImageIcon size={20} aria-hidden="true" /> Escolher foto
          </button>


        </div>
      )}
    </div>
  );
};
