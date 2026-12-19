const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const PRIVATE_UPLOAD_DIR = path.join(__dirname, '../../storage/private_tickets');
fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg']);
const ALLOWED_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, PRIVATE_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const randomName = `proof_${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, randomName);
  }
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
    const err = new Error('Invalid ticket proof file. Only PDF, PNG, and JPG/JPEG files are permitted.');
    err.statusCode = 400;
    return cb(err, false);
  }
  cb(null, true);
}

const uploadTicketProof = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB max
  }
});

/**
 * Validates file magic bytes to block spoofed file extensions (e.g., renamed scripts/executables).
 */
function validateUploadedFileMagicBytes(filePath, mimeType) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(8);
    fs.readSync(fd, buffer, 0, 8, 0);

    if (mimeType === 'application/pdf') {
      // %PDF
      return buffer.slice(0, 4).toString('ascii') === '%PDF';
    }
    if (mimeType === 'image/png') {
      // 89 50 4E 47 0D 0A 1A 0A
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }
    if (mimeType === 'image/jpeg') {
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = {
  PRIVATE_UPLOAD_DIR,
  uploadTicketProof,
  validateUploadedFileMagicBytes
};
