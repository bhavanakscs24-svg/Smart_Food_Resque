const errorHandler = (err, req, res, next) => {
  // Don't expose stack traces in production
  const isDev = process.env.NODE_ENV === 'development';

  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal server error';

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map(e => e.message).join(', ');
  }

  // Mongoose invalid ObjectId / cast error
  if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path || 'identifier'}`;
  }

  // Multer file upload errors
  if (err.name === 'MulterError') {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') message = `File too large (max ${process.env.MAX_FILE_SIZE_MB || 5}MB)`;
    else if (err.code === 'LIMIT_FILE_COUNT') message = 'Too many files uploaded';
    else message = err.message || 'File upload error';
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `${field} already exists`;
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') { status = 401; message = 'Invalid token'; }
  if (err.name === 'TokenExpiredError') { status = 401; message = 'Token expired'; }

  if (isDev) console.error(`[${status}] ${message}`, err.stack);

  res.status(status).json({
    success: false,
    message,
    ...(isDev && { stack: err.stack }),
  });
};

module.exports = errorHandler;
