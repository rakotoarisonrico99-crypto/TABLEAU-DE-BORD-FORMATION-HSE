export interface EvaluationQuestion {
  id: string;
  number: number;
  questionText: string;
  points: number;
  type: 'qcm' | 'open' | 'true_false' | 'practical';
  options?: string[];
  expectedAnswer?: string;
  category?: string;
}

export interface EvaluationFramework {
  trainingTitle: string;
  maxScore: number;
  passingScore: number;
  durationMinutes?: number;
  instructions: string;
  questions: EvaluationQuestion[];
}
