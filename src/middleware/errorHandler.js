/**
 * The single error handler every failed request ends in.
 *
 * app.js mounts this last, after the 404 handler. Express only treats a
 * four-argument function as an error handler, so the unused `next` must
 * stay in the signature.
 *
 * Any route or service can choose the status code by throwing an error
 * with a `status` property:
 *
 *   const err = new Error('Bike is already rented');
 *   err.status = 409;
 *   throw err;
 *
 * Anything thrown without a status is treated as a bug in our code and
 * reported as 500, with the real message kept out of the response.
 */
function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;

  // The server log always gets the full error; the client never does.
  if (status >= 500) {
    console.error(`${req.method} ${req.originalUrl} failed:`, err);
  }

  // A 500 means we did something wrong, so the message could expose
  // internals (SQL text, file paths) and is replaced with a generic one.
  const message = status >= 500 ? 'Internal server error' : err.message;

  res.status(status).json({ error: message });
}

module.exports = errorHandler;
