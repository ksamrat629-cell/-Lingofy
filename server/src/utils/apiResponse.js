/**
 * Standardized success JSON response envelope.
 */
export function sendSuccess(res, statusCode, data, meta = undefined) {
  const payload = {
    success: true,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}
