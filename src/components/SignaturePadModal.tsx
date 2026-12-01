import React, { useRef, useState, useEffect } from 'react';
import { X, Eraser, Check, PenTool, Type, RefreshCw } from 'lucide-react';

interface SignaturePadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signatureDataUrl: string, signedDate: string) => void;
  title: string;
  subtitle?: string;
  initialName?: string;
}

export const SignaturePadModal: React.FC<SignaturePadModalProps> = ({
  isOpen,
  onClose,
  onSave,
  title,
  subtitle,
  initialName = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState('#1e3a5f');
  const [strokeWidth, setStrokeWidth] = useState(2.5);
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [typedName, setTypedName] = useState(initialName);
  const [typedFont, setTypedFont] = useState<'cursive' | 'serif' | 'sans-serif'>('cursive');
  const [hasDrawn, setHasDrawn] = useState(false);

  // Initialize canvas size
  useEffect(() => {
    if (!isOpen || mode !== 'draw') return;
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Handle high DPI displays
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;

      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = penColor;
      ctx.lineWidth = strokeWidth;

      // Fill white background for clear export, or leave transparent
      ctx.clearRect(0, 0, rect.width, rect.height);
    }, 50);

    return () => clearTimeout(timer);
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    setHasDrawn(true);

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.strokeStyle = penColor;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.releasePointerCapture(e.pointerId);
    }
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    setHasDrawn(false);
  };

  const generateTypedSignatureDataUrl = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 500;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.clearRect(0, 0, 500, 160);

    const text = typedName.trim() || 'Signature';
    let fontFamily = 'Dancing Script, Brush Script MT, cursive, sans-serif';
    if (typedFont === 'serif') fontFamily = 'Georgia, Playfair Display, serif';
    if (typedFont === 'sans-serif') fontFamily = 'Arial, sans-serif';

    ctx.font = `italic 36px ${fontFamily}`;
    ctx.fillStyle = penColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Draw stylized text signature
    ctx.fillText(text, 250, 70);

    // Decorative underline line
    ctx.beginPath();
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2;
    ctx.moveTo(100, 110);
    ctx.quadraticCurveTo(250, 125, 400, 105);
    ctx.stroke();

    return canvas.toDataURL('image/png');
  };

  const handleConfirm = () => {
    const now = new Date();
    const formattedDate = `${now.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })} à ${now.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    let dataUrl = '';
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (canvas && hasDrawn) {
        dataUrl = canvas.toDataURL('image/png');
      } else {
        // Fallback to typed if canvas is empty
        dataUrl = generateTypedSignatureDataUrl();
      }
    } else {
      dataUrl = generateTypedSignatureDataUrl();
    }

    if (!dataUrl) {
      alert('Veuillez effectuer votre signature avant de valider.');
      return;
    }

    onSave(dataUrl, formattedDate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="p-3 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 shadow-2xs">
            <button
              onClick={() => setMode('draw')}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 transition-colors ${
                mode === 'draw'
                  ? 'bg-[#1e3a5f] text-white font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Manuscrite (Dessin)</span>
            </button>
            <button
              onClick={() => setMode('type')}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 transition-colors ${
                mode === 'type'
                  ? 'bg-[#1e3a5f] text-white font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Typographique</span>
            </button>
          </div>

          {/* Color choices */}
          <div className="flex items-center gap-1.5">
            {[
              { label: 'Bleu', color: '#1e3a5f' },
              { label: 'Noir', color: '#0f172a' },
              { label: 'Bleu Roi', color: '#1d4ed8' },
            ].map((c) => (
              <button
                key={c.color}
                onClick={() => setPenColor(c.color)}
                style={{ backgroundColor: c.color }}
                title={c.label}
                className={`w-5 h-5 rounded-full border-2 transition-transform ${
                  penColor === c.color ? 'border-amber-400 scale-110 shadow-xs' : 'border-white'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 space-y-3">
          {mode === 'draw' ? (
            <div className="space-y-2">
              <div className="relative border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/50 overflow-hidden touch-none h-48 flex items-center justify-center">
                <canvas
                  ref={canvasRef}
                  onPointerDown={startDrawing}
                  onPointerMove={draw}
                  onPointerUp={stopDrawing}
                  onPointerCancel={stopDrawing}
                  className="w-full h-full cursor-crosshair"
                />
                {!hasDrawn && (
                  <span className="pointer-events-none absolute text-xs text-slate-400 select-none font-medium">
                    Dessinez votre signature ici à la souris ou au doigt...
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="px-2.5 py-1 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 font-semibold"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Effacer la zone</span>
                </button>
                <span>Trait : {strokeWidth}px</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3 py-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom complet pour la signature
                </label>
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Ex : RAKOTOARISON Rico"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-[#1e3a5f]"
                />
              </div>

              {/* Style Preview Card */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/80 flex items-center justify-center h-28">
                <span
                  style={{
                    color: penColor,
                    fontFamily:
                      typedFont === 'cursive'
                        ? 'Dancing Script, Brush Script MT, cursive'
                        : typedFont === 'serif'
                        ? 'Georgia, serif'
                        : 'sans-serif',
                    fontStyle: 'italic',
                  }}
                  className="text-2xl font-bold tracking-wide select-none"
                >
                  {typedName.trim() || 'Votre Nom Ici'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-bold text-white bg-[#1e3a5f] hover:bg-[#162c46] rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>Valider et appliquer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
