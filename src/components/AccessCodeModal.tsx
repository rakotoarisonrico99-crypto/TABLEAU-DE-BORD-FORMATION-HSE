import React, { useState } from 'react';
import { ShieldCheck, Lock, ArrowRight, AlertCircle, KeyRound } from 'lucide-react';

const CORRECT_ACCESS_CODE = 'HSE';

interface AccessCodeModalProps {
  onAccessGranted: () => void;
  embedded?: boolean;
}

export const AccessCodeModal: React.FC<AccessCodeModalProps> = ({
  onAccessGranted,
  embedded = false,
}) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (code.trim().toUpperCase() === CORRECT_ACCESS_CODE) {
      sessionStorage.setItem('hse_access_authorized', 'true');
      onAccessGranted();
    } else {
      setError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500);
    }
  };

  return (
    <div
      className={
        embedded
          ? 'min-h-[72vh] rounded-xl flex items-center justify-center bg-[#0b192c]/95 p-4 animate-fadeIn'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-[#0b192c]/95 backdrop-blur-md p-4 animate-fadeIn'
      }
    >
      <div
        className={`w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 transition-transform ${
          shake ? 'animate-bounce' : ''
        }`}
      >
        {/* Header Banner */}
        <div className="bg-[#1e3a5f] p-6 text-white text-center relative overflow-hidden">
          <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />
          <div className="mx-auto w-14 h-14 bg-white/10 backdrop-blur-sm rounded-2xl flex items-center justify-center mb-3 border border-white/20 shadow-inner">
            <Lock className="w-7 h-7 text-amber-400" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Accès Sécurisé</h2>
          <p className="text-xs text-sky-200/80 mt-1">
            Générateur de Rapports & Fiches de Présence
          </p>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-white">
          <div className="text-center space-y-1">
            <label htmlFor="access-code" className="block text-sm font-semibold text-slate-800">
              Code d'accès
            </label>
            <p className="text-xs text-slate-500">
              Veuillez saisir votre code d'accès pour continuer.
            </p>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <input
                id="access-code"
                type="password"
                autoFocus
                autoComplete="off"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(false);
                }}
                placeholder="Code d'accès..."
                className={`w-full pl-10 pr-4 py-3 rounded-xl border text-sm transition-all focus:outline-none ${
                  error
                    ? 'border-rose-500 bg-rose-50/50 text-rose-900 focus:ring-2 focus:ring-rose-200'
                    : 'border-slate-300 bg-slate-50/80 text-slate-900 focus:bg-white focus:border-[#1e3a5f] focus:ring-2 focus:ring-sky-100'
                }`}
              />
            </div>

            {error && (
              <div className="flex items-center gap-1.5 text-xs text-rose-600 font-medium px-1 animate-fadeIn">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Code d'accès incorrect. Veuillez réessayer.</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3 px-4 bg-[#1e3a5f] hover:bg-[#152a46] text-white font-semibold text-sm rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 group cursor-pointer"
          >
            <span>Valider</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>

          <div className="pt-2 border-t border-slate-100 text-center">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Accès restreint · Champ sécurisé
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};
