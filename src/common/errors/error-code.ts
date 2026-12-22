/**
 * Códigos de error del dominio. Mismos significados que el backend .NET (Literals.resx),
 * para que el frontend los traduzca.
 */
export enum ErrorCode {
  /** Registro no encontrado. */
  NotFound = 'ERR001',
  /** No se puede borrar porque tiene registros relacionados. */
  HasRelatedRecords = 'ERR002',
  /** El registro ya existe. */
  AlreadyExists = 'ERR003',
  InvalidCountry = 'ERR004',
  InvalidTeam = 'ERR005',
  /** Correo o contraseña incorrectos. */
  InvalidCredentials = 'ERR006',
  /** Cuenta bloqueada por intentos fallidos. */
  LockedOut = 'ERR007',
  /** Correo sin confirmar. */
  EmailNotConfirmed = 'ERR008',
  InvalidTournament = 'ERR009',
  InvalidLocal = 'ERR010',
  InvalidVisitor = 'ERR011',
  InvalidMatch = 'ERR012',
  InvalidUser = 'ERR013',
  InvalidGroup = 'ERR014',
  InvalidUserGroup = 'ERR015',
  InvalidPrediction = 'ERR016',
  InvalidGroupCode = 'ERR017',
  /** El partido ya no admite pronósticos. */
  PredictionsClosed = 'ERR018',
  /** El usuario no está activo en el grupo. */
  InactiveMember = 'ERR019',
  /** Token de confirmación o recuperación inválido, usado o vencido. */
  InvalidToken = 'ERR020',
  /** Los pronósticos de los demás se ven 10 minutos antes del partido. */
  PredictionsHidden = 'ERR021',
  /** Solo los miembros del grupo pueden ver sus pronósticos. */
  NotGroupMember = 'ERR022',
}
