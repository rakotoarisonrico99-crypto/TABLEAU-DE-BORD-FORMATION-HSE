import React, { useState, useEffect } from 'react';

export const STANDARD_FONCTIONS = [
  'Technicien Polyvalent',
  'Technicien Intervention Client',
  'Technicien O&M Énergie Confirmé',
  'Ingénieur O&M IT',
  'Technicien Expert',
  'Responsable Yas Store',
  'Commercial Yas Store',
  'Sales Area Manager',
  'Chef de Zone',
  'Team Leader',
  'Auditeur Interne',
  'Chef de Projets',
  'Responsable Opération Exploitation Maintenance et Intervention Client',
  'Responsable Opérations Techniques Régionale',
  'Stagiaire',
  'Employé',
];

interface FonctionSelectProps {
  value: string;
  onChange: (val: string) => void;
  ariaLabel?: string;
}

export const FonctionSelect: React.FC<FonctionSelectProps> = ({
  value,
  onChange,
  ariaLabel = 'Fonction du participant',
}) => {
  const isPredefined = STANDARD_FONCTIONS.includes(value);
  const [isCustomMode, setIsCustomMode] = useState<boolean>(!isPredefined && value.trim().length > 0);

  useEffect(() => {
    if (!STANDARD_FONCTIONS.includes(value) && value.trim().length > 0) {
      setIsCustomMode(true);
    } else if (STANDARD_FONCTIONS.includes(value)) {
      setIsCustomMode(false);
    }
  }, [value]);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = e.target.value;
    if (selected === '__CUSTOM__') {
      setIsCustomMode(true);
    } else {
      setIsCustomMode(false);
      onChange(selected);
    }
  };

  if (isCustomMode) {
    return (
      <div className="flex items-center gap-1 w-full">
        <input
          type="text"
          aria-label={ariaLabel}
          value={value}
          placeholder="Saisir la fonction..."
          onChange={(e) => onChange(e.target.value)}
          list="fonctions-datalist"
          className="w-full px-1.5 py-1 rounded text-xs text-slate-800 bg-white border border-blue-400 focus:outline-none focus:ring-1 focus:ring-[#1e3a5f]"
        />
        <button
          type="button"
          onClick={() => setIsCustomMode(false)}
          title="Basculer vers la liste déroulante"
          className="px-1.5 py-1 text-slate-600 hover:text-[#1e3a5f] bg-slate-100 hover:bg-slate-200 rounded text-[10.5px] shrink-0 font-medium border border-slate-200"
        >
          📋 Liste
        </button>
        <datalist id="fonctions-datalist">
          {STANDARD_FONCTIONS.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 w-full">
      <select
        aria-label={ariaLabel}
        value={isPredefined ? value : value ? value : ''}
        onChange={handleSelectChange}
        className={`w-full px-1.5 py-1 rounded text-xs bg-white focus:outline-none focus:border-[#1e3a5f] border cursor-pointer ${
          value ? 'border-slate-300 font-medium text-slate-800' : 'border-slate-200 text-slate-400'
        }`}
      >
        <option value="">-- Choisir fonction --</option>
        {STANDARD_FONCTIONS.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
        {!isPredefined && value.trim().length > 0 && (
          <option value={value}>{value} (Personnalisé)</option>
        )}
        <option value="__CUSTOM__">✍️ Autre (saisie manuelle)...</option>
      </select>
    </div>
  );
};
