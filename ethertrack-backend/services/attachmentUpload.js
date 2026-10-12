// services/attachmentUpload.js — EtherTrack
// File upload for ticket attachments (IPFS + local storage fallback)

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { safeQuery } = require('../db/pool');
const { pinJSONToIPFS, pinFileToIPFS } = require('./ipfs');

const UPLOAD_DIR = process.env.ATTACHMENT_UPLOAD_DIR || path.join(__dirname, '..', 'uploads', 'support');
const MAX_FILE_SIZE = parseInt(process.env.MAX_ATTACHMENT_SIZE) || 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

// Ensure upload directory exists
function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

// Generate safe filename
function generateSafeFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const name = path.basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  const hash = crypto.randomBytes(8).toString('hex');
  return `${name}_${hash}${ext}`;
}

// Validate file
function validateFile(file) {
  const errors = [];
  
  if (!file) {
    errors.push('No file provided');
    return { valid: false, errors };
  }
  
  if (file.size > MAX_FILE_SIZE) {
    errors.push(`File size exceeds ${MAX_FILE_SIZE / 1024 / 1024}MB limit`);
  }
  
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    errors.push(`File type ${file.mimetype} not allowed`);
  }
  
  // Check magic bytes for common types
  const buffer = file.buffer || (file.path ? fs.readFileSync(file.path) : null);
  if (buffer) {
    const magicValid = checkMagicBytes(buffer, file.mimetype);
    if (!magicValid) {
      errors.push('File content does not match declared type');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// Check magic bytes
function checkMagicBytes(buffer, mimetype) {
  if (buffer.length < 4) return false;
  
  const signatures = {
    'image/jpeg': [0xFF, 0xD8, 0xFF],
    'image/png': [0x89, 0x50, 0x4E, 0x47],
    'image/gif': [0x47, 0x49, 0x46, 0x38],
    'image/webp': [0x52, 0x49, 0x46, 0x46], // RIFF
    'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
  };
  
  const sig = signatures[mimetype];
  if (!sig) return true; // Allow if no signature defined
  
  return sig.every((byte, i) => buffer[i] === byte);
}

// Upload to IPFS
async function uploadToIPFS(file, filename) {
  try {
    const result = await pinFileToIPFS(file.buffer, {
      name: filename,
      pinataMetadata: {
        name: filename,
        keyvalues: {
          type: 'support_attachment',
          uploadedAt: new Date().toISOString()
        }
      }
    });
    
    return {
      ipfsHash: result.IpfsHash,
      ipfsUrl: `https://gateway.pinata.cloud/ipfs/${result.IpfsHash}`,
      size: file.size
    };
  } catch (err) {
    console.error('[attachmentUpload] IPFS upload failed:', err.message);
    throw new Error('Failed to upload to IPFS');
  }
}

// Save to local storage
async function saveLocal(file, filename) {
  ensureUploadDir();
  const filePath = path.join(UPLOAD_DIR, filename);
  
  await fs.promises.writeFile(filePath, file.buffer);
  
  return {
    localPath: filePath,
    filename,
    size: file.size
  };
}

// Main upload function
async function uploadAttachment(file, options = {}) {
  const { userId, ticketId, replyId, useIPFS = true } = options;
  
  // Validate
  const validation = validateFile(file);
  if (!validation.valid) {
    throw new Error(validation.errors.join(', '));
  }
  
  const filename = generateSafeFilename(file.originalname);
  const mimeType = file.mimetype;
  
  let ipfsHash = null;
  let storageUrl = null;
  let localPath = null;
  
  // Try IPFS first
  if (useIPFS) {
    try {
      const ipfsResult = await uploadToIPFS(file, filename);
      ipfsHash = ipfsResult.ipfsHash;
      storageUrl = ipfsResult.ipfsUrl;
    } catch (err) {
      console.warn('[attachmentUpload] IPFS failed, falling back to local:', err.message);
    }
  }
  
  // Always save locally as backup
  try {
    const localResult = await saveLocal(file, filename);
    localPath = localResult.localPath;
    if (!storageUrl) {
      storageUrl = `/api/support/attachments/${filename}/download`;
    }
  } catch (err) {
    console.error('[attachmentUpload] Local save failed:', err.message);
    if (!ipfsHash) throw new Error('Failed to save attachment');
  }
  
  // Save to database
  const { rows } = await safeQuery(
    `INSERT INTO support_ticket_attachments (ticket_id, reply_id, file_name, file_size, mime_type, ipfs_hash, storage_url, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [ticketId, replyId || null, filename, file.size, mimeType, ipfsHash, storageUrl, userId]
  );
  
  return {
    ...rows[0],
    downloadUrl: storageUrl,
    ipfsUrl: ipfsHash ? `https://gateway.pinata.cloud/ipfs/${ipfsHash}` : null
  };
}

// Get attachment by ID
async function getAttachment(attachmentId) {
  const { rows } = await safeQuery(
    `SELECT * FROM support_ticket_attachments WHERE id = $1`,
    [attachmentId]
  );
  return rows[0] || null;
}

// Get attachments for ticket
async function getTicketAttachments(ticketId) {
  const { rows } = await safeQuery(
    `SELECT * FROM support_ticket_attachments WHERE ticket_id = $1 ORDER BY created_at ASC`,
    [ticketId]
  );
  return rows;
}

// Delete attachment
async function deleteAttachment(attachmentId, userId, isAdmin) {
  const attachment = await getAttachment(attachmentId);
  if (!attachment) throw new Error('Attachment not found');
  
  // Check permissions
  if (!isAdmin && attachment.uploaded_by !== userId) {
    throw new Error('Access denied');
  }
  
  // Delete local file
  if (attachment.storage_url && attachment.storage_url.startsWith('/api/')) {
    const filename = path.basename(attachment.storage_url.split('/download')[0]);
    const filePath = path.join(UPLOAD_DIR, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  
  // Delete from database
  await safeQuery(`DELETE FROM support_ticket_attachments WHERE id = $1`, [attachmentId]);
  
  return { success: true };
}

module.exports = {
  uploadAttachment,
  getAttachment,
  getTicketAttachments,
  deleteAttachment,
  validateFile,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES,
  UPLOAD_DIR
};