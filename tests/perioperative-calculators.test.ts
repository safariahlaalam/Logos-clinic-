import { describe, expect, it } from 'vitest';
import {
  PERIOPERATIVE_CALCULATOR_IDS,
  autoPopulateCalculatorInputs,
  getCalculatorById,
  runClinicalCalculator,
} from '@/lib/clinical-calculators';

const run = (id: string, inputs: Record<string, unknown>) =>
  runClinicalCalculator(id, { ...autoPopulateCalculatorInputs(id), ...inputs });

describe('perioperative calculators', () => {
  it('are registered, ready and referenced', () => {
    for (const id of PERIOPERATIVE_CALCULATOR_IDS) {
      const calc = getCalculatorById(id);
      expect(calc?.status).toBe('ready');
      expect(calc?.references.length).toBeGreaterThan(0);
      expect(calc?.specialties).toContain('perioperative');
    }
  });

  it('ASA: class with the emergency suffix', () => {
    expect(run('asa_physical_status', { asaClass: '1' })).toMatchObject({ valid: true, primaryValue: 'ASA I', severity: 'normal' });
    const e = run('asa_physical_status', { asaClass: '3', emergency: true });
    expect(e).toMatchObject({ valid: true, primaryValue: 'ASA III-E', severity: 'warning' });
    expect(e.interpretation.en).toContain('severe systemic disease');
    expect(run('asa_physical_status', { asaClass: '5' }).severity).toBe('danger');
    expect(run('asa_physical_status', { asaClass: '7' }).valid).toBe(false);
  });

  it('RCRI: one point per factor and the validation cohort rate', () => {
    const none = run('rcri', {});
    expect(none).toMatchObject({ valid: true, primaryValue: 0, severity: 'normal' });
    expect(none.secondaryResults?.[0].value).toBe('0.4%');
    expect(run('rcri', { chf: true }).secondaryResults?.[0].value).toBe('0.9%');
    const two = run('rcri', { highRiskSurgery: true, creatinine: true });
    expect(two).toMatchObject({ primaryValue: 2, severity: 'warning' });
    expect(two.secondaryResults?.[0].value).toBe('7%');
    const all = run('rcri', {
      highRiskSurgery: true, ischemicHeart: true, chf: true, cerebrovascular: true, insulin: true, creatinine: true,
    });
    expect(all).toMatchObject({ primaryValue: 6, severity: 'danger' });
    expect(all.secondaryResults?.[0].value).toBe('11%');
  });

  it('ARISCAT: published points and band edges', () => {
    expect(run('ariscat', { age: 45 })).toMatchObject({ valid: true, primaryValue: 0, severity: 'normal' });
    // 11 + 15 = 26: intermediate starts here.
    expect(run('ariscat', { age: 50, anemia: true, incision: 'upperAbdominal' })).toMatchObject({ primaryValue: 26, severity: 'warning' });
    // 3 + 8 + 11 = 22: low.
    expect(run('ariscat', { age: 51, spo2: '91to95', anemia: true })).toMatchObject({ primaryValue: 22, severity: 'normal' });
    // 16 + 17 + 11 = 44: still intermediate.
    expect(run('ariscat', { age: 81, respInfection: true, anemia: true })).toMatchObject({ primaryValue: 44, severity: 'warning' });
    // 3 + 8 + 11 + 15 + 8 = 45: high.
    expect(
      run('ariscat', { age: 60, spo2: '91to95', anemia: true, incision: 'upperAbdominal', emergency: true })
    ).toMatchObject({ primaryValue: 45, severity: 'danger' });
    // Every factor at its maximum.
    expect(
      run('ariscat', {
        age: 85, spo2: 'le90', respInfection: true, anemia: true, incision: 'intrathoracic', duration: 'gt3', emergency: true,
      }).primaryValue
    ).toBe(123);
    expect(run('ariscat', { age: 60, duration: '2to3' }).primaryValue).toBe(19);
  });

  it('ARISCAT: age is required and limited to adults', () => {
    expect(run('ariscat', {}).valid).toBe(false);
    expect(run('ariscat', { age: 17 }).valid).toBe(false);
    expect(autoPopulateCalculatorInputs('ariscat', { age: 72 }).age).toBe(72);
  });
});
