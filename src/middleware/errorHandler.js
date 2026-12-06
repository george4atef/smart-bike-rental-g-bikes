/**
 * The single place where a failed request becomes a JSON response.
 *
 * Controllers pass errors here with next(err), so none of them needs a
 * try/catch that formats a response. An HttpError carries its own status
 * code; a PostgreSQL error is translated below; anything else is a bug and
 * becomes a 500 whose details stay in the server log, not in the response.
 */

// PostgreSQL error codes worth turning into a sensible client status.
const PG_STATUS = {
  '23505': [409, 'That value is already taken'], // unique_violation
  '23503': [400, 'Referenced record does not exist'], // foreign_key_violation
  '23514': [400, 'Value breaks a database constraint'], // check_violation
  '22P02': [400, 'Malformed value in request'], // invalid_text_representation
};

// eslint-disable-next-line no-unused-vars -- Express needs all four arguments.
function errorHandler(err, req, res, next) {
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  if (PG_STATUS[err.code]) {
    const [status, message] = PG_STATUS[err.code];
    return res.status(status).json({ error: message, detail: err.detail });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
