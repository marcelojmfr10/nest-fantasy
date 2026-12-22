import { Transform, TransformFnParams } from 'class-transformer';

/**
 * En `multipart/form-data` todo llega como texto: estos transformadores aceptan tanto
 * JSON como formularios.
 */
export function ToBoolean(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams) => {
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    return value;
  });
}

export function ToInt(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams) =>
    typeof value === 'string' && /^-?\d+$/.test(value.trim())
      ? Number(value)
      : value,
  );
}

export function Trim(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams) =>
    typeof value === 'string' ? value.trim() : value,
  );
}

/** Texto opcional: '' se guarda como null. */
export function EmptyToNull(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  });
}
