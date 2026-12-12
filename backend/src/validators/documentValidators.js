const { body, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');
const { PERMISSION_LEVELS } = require('../models/DocumentPermission');

function handleValidationErrors(req, _res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError(errors.array()[0].msg, 400, 'VALIDATION_ERROR'));
  }
  return next();
}

const uploadDocumentValidation = [
  body('title')
    .isString()
    .withMessage('Document title must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Document title is required.')
    .isLength({ min: 1, max: 150 })
    .withMessage('Document title must be between 1 and 150 characters.'),
  body('description')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('Description must be a string.')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must not exceed 1000 characters.'),
  handleValidationErrors,
];

const shareDocumentValidation = [
  body('email')
    .isString()
    .withMessage('Recipient email must be a string.')
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage('Recipient email is required.')
    .isEmail()
    .withMessage('Please provide a valid recipient email address.')
    .isLength({ max: 254 })
    .withMessage('Email must not exceed 254 characters.'),
  body('permission')
    .isString()
    .withMessage('Permission must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Permission is required.')
    .isIn(PERMISSION_LEVELS)
    .withMessage('Permission must be VIEW, DOWNLOAD, or EDIT.'),
  handleValidationErrors,
];

const updatePermissionValidation = [
  body('permission')
    .isString()
    .withMessage('Permission must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Permission is required.')
    .isIn(PERMISSION_LEVELS)
    .withMessage('Permission must be VIEW, DOWNLOAD, or EDIT.'),
  handleValidationErrors,
];

const uploadVersionValidation = [
  body('expectedVersion')
    .customSanitizer((val) => (val === '' || val === null ? undefined : val))
    .optional()
    .isInt({ min: 1 })
    .withMessage('Expected version must be a positive integer.')
    .toInt(),
  handleValidationErrors,
];

module.exports = {
  uploadDocumentValidation,
  shareDocumentValidation,
  updatePermissionValidation,
  uploadVersionValidation,
};
