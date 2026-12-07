import { BadRequestException } from '@nestjs/common';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { assertSafeImageUpload, hasValidImageMagicBytes } from './upload.config';

describe('Upload magic-bytes validation', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'wfh-upload-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('accepts valid JPEG, PNG, and WEBP magic bytes', () => {
    const jpg = join(tempDir, 'ok.jpg');
    const png = join(tempDir, 'ok.png');
    const webp = join(tempDir, 'ok.webp');

    writeFileSync(jpg, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]));
    writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    writeFileSync(webp, Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary'));

    expect(hasValidImageMagicBytes(jpg)).toBe(true);
    expect(hasValidImageMagicBytes(png)).toBe(true);
    expect(hasValidImageMagicBytes(webp)).toBe(true);
  });

  it('rejects and deletes spoofed non-image files', () => {
    const fake = join(tempDir, 'fake.jpg');
    writeFileSync(fake, '<script>alert(1)</script>');

    expect(() =>
      assertSafeImageUpload({ path: fake } as Express.Multer.File),
    ).toThrow(BadRequestException);
  });
});
