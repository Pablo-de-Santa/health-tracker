export type Language = 'en' | 'fr';
export type SystemId = 'cardio' | 'metabolic' | 'hydration' | 'neural' | 'skeletal' | 'muscular' | 'digestive' | 'endocrine' | 'respiratory' | 'lymphatic' | 'urinary' | 'female-reproductive' | 'male-reproductive' | 'integumentary';
export type MeasuredSystem = 'cardio' | 'metabolic' | 'hydration';
export type ResultStatus = 'within' | 'above' | 'below' | 'unmeasured';

export interface Biomarker {
  id: string;
  name: string;
  unit: string;
  values: readonly [number, number];
  reference: { low?: number; high: number; label: string; kind: 'interval' | 'upper' };
  systems: readonly SystemId[];
}

export const testDates = ['2026-12-07', '2026-11-09'] as const;
export const biomarkers: readonly Biomarker[] = [
  { id: 'total', name: 'Total cholesterol', unit: 'mmol/L', values: [4.8, 5.2], reference: { high: 5.2, label: '< 5.2', kind: 'upper' }, systems: ['cardio'] },
  { id: 'ldl', name: 'LDL cholesterol', unit: 'mmol/L', values: [3.1, 3.5], reference: { high: 3.0, label: '< 3.0', kind: 'upper' }, systems: ['cardio'] },
  { id: 'hdl', name: 'HDL cholesterol', unit: 'mmol/L', values: [1.4, 1.3], reference: { low: 1.0, high: 2.5, label: '1.0–2.5', kind: 'interval' }, systems: ['cardio'] },
  { id: 'triglycerides', name: 'Triglycerides', unit: 'mmol/L', values: [1.1, 1.4], reference: { high: 1.7, label: '< 1.7', kind: 'upper' }, systems: ['cardio', 'metabolic'] },
  { id: 'hba1c', name: 'HbA1c', unit: '%', values: [5.4, 5.6], reference: { low: 4.0, high: 5.6, label: '4.0–5.6', kind: 'interval' }, systems: ['metabolic'] },
  { id: 'chloride', name: 'Chloride', unit: 'mmol/L', values: [103, 102], reference: { low: 98, high: 107, label: '98–107', kind: 'interval' }, systems: ['hydration'] },
  { id: 'vitamin-d', name: '25-OH Vitamin D', unit: 'ng/mL', values: [24, 22], reference: { low: 30, high: 50, label: '30–50', kind: 'interval' }, systems: ['skeletal'] },
  { id: 'ck', name: 'Creatine kinase', unit: 'U/L', values: [112, 126], reference: { low: 40, high: 200, label: '40–200', kind: 'interval' }, systems: ['muscular'] },
  { id: 'alt', name: 'ALT', unit: 'U/L', values: [28, 31], reference: { low: 7, high: 55, label: '7–55', kind: 'interval' }, systems: ['digestive'] },
  { id: 'tsh', name: 'TSH', unit: 'mIU/L', values: [2.1, 2.3], reference: { low: 0.4, high: 4.0, label: '0.4–4.0', kind: 'interval' }, systems: ['endocrine'] },
  { id: 'b12', name: 'Vitamin B12', unit: 'pg/mL', values: [420, 390], reference: { low: 200, high: 900, label: '200–900', kind: 'interval' }, systems: ['neural'] },
  { id: 'spo2', name: 'Oxygen saturation', unit: '%', values: [98, 97], reference: { low: 95, high: 100, label: '95–100', kind: 'interval' }, systems: ['respiratory'] },
  { id: 'wbc', name: 'White blood cells', unit: '×10⁹/L', values: [6.2, 6.5], reference: { low: 4.0, high: 11.0, label: '4.0–11.0', kind: 'interval' }, systems: ['lymphatic'] },
  { id: 'creatinine', name: 'Creatinine', unit: 'µmol/L', values: [82, 85], reference: { low: 60, high: 110, label: '60–110', kind: 'interval' }, systems: ['urinary'] },
  { id: 'zinc', name: 'Serum zinc', unit: 'µmol/L', values: [12.5, 12.1], reference: { low: 10, high: 18, label: '10–18', kind: 'interval' }, systems: ['integumentary'] },
];

export const systems: readonly { id: SystemId; label: Record<Language, string>; organ: Record<Language, string>; measured: boolean; color: string }[] = [
  { id: 'cardio', label: { en: 'Cardiovascular', fr: 'Cardiovasculaire' }, organ: { en: 'Heart & vessels', fr: 'Cœur et vaisseaux' }, measured: true, color: '#c9b7f5' },
  { id: 'metabolic', label: { en: 'Metabolic', fr: 'Métabolisme' }, organ: { en: 'Liver & pancreas', fr: 'Foie et pancréas' }, measured: true, color: '#e4b994' },
  { id: 'hydration', label: { en: 'Electrolytes', fr: 'Électrolytes' }, organ: { en: 'Kidneys & fluid balance', fr: 'Reins et équilibre hydrique' }, measured: true, color: '#9ecdd6' },
  { id: 'neural', label: { en: 'Nervous system', fr: 'Système nerveux' }, organ: { en: 'Brain & nerves', fr: 'Cerveau et nerfs' }, measured: true, color: '#b5b6ed' },
  { id: 'skeletal', label: { en: 'Skeletal system', fr: 'Système osseux' }, organ: { en: 'Bones & joints', fr: 'Os et articulations' }, measured: true, color: '#d2d5db' },
  { id: 'muscular', label: { en: 'Muscular system', fr: 'Système musculaire' }, organ: { en: 'Muscles & tendons', fr: 'Muscles et tendons' }, measured: true, color: '#d99c9e' },
  { id: 'digestive', label: { en: 'Digestive system', fr: 'Système digestif' }, organ: { en: 'Digestive organs', fr: 'Organes digestifs' }, measured: true, color: '#e4b994' },
  { id: 'endocrine', label: { en: 'Endocrine system', fr: 'Système endocrinien' }, organ: { en: 'Glands & hormones', fr: 'Glandes et hormones' }, measured: true, color: '#c9afdf' },
  { id: 'respiratory', label: { en: 'Respiratory system', fr: 'Système respiratoire' }, organ: { en: 'Lungs & airways', fr: 'Poumons et voies respiratoires' }, measured: true, color: '#a9c7e1' },
  { id: 'lymphatic', label: { en: 'Immune / lymphatic', fr: 'Immunitaire / lymphatique' }, organ: { en: 'Lymph nodes & organs', fr: 'Ganglions et organes lymphatiques' }, measured: true, color: '#aacba2' },
  { id: 'urinary', label: { en: 'Urinary system', fr: 'Système urinaire' }, organ: { en: 'Kidneys & urinary tract', fr: 'Reins et voies urinaires' }, measured: true, color: '#9ecdd6' },
  { id: 'female-reproductive', label: { en: 'Female reproductive', fr: 'Reproducteur féminin' }, organ: { en: 'Internal reproductive organs', fr: 'Organes reproducteurs internes' }, measured: false, color: '#d7a5bf' },
  { id: 'male-reproductive', label: { en: 'Male reproductive', fr: 'Reproducteur masculin' }, organ: { en: 'Internal reproductive organs', fr: 'Organes reproducteurs internes' }, measured: false, color: '#a6b5d9' },
  { id: 'integumentary', label: { en: 'Integumentary system', fr: 'Système tégumentaire' }, organ: { en: 'Skin & outer body', fr: 'Peau et enveloppe corporelle' }, measured: true, color: '#aabbd5' },
];

export const anatomySystems = ['skeletal','muscular','cardio','digestive','endocrine','neural','respiratory','lymphatic','urinary','female-reproductive','male-reproductive','integumentary'].map(id => systems.find(system => system.id === id)!);

export const availableTests = [
  { id: 'b12', system: 'neural' as SystemId, title: { en: 'Vitamin B12', fr: 'Vitamine B12' }, detail: { en: 'Explore a blood marker involved in nerve function and red blood cell formation.', fr: 'Explorez un marqueur sanguin lié à la fonction nerveuse et à la formation des globules rouges.' } },
  { id: 'vitamin-d', system: 'skeletal' as SystemId, title: { en: 'Vitamin D', fr: 'Vitamine D' }, detail: { en: 'Explore a blood marker involved in calcium absorption and bone health.', fr: 'Explorez un marqueur sanguin lié à l’absorption du calcium et à la santé osseuse.' } },
  { id: 'lipids', system: 'cardio' as SystemId, title: { en: 'Lipid profile', fr: 'Bilan lipidique' }, detail: { en: 'Plan your next check-in for total cholesterol, LDL, HDL and triglycerides.', fr: 'Planifiez votre prochain bilan du cholestérol total, LDL, HDL et des triglycérides.' } },
  { id: 'a1c', system: 'metabolic' as SystemId, title: { en: 'HbA1c test', fr: 'Test HbA1c' }, detail: { en: 'Check your average blood sugar over time.', fr: 'Suivez votre glycémie moyenne au fil du temps.' } },
  { id: 'electrolytes', system: 'hydration' as SystemId, title: { en: 'Electrolyte test', fr: 'Test d’électrolytes' }, detail: { en: 'Check chloride as part of your electrolyte balance.', fr: 'Mesurez le chlorure pour suivre votre équilibre électrolytique.' } },
  ...(['muscular','digestive','endocrine','respiratory','lymphatic','urinary','integumentary'] as SystemId[]).map(system => ({ id: 'followup-'+system, system, title: { en: systems.find(item=>item.id===system)!.label.en+' check-in', fr: 'Bilan — '+systems.find(item=>item.id===system)!.label.fr }, detail:{ en:'Plan another check-in for the markers shown in this system.',fr:'Prévoir un nouveau bilan des marqueurs de ce système.'} })),
] as const;

export function statusFor(result: Biomarker, value: number): Exclude<ResultStatus, 'unmeasured'> {
  if (result.reference.kind === 'upper' ? value >= result.reference.high : value > result.reference.high) return 'above';
  if (result.reference.low !== undefined && value < result.reference.low) return 'below';
  return 'within';
}

export function resultsFor(system: SystemId): readonly Biomarker[] {
  return biomarkers.filter(result => result.systems.includes(system));
}

export function resultPosition(result: Biomarker, value: number): number {
  const low = result.reference.kind === 'interval' ? Math.max(0, (result.reference.low ?? 0) - (result.reference.high - (result.reference.low ?? 0)) * 0.4) : 0;
  const high = result.reference.high * (result.reference.kind === 'upper' ? 1.35 : 1.08);
  return Math.min(100, Math.max(0, (value - low) / (high - low) * 100));
}

export function referencePositions(result: Biomarker): { start: number; end: number } {
  return { start: resultPosition(result, result.reference.low ?? 0), end: resultPosition(result, result.reference.high) };
}

export function trendGeometry(result: Biomarker): { start: number; end: number; path: string } {
  const [latest, previous] = result.values;
  const span = Math.max(Math.abs(latest - previous) * 1.5, result.id === 'chloride' ? 2 : 0.2);
  const middle = (latest + previous) / 2;
  const y = (value: number) => 20 - (value - middle) / span * 28;
  const start = y(previous), end = y(latest);
  return { start, end, path: `M5 ${start} L145 ${end}` };
}

export function formatValue(result: Biomarker, dateIndex: number): string {
  return result.values[dateIndex === 1 ? 1 : 0].toFixed(['chloride','vitamin-d','ck','alt','b12','spo2','creatinine'].includes(result.id) ? 0 : 1);
}

export const copy: Record<Language, Record<string, string>> = {
  en: {
    availableTest: 'Available to purchase', pendingResult: 'Purchased · Awaiting results', purchase: 'Simulate purchase',
    purchased: 'Test purchase recorded', testProfile: 'Test profile', alexResults: 'Alex’s sample results', myPurchases: 'My test purchases',
    nextTests: 'Next tests', previousTests: 'Previous tests',
    testPage: 'Test page', zoomIn: 'Zoom in', zoomOut: 'Zoom out', resetZoom: 'Reset zoom',
    heightCm: 'Height (cm)', weightKg: 'Weight (kg)', heightError: 'Enter 100–250 cm.', weightError: 'Enter 20–350 kg.',
    completedTest: 'completed test', completedTests: 'completed tests',
    anatomy:'Explore anatomy', bodySystems:'Your body, connected.', bodySystemsIntro:'Explore all 12 systems. Choose a structure to see its anatomy and linked results.', wholeSystem:'Whole system', findStructure:'Find a structure', noLinkedTest:'Anatomy view. No test is linked to this system.', anatomyOnly:'Anatomy only', rotate3d:'Rotate in 3D',
    atlas: 'Health atlas', buyReader: 'Buy Reader', buyReaderLink: 'Buy Reader (opens in a new tab)',
    results: 'Your results', perspective: 'Your health.', perspective2: 'In perspective.',
    intro: 'A closer connection to the world within.', demo: 'Your profile', latest: 'Latest check-in',
    overview: 'Overview', explore: 'Explore your results', scroll: 'Scroll to look closer', rotate: 'Drag to rotate',
    reset: 'Reset view', languages: 'Language & region', profile: 'Your profile', history: 'Test history',
    plan: 'Test plan', back: 'Back to overview', lipid: 'Lipid profile', glucose: 'Blood sugar', chloride: 'Chloride',
    total: 'Total cholesterol', hba1c: 'HbA1c', measured: 'Measured', unmeasured: 'Not measured yet',
    within: 'Within range', above: 'Above range', below: 'Below range',
    existing: 'View results', discover: 'Explore a test', close: 'Close', chapter: 'Your results, a little closer',
    cardioTitle: 'The rhythm\nof your health.', cardioIntro: 'A closer look at your lipid profile.',
    cardioBody: 'Your lipid profile measures fats in your blood. These results provide context for a conversation about cardiovascular risk; they do not measure the condition of your heart.',
    metabolicTitle: 'The energy\nwithin.', metabolicIntro: 'A longer view of blood sugar.',
    metabolicBody: 'HbA1c reflects your average blood glucose over roughly three months. The liver and pancreas provide an anatomical reference for glucose regulation; this result does not diagnose either organ.',
    hydrationTitle: 'A delicate\nbalance.', hydrationIntro: 'Small elements. A bigger picture.',
    hydrationBody: 'Chloride is an electrolyte involved in fluid and acid–base balance. Kidney anatomy is shown as context for electrolyte regulation; a chloride result alone is not a kidney-function assessment.',
    unit: 'Unit', reference: 'Reference range', previous: 'Previous result', latestResult: 'Latest result',
    rangeNote: 'Reference intervals are shown beside each result. Interpretation also considers your laboratory report and health context.',
    change: 'Since your previous check-in', further: 'There is more\nto discover.',
    furtherBody: 'Every new result adds another layer to your atlas. Choose a body system to explore a future test.',
    add: 'Add to test plan', added: 'Added to your plan', remove: 'Remove', empty: 'Your next chapter starts here.',
    emptyText: 'Choose an organ or explore a test to build your plan.', planNote: 'Saved to your plan. No order or payment has been placed.',
    planned: 'Planned tests', clear: 'Clear plan', notAvailable: 'Not measured', noData: 'No test result is available for this system yet.',
    plannedNote: 'Adding a test keeps it in your plan. Anatomy updates when a result becomes available.',
    anatomical: 'Anatomical context', selectPart: 'Select a structure', systemView: 'System view',
    heart: 'Whole heart', leftVentricle: 'Left ventricle', rightVentricle: 'Right ventricle', vessels: 'Aorta',
    brain: 'Brain', nerves: 'Nervous system', kidneys: 'Both kidneys', leftKidney: 'Left kidney', rightKidney: 'Right kidney',
    profileTitle: 'A little about you.', profileBody: 'Your context, alongside your results.', name: 'Preferred name',
    age: 'Age', sex: 'Sex used for test interpretation', unspecified: 'Prefer not to say', female: 'Female', male: 'Male', bodyReference: 'Body reference',
    activity: 'Activity routine', light: 'Light activity', moderate: 'Moderately active', active: 'Very active',
    save: 'Save profile', saved: 'Profile saved', profileNote: 'Height and weight adjust the proportions of the 3D reference model.',
    languageTitle: 'A world of\nperspectives.', languageBody: 'Choose your language. Make yourself at home.',
    english: 'English', french: 'Français', country: 'Explore the globe or choose a language',
    reader: 'How the reader works', readerTitle: 'From a sample\nto a clearer picture.',
    readerBody: 'A future home for the reader experience. For now, this atlas uses clearly labelled sample results.',
    sample: 'Collect a sample', read: 'Read with BioStream', understand: 'Explore your results',
    credits: 'Anatomy credits', loading: 'Preparing your atlas', unavailable: 'The 3D view could not load.',
    fallback: 'Your results are still available below.', retry: 'Try again', account: 'Profile & preferences',
    introHint: 'Select a glowing organ to explore.', date: 'Date', allResults: 'All results', demoBadge: 'Results',
    details: 'Look closer', page: 'Scroll chapter', focus: 'Focus', selected: 'Selected', biomarkerCount: 'biomarkers',
    canvas: 'Interactive human anatomy. Drag sideways to rotate or scroll for details. Use the labelled organ buttons to select a system.',
    ageError: 'Enter an age between 1 and 120.', cortex: 'Kidney cortex', medulla: 'Kidney medulla', heartInternals: 'Valves & supporting tissue', liverSegments: 'Liver segments', liver: 'Whole liver', pancreas: 'Pancreas',
  },
  fr: {
    availableTest: 'Disponible à l’achat', pendingResult: 'Acheté · Résultat en attente', purchase: 'Simuler l’achat',
    purchased: 'Achat du test enregistré', testProfile: 'Profil de tests', alexResults: 'Exemples de résultats d’Alex', myPurchases: 'Mes achats de tests',
    nextTests: 'Tests suivants', previousTests: 'Tests précédents',
    testPage: 'Page de tests', zoomIn: 'Agrandir', zoomOut: 'Réduire', resetZoom: 'Réinitialiser le zoom',
    heightCm: 'Taille (cm)', weightKg: 'Poids (kg)', heightError: 'Entrez une taille de 100 à 250 cm.', weightError: 'Entrez un poids de 20 à 350 kg.',
    completedTest: 'test terminé', completedTests: 'tests terminés',
    anatomy:'Explorer l’anatomie', bodySystems:'Votre corps, connecté.', bodySystemsIntro:'Explorez les 12 systèmes. Choisissez une structure pour voir son anatomie et ses résultats.', wholeSystem:'Système entier', findStructure:'Trouver une structure', noLinkedTest:'Vue anatomique. Aucun test n’est lié à ce système.', anatomyOnly:'Anatomie seule', rotate3d:'Tourner en 3D',
    atlas: 'Atlas santé', buyReader: 'Acheter le lecteur', buyReaderLink: 'Acheter le lecteur (ouvre un nouvel onglet)',
    results: 'Vos résultats', perspective: 'Votre santé.', perspective2: 'En perspective.',
    intro: 'Une connexion plus proche avec votre monde intérieur.', demo: 'Votre profil', latest: 'Dernier bilan',
    overview: 'Vue d’ensemble', explore: 'Explorer vos résultats', scroll: 'Défiler pour explorer', rotate: 'Glisser pour tourner',
    reset: 'Réinitialiser la vue', languages: 'Langue et région', profile: 'Votre profil', history: 'Historique des tests',
    plan: 'Tests prévus', back: 'Retour à la vue d’ensemble', lipid: 'Bilan lipidique', glucose: 'Glycémie', chloride: 'Chlorure',
    total: 'Cholestérol total', hba1c: 'HbA1c', measured: 'Mesuré', unmeasured: 'Pas encore mesuré',
    within: 'Dans la plage', above: 'Au-dessus de la plage', below: 'Sous la plage',
    existing: 'Voir les résultats', discover: 'Explorer un test', close: 'Fermer', chapter: 'Vos résultats, de plus près',
    cardioTitle: 'Le rythme\nde votre santé.', cardioIntro: 'Votre bilan lipidique de plus près.',
    cardioBody: 'Le bilan lipidique mesure les graisses dans votre sang. Ces résultats éclairent une discussion sur le risque cardiovasculaire ; ils ne mesurent pas l’état de votre cœur.',
    metabolicTitle: 'L’énergie\nintérieure.', metabolicIntro: 'Une vision plus longue de la glycémie.',
    metabolicBody: 'L’HbA1c reflète votre glycémie moyenne sur environ trois mois. Le foie et le pancréas illustrent la régulation du glucose ; ce résultat ne diagnostique aucun de ces organes.',
    hydrationTitle: 'Un équilibre\ndélicat.', hydrationIntro: 'De petits éléments. Une vue plus large.',
    hydrationBody: 'Le chlorure est un électrolyte impliqué dans l’équilibre hydrique et acido-basique. Les reins illustrent la régulation des électrolytes ; ce résultat seul n’évalue pas la fonction rénale.',
    unit: 'Unité', reference: 'Plage de référence', previous: 'Résultat précédent', latestResult: 'Dernier résultat',
    rangeNote: 'Les intervalles de référence accompagnent chaque résultat. Votre rapport de laboratoire et votre contexte de santé complètent leur interprétation.',
    change: 'Depuis votre bilan précédent', further: 'Encore plus\nà découvrir.',
    furtherBody: 'Chaque résultat ajoute une couche à votre atlas. Choisissez un système pour explorer un futur test.',
    add: 'Ajouter aux tests prévus', added: 'Ajouté à vos tests', remove: 'Retirer', empty: 'Votre prochain chapitre commence ici.',
    emptyText: 'Choisissez un organe ou explorez un test pour préparer votre plan.', planNote: 'Enregistré dans votre plan. Aucune commande ni aucun paiement.',
    planned: 'Tests prévus', clear: 'Vider le plan', notAvailable: 'Non mesuré', noData: 'Aucun résultat n’est disponible pour ce système.',
    plannedNote: 'Le test reste dans votre plan. L’anatomie se met à jour lorsqu’un résultat est disponible.',
    anatomical: 'Contexte anatomique', selectPart: 'Choisir une structure', systemView: 'Vue du système',
    heart: 'Cœur entier', leftVentricle: 'Ventricule gauche', rightVentricle: 'Ventricule droit', vessels: 'Aorte',
    brain: 'Cerveau', nerves: 'Système nerveux', kidneys: 'Les deux reins', leftKidney: 'Rein gauche', rightKidney: 'Rein droit',
    profileTitle: 'Parlons de vous.', profileBody: 'Votre contexte, avec vos résultats.', name: 'Prénom',
    age: 'Âge', sex: 'Sexe utilisé pour l’interprétation', unspecified: 'Préfère ne pas préciser', female: 'Féminin', male: 'Masculin', bodyReference: 'Référence corporelle',
    activity: 'Activité habituelle', light: 'Activité légère', moderate: 'Activité modérée', active: 'Très actif',
    save: 'Enregistrer le profil', saved: 'Profil enregistré', profileNote: 'La taille et le poids ajustent les proportions du modèle de référence 3D.',
    languageTitle: 'Un monde\nde perspectives.', languageBody: 'Choisissez votre langue. Faites comme chez vous.',
    english: 'English', french: 'Français', country: 'Explorez le globe ou choisissez une langue',
    reader: 'Le fonctionnement du lecteur', readerTitle: 'D’un échantillon\nà une vision plus claire.',
    readerBody: 'Un futur espace pour découvrir le lecteur. Cet atlas utilise actuellement des résultats illustratifs.',
    sample: 'Prélever un échantillon', read: 'Analyser avec BioStream', understand: 'Explorer vos résultats',
    credits: 'Crédits anatomiques', loading: 'Préparation de votre atlas', unavailable: 'La vue 3D n’a pas pu charger.',
    fallback: 'Vos résultats restent disponibles ci-dessous.', retry: 'Réessayer', account: 'Profil et préférences',
    introHint: 'Sélectionnez un organe lumineux.', date: 'Date', allResults: 'Tous les résultats', demoBadge: 'Résultats',
    details: 'Voir de plus près', page: 'Chapitre', focus: 'Centrer', selected: 'Sélectionné', biomarkerCount: 'biomarqueurs',
    canvas: 'Anatomie humaine interactive. Glissez horizontalement pour tourner ou défilez pour les détails. Utilisez les boutons des organes pour choisir un système.',
    ageError: 'Entrez un âge entre 1 et 120.', cortex: 'Cortex rénal', medulla: 'Médulla rénale', heartInternals: 'Valves et tissus de soutien', liverSegments: 'Segments du foie', liver: 'Foie entier', pancreas: 'Pancréas',
  },
};
