import {
  generateGroupCode,
  GROUP_CODE_LENGTH,
  normalizeGroupCode,
} from './group-code.js';

describe('group-code', () => {
  it('genera 6 caracteres sin letras ni dígitos confundibles', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateGroupCode();
      expect(code).toHaveLength(GROUP_CODE_LENGTH);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]+$/);
    }
  });

  it('normaliza espacios y minúsculas', () => {
    expect(normalizeGroupCode(' ab12cd ')).toBe('AB12CD');
  });
});
