const path = require('path');
const crypto = require('crypto');

const ALLOWED_FILE_RULES = {
  'application/pdf': {
    extensions: ['.pdf'],
    label: 'PDF Document',
  },
  'image/png': {
    extensions: ['.png'],
    label: 'PNG Image',
  },
  'image/jpeg': {
    extensions: ['.jpg', '.jpeg'],
    label: 'JPEG Image',
  },
  'text/plain': {
    extensions: ['.txt'],
    label: 'Plain Text',
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensions: ['.docx'],
    label: 'Word Document (.docx)',
  },
};

/**
 * Sanitizes a client-provided filename for safe display only.
 * Strips directory components, traversal sequences, null bytes, and control characters.
 * Never used to construct storage paths.
 */
function sanitizeFilename(rawName) {
  if (!rawName || typeof rawName !== 'string') {
    return 'document';
  }
  // Normalize Windows & POSIX separators before extracting basename
  const normalized = rawName.replace(/\\/g, '/');
  const base = path.posix.basename(normalized);
  const cleaned = base
    .replace(/\0/g, '')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .replace(/["<>|:*?]/g, '_')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'document';
  }
  return cleaned.slice(0, 200);
}

/**
 * Checks raw file magic bytes so renamed executables or HTML files cannot masquerade as allowed types.
 */
function matchesFileSignature(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return false;
  }

  switch (mimeType) {
    case 'application/pdf':
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';

    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );

    case 'image/jpeg':
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      // DOCX files are ZIP archives starting with PK\x03\x04
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04
      );

    case 'text/plain': {
      // Reject binary null bytes to block disguised binaries
      if (buffer.includes(0x00)) {
        return false;
      }
      const sample = buffer.subarray(0, 4096).toString('utf8');
      return !sample.includes('\uFFFD');
    }

    default:
      return false;
  }
}

function validateUploadedFile(file) {
  if (!file) {
    return { valid: false, message: 'No document file was uploaded.' };
  }

  if (!file.buffer || file.size === 0) {
    return { valid: false, message: 'Uploaded file cannot be empty.' };
  }

  const rule = ALLOWED_FILE_RULES[file.mimetype];
  if (!rule) {
    return {
      valid: false,
      message: 'Unsupported file type. Allowed types: PDF, PNG, JPG/JPEG, TXT, DOCX.',
    };
  }

  const sanitized = sanitizeFilename(file.originalname);
  const ext = path.extname(sanitized).toLowerCase();
  if (!rule.extensions.includes(ext)) {
    return {
      valid: false,
      message: `File extension "${ext || '(none)'}" does not match MIME type ${file.mimetype}.`,
    };
  }

  if (!matchesFileSignature(file.buffer, file.mimetype)) {
    return {
      valid: false,
      message: 'File content signature does not match the declared file type.',
    };
  }

  return {
    valid: true,
    sanitizedFilename: sanitized,
    checksum: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}

module.exports = {
  ALLOWED_FILE_RULES,
  sanitizeFilename,
  matchesFileSignature,
  validateUploadedFile,
};
