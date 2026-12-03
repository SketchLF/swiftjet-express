/** An expected, user-facing error. Turned into a JSON response by the API layer. */
export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    if (fields) this.fields = fields;
  }
}

export const badRequest = (code, message, fields) => new AppError(400, code, message, fields);
export const unauthorized = (message = 'Please sign in first') => new AppError(401, 'unauthorized', message);
export const forbidden = (message = 'Your role cannot do this') => new AppError(403, 'forbidden', message);
export const notFound = (message = 'Record not found') => new AppError(404, 'not_found', message);
export const conflict = (code, message) => new AppError(409, code, message);
