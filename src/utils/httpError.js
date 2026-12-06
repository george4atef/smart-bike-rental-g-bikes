/**
 * An error that carries the HTTP status code the client should receive.
 *
 * Services throw it; the error handler in middleware/errorHandler.js turns
 * it into a JSON response. This is how a service reports "bike is already
 * rented" (409) without ever touching `res`.
 */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

module.exports = HttpError;
