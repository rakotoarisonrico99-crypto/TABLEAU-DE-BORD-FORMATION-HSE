import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { loginWithPasscode } from '../utils/apiClient';

interface LoginScreenProps {
  onAuthenticated: (operatorName: string) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [operatorName, setOperatorName] = useState<string>('RAKOTOARISON Rico');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [capsLockOn, setCapsLockOn] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const hasLetterONextToDigit = /\dO|O\d/.test(password);

  const handleKeyModifierCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPassword = password.trim();
    if (!cleanedPassword) {
      setErrorMessage('Veuillez saisir le mot de passe d’accès.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const session = await loginWithPasscode(
        cleanedPassword,
        operatorName.trim() || 'RAKOTOARISON Rico',
        rememberMe,
      );
      if (session.authenticated) {
        onAuthenticated(session.operatorName || operatorName.trim() || 'RAKOTOARISON Rico');
      } else {
        setErrorMessage('Authentification refusée.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Mot de passe incorrect. Vérifiez les majuscules et minuscules.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#00367C] via-[#0B1F3A] to-[#00285E] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border-t-[5px] border-t-[#FFD100] border border-slate-200 overflow-hidden">
        <div className="px-6 pt-7 pb-5 bg-[#F4F7FC] border-b border-slate-200 text-center">
          <div className="flex items-center justify-center gap-3 mb-3">
            <img
              src="/assets/aistudio/image_e9907d29.png"
              alt="Logo YAS"
              className="h-11 w-auto object-contain"
            />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#00367C]/10 text-[#00367C] text-[11px] font-semibold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00367C]" />
            <span>Direction QHSSES · Yas Madagascar</span>
          </div>
          <h1 className="text-lg font-bold text-[#0B1F3A] tracking-tight">
            Gestion des Formations HSE
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Authentification obligatoire pour accéder au tableau de bord et aux modules sécurisés.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          action="/api/auth/login"
          method="post"
          autoComplete="on"
          className="p-6 space-y-4"
        >
          <div>
            <label
              htmlFor="login-operator-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Responsable de l’intégration / Opérateur
            </label>
            <div className="relative">
              <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-operator-name"
                name="username"
                type="text"
                autoComplete="username"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Ex. RAKOTOARISON Rico"
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00367C]/25 focus:border-[#00367C]"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Ce nom est automatiquement consigné dans la traçabilité de l’historique.
            </p>
          </div>

          <div>
            <label
              htmlFor="login-password-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Mot de passe d’accès
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password-input"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                onKeyDown={handleKeyModifierCheck}
                onKeyUp={handleKeyModifierCheck}
                placeholder="Saisissez le mot de passe..."
                autoComplete="current-password"
                autoFocus
                className={`w-full pl-9 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00367C]/25 focus:border-[#00367C] ${
                  showPassword ? 'font-mono tracking-wider' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Respectez exactement les majuscules, minuscules et le chiffre zéro (0).
            </p>
            {capsLockOn && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Touche Verr. Maj (Caps Lock) activée sur votre clavier.</span>
              </p>
            )}
            {hasLetterONextToDigit && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Attention : la lettre « O » majuscule est saisie à côté d’un chiffre — vérifiez s’il faut saisir le chiffre « 0 » (zéro).
                </span>
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#00367C] focus:ring-[#00367C]"
            />
            <span>Maintenir ma session ouverte sur cet appareil (30 jours)</span>
          </label>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 bg-[#00367C] hover:bg-[#00285E] disabled:opacity-60 text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#FFD100]" />
            <span>{isSubmitting ? 'Vérification...' : 'Se connecter'}</span>
          </button>
        </form>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Session sécurisée côté serveur</span>
          <span className="font-semibold text-[#00367C]">YAS Madagascar</span>
        </div>
      </div>
    </div>
  );
};
