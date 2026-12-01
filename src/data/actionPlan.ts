import { ModuleCode } from './hse2026Data';

export type ActionPlanStatus = 'a_faire' | 'en_cours' | 'termine' | 'bloque';

export const ACTION_PLAN_STATUS_ORDER: ActionPlanStatus[] = [
  'a_faire',
  'en_cours',
  'termine',
  'bloque',
];

export const ACTION_PLAN_STATUS_META: Record<
  ActionPlanStatus,
  { label: string; selectClass: string; badgeClass: string }
> = {
  a_faire: {
    label: 'À faire',
    selectClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  en_cours: {
    label: 'En cours',
    selectClass: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100/70',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  termine: {
    label: 'Terminé',
    selectClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  bloque: {
    label: 'Bloqué / En retard',
    selectClass: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/70',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export interface ActionPlanItem {
  id: string;
  moduleCode: ModuleCode | 'GLOBAL';
  recommandation: string;
  planAction: string;
  pilote: string;
  echeance: string;
  statut: ActionPlanStatus;
  createdAt: string;
}
