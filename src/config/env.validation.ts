import Joi from 'joi';

/**
 * Variables de entorno obligatorias. La app no arranca si falta alguna o no es válida.
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql', 'postgres'] })
    .required(),
  CORS_ORIGINS: Joi.string().allow('').default(''),

  // HS256 necesita al menos 32 bytes: generar con `openssl rand -base64 48`.
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string()
    .pattern(/^\d+(ms|s|m|h|d|w)$/)
    .default('7d'),

  // Base de los enlaces de los correos (confirmar cuenta, recuperar contraseña).
  FRONTEND_URL: Joi.string().uri().required(),

  MAIL_PROVIDER: Joi.string().valid('smtp', 'resend').default('smtp'),
  MAIL_FROM: Joi.string().required(),
  SMTP_HOST: Joi.string().default('localhost'),
  SMTP_PORT: Joi.number().port().default(1025),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASSWORD: Joi.string().allow('').default(''),
  // Mailpit no ofrece STARTTLS; un SMTP real debe usar 'required'.
  SMTP_STARTTLS: Joi.string()
    .valid('required', 'opportunistic', 'never')
    .default('never'),
  RESEND_API_KEY: Joi.string().when('MAIL_PROVIDER', {
    is: 'resend',
    // Es la API de Joi, no una promesa.
    // oxlint-disable-next-line unicorn/no-thenable
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),

  // cloudinary://<api_key>:<api_secret>@<cloud_name>. Sin ella, subir imágenes responde 503.
  CLOUDINARY_URL: Joi.string()
    .uri({ scheme: ['cloudinary'] })
    .allow('')
    .default(''),

  // Peticiones por minuto y por IP a las rutas de /auth.
  AUTH_THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),
});
