const { body, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

function handleValidationErrors(req, _res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const firstError = errors.array()[0];
    return next(new AppError(firstError.msg, 400, 'VALIDATION_ERROR'));
  }
  return next();
}

const registerValidation = [
  body('name')
    .isString()
    .withMessage('Name must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Name is required.')
    .isLength({ min: 2, max: 80 })
    .withMessage('Name must be between 2 and 80 characters.'),
  body('email')
    .isString()
    .withMessage('Email must be a string.')
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage('Email is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .isLength({ max: 254 })
    .withMessage('Email must not exceed 254 characters.'),
  body('password')
    .isString()
    .withMessage('Password must be a string.')
    .notEmpty()
    .withMessage('Password is required.')
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(
      'Password must be 8-128 characters and include uppercase, lowercase, a number, and a special character.'
    ),
  handleValidationErrors,
];

const loginValidation = [
  body('email')
    .isString()
    .withMessage('Email must be a string.')
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage('Email is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .isLength({ max: 254 })
    .withMessage('Email must not exceed 254 characters.'),
  body('password')
    .isString()
    .withMessage('Password must be a string.')
    .notEmpty()
    .withMessage('Password is required.')
    .isLength({ max: 128 })
    .withMessage('Password must not exceed 128 characters.'),
  handleValidationErrors,
];

module.exports = {
  registerValidation,
  loginValidation,
  STRONG_PASSWORD_REGEX,
};
