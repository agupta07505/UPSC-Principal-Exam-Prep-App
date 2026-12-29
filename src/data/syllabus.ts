import type { SyllabusCategory } from '../types/schema';

export const OFFICIAL_EXAM_INFO = {
  title: 'UPSC Principal & Vice-Principal CRT',
  advtNo: 'Special Advt. No. 51/2026',
  department: 'Directorate of Education, Govt. of NCT of Delhi',
  examDate: '2027-01-09',
  examTimeLabel: '9:30 AM – 11:30 AM IST (Entry closes 9:00 AM)',
  subjectCode: 'GAT-Education (01)',
  vacancies: '828 Posts (124 Principal + 704 Vice-Principal)',
  totalMarks: 300,
  crtQuestions: 120,
  durationMinutes: 120,
  marksPerQuestionCrt: 2.5,
  negativeFraction: 1 / 3,
  negativePenaltyCrt: '0.83',
  weightage: '75% CRT + 25% Interview',
  medium: 'Bilingual (English & Hindi)',
} as const;

export const EXAM_PRESETS = [
  {
    id: 'reference-100',
    label: 'Reference Material Set (100 Qs)',
    durationMinutes: 100,
    marksPerQuestion: 3,
    negativeFraction: 1 / 3,
    note: '100 MCQs × 3 marks = 300 marks, −1 mark penalty per wrong answer.',
  },
  {
    id: 'upsc-crt-120',
    label: 'Full UPSC CRT Pattern (120 Qs)',
    durationMinutes: 120,
    marksPerQuestion: 2.5,
    negativeFraction: 1 / 3,
    note: '120 MCQs × 2.5 marks = 300 marks, −0.83 mark penalty (⅓) per wrong answer.',
  },
] as const;

export interface SyllabusHead {
  id: SyllabusCategory;
  shortLabel: string;
  label: string;
  labelHi: string;
  description: string;
  highYieldTopics: string[];
  accentBg: string;
  accentText: string;
}

export const SYLLABUS_HEADS: SyllabusHead[] = [
  {
    id: 'educational-policies',
    shortLabel: 'Policies & RTE',
    label: 'Educational Policies & Evaluation',
    labelHi: 'शिक्षा नीतियां एवं मूल्यांकन',
    description: 'NEP 2020, RTE Act 2009, NCF, PARAKH, Samagra Shiksha, NIPUN Bharat, constitutional articles.',
    highYieldTopics: ['NEP 2020 (5+3+3+4, GER)', 'RTE Act 2009 Schedule', 'PARAKH & HPC', 'NIPUN Bharat'],
    accentBg: 'bg-blue-50',
    accentText: 'text-blue-700',
  },
  {
    id: 'management-finance',
    shortLabel: 'GFR & Finance',
    label: 'Management & Financial Administration',
    labelHi: 'प्रबंधन एवं वित्तीय प्रशासन',
    description: 'GFR 2017 (incl. OM F.1/3/2024-PPD), GeM procurement, budgeting, school grants, audit & leadership.',
    highYieldTopics: ['GFR Rule 149 (GeM)', 'GFR Rules 154 & 155', 'Budget & Grants', 'Institutional Planning'],
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
  },
  {
    id: 'office-procedure',
    shortLabel: 'CCS & Office',
    label: 'Office Procedure & Service Rules',
    labelHi: 'कार्यालय प्रक्रिया एवं सेवा नियम',
    description: 'CCS (Leave) 1972, CCS (CCA) 1965, CCS (Conduct) 1964, RTI Act 2005, POSH Act 2013, noting/drafting.',
    highYieldTopics: ['EL, HPL & CCL Rules', 'Rule 11/14/16 CCA', 'RTI Act Timelines', 'POSH Act ICC'],
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
  },
  {
    id: 'pedagogy-evaluation',
    shortLabel: 'Pedagogy',
    label: 'Pedagogy & Assessment',
    labelHi: 'शिक्षाशास्त्र एवं आकलन',
    description: 'Teaching methods, Bloom’s taxonomy, inclusive education (RPwD Act), counseling, formative evaluation.',
    highYieldTopics: ['Bloom’s Revised Taxonomy', 'Formative vs Summative', 'RPwD Act 2016', 'Classroom Management'],
    accentBg: 'bg-purple-50',
    accentText: 'text-purple-700',
  },
  {
    id: 'digital-literacy',
    shortLabel: 'ICT & Digital',
    label: 'Digital Literacy & ICT in Education',
    labelHi: 'डिजिटल साक्षरता एवं आईसीटी',
    description: 'DIKSHA, UDISE+, SWAYAM, PM e-Vidya, e-HRMS 2.0, cyber safety, basic office tools.',
    highYieldTopics: ['DIKSHA & SWAYAM', 'UDISE+ & APAAR', 'e-HRMS 2.0', 'Cyber Hygiene'],
    accentBg: 'bg-cyan-50',
    accentText: 'text-cyan-700',
  },
  {
    id: 'gk-current',
    shortLabel: 'GK & Schemes',
    label: 'General Knowledge & Current Issues',
    labelHi: 'सामान्य ज्ञान एवं समसामयिक विषय',
    description: 'PM SHRI, PM POSHAN, contemporary social/economic/cultural issues, education reports & polity.',
    highYieldTopics: ['PM SHRI Schools', 'PM POSHAN', 'Indian Polity & Art. 21A', 'Education Reports'],
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
  },
  {
    id: 'reasoning-quant',
    shortLabel: 'Reasoning & Quant',
    label: 'Reasoning & Quantitative Aptitude',
    labelHi: 'तर्कशक्ति एवं संख्यात्मक अभियोग्यता',
    description: 'Logical reasoning, syllogisms, data interpretation, ratios, percentages & school-based arithmetic.',
    highYieldTopics: ['Syllogisms', 'Percentages & Ratios', 'Data Interpretation', 'Series & Seating'],
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-700',
  },
  {
    id: 'languages',
    shortLabel: 'EN & HI',
    label: 'Hindi & English Language Skills',
    labelHi: 'हिन्दी एवं अंग्रेज़ी भाषा कौशल',
    description: 'Comprehension, official vocabulary, grammar, usage & administrative drafting in English and Hindi.',
    highYieldTopics: ['Subject-Verb Agreement', 'Official Terminology', 'Comprehension', 'Sentence Correction'],
    accentBg: 'bg-slate-100',
    accentText: 'text-slate-700',
  },
];

export const SYLLABUS_MAP = Object.fromEntries(
  SYLLABUS_HEADS.map((head) => [head.id, head])
) as Record<SyllabusCategory, SyllabusHead>;

export function getDaysUntilExam(examDateStr: string): number {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = examDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.ceil((target.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
}
