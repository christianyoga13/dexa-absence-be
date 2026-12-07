import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, openSync, readSync, closeSync, unlinkSync } from 'fs';
import { diskStorage } from 'multer';
import { join } from 'path';

export const ATTENDANCE_UPLOAD_DIR = join(process.cwd(), 'uploads', 'attendance');

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const attendanceMulterOptions: MulterOptions = {
  storage: diskStorage({
    destination: (_req, _file, cb) => {
      if (!existsSync(ATTENDANCE_UPLOAD_DIR)) {
        mkdirSync(ATTENDANCE_UPLOAD_DIR, { recursive: true });
      }
      cb(null, ATTENDANCE_UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
      const safeExt = MIME_TO_EXT[file.mimetype] || '.jpg';
      cb(null, `${randomUUID()}${safeExt}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !MIME_TO_EXT[file.mimetype]) {
      return cb(
        new BadRequestException('Only JPG, PNG, or WEBP image files are allowed'),
        false,
      );
    }
    cb(null, true);
  },
};

/**
 * Verifies actual file magic bytes on disk to block spoofed MIME types or polyglot uploads.
 */
export function hasValidImageMagicBytes(filePath: string): boolean {
  const buffer = Buffer.alloc(12);
  let fd: number | undefined;
  try {
    fd = openSync(filePath, 'r');
    const bytesRead = readSync(fd, buffer, 0, 12, 0);
    if (bytesRead < 3) return false;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return true;
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return true;
    }

    // WEBP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return true;
    }

    return false;
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
    }
  }
}

export function assertSafeImageUpload(file: Express.Multer.File | undefined): void {
  if (!file) {
    throw new BadRequestException('WFH proof photo is required');
  }
  if (!file.path || !hasValidImageMagicBytes(file.path)) {
    if (file.path && existsSync(file.path)) {
      unlinkSync(file.path);
    }
    throw new BadRequestException('Only JPG, PNG, or WEBP image files are allowed');
  }
}
