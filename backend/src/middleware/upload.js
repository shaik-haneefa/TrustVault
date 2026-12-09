const multer = require('multer');
const { MAX_FILE_SIZE_BYTES } = require('../models/Document');
const AppError = require('../utils/AppError');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 10,
  },
});

function uploadSingleDocument(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('File exceeds the maximum allowed size of 10 MB.', 413, 'FILE_TOO_LARGE'));
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(new AppError('Unexpected file field. Use field name "file".', 400, 'INVALID_UPLOAD'));
      }
      return next(new AppError(`Upload error: ${err.message}`, 400, 'UPLOAD_ERROR'));
    }
    return next(err);
  });
}

module.exports = { uploadSingleDocument };
