import { NextResponse } from 'next/server';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { requireAuth } from '../../../lib/apiAuth';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const IDENTITY_ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const IDENTITY_ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function resolveUploadFolder(category: string | null, sessionId: string): string {
  if (category === 'check-in' || category === 'checkIn') {
    return 'seven-rocks/tenant-docs/check-in';
  }
  if (category === 'check-out' || category === 'checkOut') {
    return 'seven-rocks/tenant-docs/check-out';
  }
  if (category === 'identity') {
    const safeUserId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `seven-rocks/tenant-docs/identity/${safeUserId}`;
  }
  return 'seven-rocks/tenant-docs';
}

function validateSvgContent(buffer: Buffer): string | null {
  const svgText = buffer.toString('utf8');
  if (!/<svg[\s>]/i.test(svgText)) {
    return 'Invalid SVG file: missing <svg> root element.';
  }
  const dangerousPatterns = [
    /<script[\s>]/i,
    /<\/script>/i,
    /\son[a-z]+\s*=/i,
    /javascript\s*:/i,
    /vbscript\s*:/i,
    /data\s*:\s*text\/html/i,
    /<foreignobject[\s>]/i,
    /<iframe[\s>]/i,
    /<object[\s>]/i,
    /<embed[\s>]/i,
    /<applet[\s>]/i,
  ];
  if (dangerousPatterns.some((re) => re.test(svgText))) {
    return 'SVG rejected: active scripts, event handlers, or embedded HTML/XSS payloads are not permitted.';
  }
  return null;
}

function validateFileUpload(filename: string, mimeType: string, buffer: Buffer, category?: string | null): string | null {
  const sizeBytes = buffer.length;
  if (sizeBytes <= 0) return 'Empty file cannot be uploaded';
  if (sizeBytes > MAX_UPLOAD_BYTES) return 'File exceeds maximum allowed size of 25 MB';

  const isIdentity = category === 'identity';
  const allowedExts = isIdentity ? IDENTITY_ALLOWED_EXTENSIONS : ALLOWED_EXTENSIONS;
  const allowedMimes = isIdentity ? IDENTITY_ALLOWED_MIME_TYPES : ALLOWED_MIME_TYPES;

  const ext = path.extname(filename).toLowerCase();
  if (!ext || !allowedExts.has(ext)) {
    return isIdentity
      ? `Unsupported ID file extension "${ext || 'none'}". Allowed: PDF, PNG, JPG, JPEG, WEBP.`
      : `Unsupported file extension "${ext || 'none'}". Allowed: PDF, PNG, JPG, JPEG, WEBP, SVG, DOC, DOCX.`;
  }
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  if (normalizedMime && normalizedMime !== 'application/octet-stream' && !allowedMimes.has(normalizedMime)) {
    return `Unsupported file MIME type "${normalizedMime}".`;
  }
  if (ext === '.svg' || normalizedMime === 'image/svg+xml') {
    return validateSvgContent(buffer);
  }
  return null;
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * Upload a file buffer directly to Cloudinary (zero local disk storage).
 */
async function uploadToCloudinary(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string = 'seven-rocks/tenant-docs'
): Promise<{ secureUrl: string; publicId: string }> {
  const ext = path.extname(originalName) || (mimeType.includes('pdf') ? '.pdf' : '.png');
  const base = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const publicId = `${folder}/${Date.now()}-${base}${ext}`;

  return new Promise((resolve, reject) => {
    const resourceType = mimeType.startsWith('image/') ? 'image' : 'raw';
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: resourceType,
        public_id: publicId,
        overwrite: true,
        context: { original_name: originalName },
      },
      (error, result) => {
        if (error || !result) return reject(error ?? new Error('Cloudinary upload failed'));
        resolve({ secureUrl: result.secure_url, publicId: result.public_id });
      }
    );
    uploadStream.end(buffer);
  });
}

function buildResponse(
  originalName: string,
  mimeType: string,
  sizeBytes: number,
  publicId: string,
  secureUrl: string
) {
  const safeName = encodeURIComponent(originalName);
  const encodedId = encodeURIComponent(publicId);

  // Both preview and download stream via authenticated /api/docs/file endpoint
  // This bypasses Cloudinary Free tier restrictions on direct PDF delivery and guarantees
  // correct Content-Type (application/pdf) and exact filename extensions.
  const previewUrl = `/api/docs/file?publicId=${encodedId}&name=${safeName}&mode=inline`;
  const downloadUrl = `/api/docs/file?publicId=${encodedId}&name=${safeName}&mode=attachment`;

  const sizeStr = sizeBytes >= 1024 * 1024
    ? `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`
    : `${(sizeBytes / 1024).toFixed(1)} KB`;

  return {
    url: previewUrl,
    downloadUrl,
    cloudinaryUrl: secureUrl,
    name: originalName,
    size: sizeStr,
    type: mimeType,
    uploadedAt: new Date().toISOString().split('T')[0],
  };
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const contentType = req.headers.get('content-type') || '';

    // 1. multipart/form-data
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const category = formData.get('category') as string | null;

      if (!file) {
        return NextResponse.json({ error: 'No file provided in form data' }, { status: 400 });
      }

      const folder = resolveUploadFolder(category, auth.session.id);

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const mimeType = file.type || 'application/octet-stream';

      const validationError = validateFileUpload(file.name, mimeType, buffer, category);
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }

      const { secureUrl, publicId } = await uploadToCloudinary(buffer, file.name, mimeType, folder);
      const responseData = buildResponse(file.name, mimeType, file.size, publicId, secureUrl);

      return NextResponse.json(responseData);
    }

    // 2. JSON base64 upload
    if (contentType.includes('application/json')) {
      const body = await req.json();
      const { dataUrl, filename, mimeType: rawMime, category } = body;

      if (!dataUrl) {
        return NextResponse.json({ error: 'dataUrl is required for JSON upload' }, { status: 400 });
      }

      const folder = resolveUploadFolder(category ?? null, auth.session.id);

      const matches = dataUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      const mimeType = rawMime || (matches ? matches[1] : 'application/octet-stream');
      const base64Data = matches ? matches[2] : dataUrl;
      const buffer = Buffer.from(base64Data, 'base64');

      const originalName = filename || 'document.pdf';
      const validationError = validateFileUpload(originalName, mimeType, buffer, category ?? null);
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }

      const { secureUrl, publicId } = await uploadToCloudinary(buffer, originalName, mimeType, folder);
      const responseData = buildResponse(originalName, mimeType, buffer.length, publicId, secureUrl);

      return NextResponse.json(responseData);
    }

    return NextResponse.json(
      { error: 'Unsupported Content-Type. Use multipart/form-data or application/json' },
      { status: 415 }
    );
  } catch (error: any) {
    console.error('File upload failed:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
