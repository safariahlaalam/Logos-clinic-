import { describe, expect, it } from 'vitest';
import { lookupDrugProfile, runMedicationSafetyEngine } from '@/lib/medication-safety-engine';
import { evaluatePrescriptionSafetyGate } from '@/lib/clinical-safety-gate';
import type { PrescriptionItem } from '@/types/logos';

const rx = (id: string, drugName: string, dosage = '', frequency = 'once daily'): PrescriptionItem => ({ id, drugName, dosage, frequency, duration: '5 days' });
const ids = (items: PrescriptionItem[], ctx = {}) => runMedicationSafetyEngine(items, ctx).alerts.map((a) => a.id);

describe('one engine: drug lookup', () => {
  it('reads each name as the right drug (longest name wins)', () => {
    expect(lookupDrugProfile('Amoxicillin 500 mg')?.genericId).toBe('amoxicillin');
    expect(lookupDrugProfile('Augmentin 625')?.genericId).toBe('amoxicillin_clavulanate');
    expect(lookupDrugProfile('Amoxicillin/clavulanate 1 g')?.genericId).toBe('amoxicillin_clavulanate');
    expect(lookupDrugProfile('Diovan 160')?.genericId).toBe('valsartan');
    expect(lookupDrugProfile('Exforge 5/160')?.genericId).toBe('amlodipine_valsartan');
    expect(lookupDrugProfile('Esomeprazole 40')?.genericId).toBe('esomeprazole');
    expect(lookupDrugProfile('Omeprazole 20')?.genericId).toBe('omeprazole');
    expect(lookupDrugProfile('أوميبرازول')?.genericId).toBe('omeprazole'); // Arabic letter variants folded
    expect(lookupDrugProfile('Marevan 5 mg')?.genericId).toBe('warfarin'); // Iraqi trade name
    expect(lookupDrugProfile('Unknownium')).toBeNull();
  });
});

describe('one engine: checks merged from the former copilot gate and chatbot', () => {
  it('nitrate + sildenafil is critical', () => {
    const r = runMedicationSafetyEngine([rx('a', 'Isosorbide dinitrate 10 mg'), rx('b', 'Sildenafil 50 mg')]);
    expect(r.alerts.find((a) => a.ruleId === 'ddi-nitrate-pde5')?.severity).toBe('critical_red');
  });

  it('interactions with the gate\'s drugs, also against home medicines', () => {
    expect(ids([rx('a', 'Methotrexate 2.5 mg'), rx('b', 'Ibuprofen 400 mg')])).toContain('ddi-methotrexate-nsaid-a-b');
    expect(ids([rx('a', 'Clarithromycin 500 mg', '', 'bid'), rx('b', 'Atorvastatin 40 mg')])).toContain('ddi-clarithromycin-statin-a-b');
    expect(ids([rx('a', 'Clopidogrel 75 mg'), rx('b', 'Omeprazole 20 mg')])).toContain('ddi-clopidogrel-omeprazole-a-b');
    expect(ids([rx('a', 'Tramadol 50 mg')], { currentMedications: ['Prozac 20'] })).toContain('home-ddi-ssri-tramadol-a-fluoxetine');
    expect(ids([rx('a', 'Spironolactone 25 mg')], { currentMedications: ['Diovan 80'] })).toContain('home-ddi-raas-spironolactone-a-valsartan');
    expect(ids([rx('a', 'Flagyl 500 mg', '', 'tds')], { currentMedications: ['warfarin 5 mg'] })).toContain('home-ddi-warfarin-antibiotic-a-warfarin');
  });

  it('a class allergy is caught even for a drug the registry does not know', () => {
    const r = runMedicationSafetyEngine([rx('a', 'Bactrim DS')], { allergies: ['Sulfa'] });
    expect(r.alerts.find((a) => a.id === 'med-allergy-a')?.severity).toBe('critical_red');
    expect(r.unknownDrugs).toEqual(['Bactrim DS']); // and it is still reported as unverified
    const p = runMedicationSafetyEngine([rx('a', 'Amoxil 500 mg')], { allergies: ['بنسلين'] });
    expect(p.alerts.filter((a) => a.id === 'med-allergy-a')).toHaveLength(1); // one alert, not two
  });

  it('daily dose ceilings and paediatric mg/kg/day', () => {
    expect(ids([rx('a', 'Atorvastatin', '80 mg', 'bid')])).toContain('med-daily-overdose-a');
    const child = { ageYears: 4, weightKg: 16 };
    // Amoxicillin 90 mg/kg/day → 1440 mg for 16 kg; 500 mg tds = 1500 mg.
    expect(ids([rx('a', 'Amoxicillin', '500 mg', 'tds')], child)).toContain('med-peds-daily-overdose-a');
    expect(ids([rx('a', 'Amoxicillin', '250 mg', 'tds')], child)).not.toContain('med-peds-daily-overdose-a');
  });

  it('kidney impairment without an eGFR value asks for one', () => {
    expect(ids([rx('a', 'Nitrofurantoin 100 mg', '', 'bid')], { renalStatus: 'severe_impairment' })).toContain('med-renal-unquantified-a');
    expect(ids([rx('a', 'Nitrofurantoin 100 mg', '', 'bid')], { egfr: 25 })).not.toContain('med-renal-unquantified-a');
  });
});

describe('the copilot gate is now only a view of the engine', () => {
  it('BLOCK, WARN and PASS come from engine severities', () => {
    const block = evaluatePrescriptionSafetyGate({ allergies: [] }, [{ drugName: 'Isosorbide dinitrate' }, { drugName: 'Viagra', strength: '50 mg' }]);
    expect(block.overallStatus).toBe('BLOCK');
    expect(block.canApproveDirectly).toBe(false);
    expect(block.findings.find((f) => f.category === 'drug_interaction')?.interactingDrug).toBeDefined();
    const warn = evaluatePrescriptionSafetyGate({ allergies: [] }, [{ drugName: 'Unknownium' }]);
    expect(warn.overallStatus).toBe('WARN');
    const pass = evaluatePrescriptionSafetyGate({ allergies: [], ageYears: 40, sex: 'male' }, [{ drugName: 'Paracetamol', strength: '500 mg', frequency: 'tds' }]);
    expect(pass.overallStatus).toBe('PASS');
    expect(pass.engineVersion).toMatch(/^2\.5\.0/);
  });

  it('still names missing safety data', () => {
    const r = evaluatePrescriptionSafetyGate({ ageYears: 6, sex: 'female' }, [{ drugName: 'Paracetamol' }]);
    expect(r.missingCriticalFields.map((m) => m.key)).toEqual(['allergies', 'weightKg']);
  });
});
