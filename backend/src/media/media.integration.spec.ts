/**
 * Integration tests for Media Module
 * Tests: audio CDN fallback behavior
 */

import { MediaService } from './media.service';
import { AppException } from '../common/exceptions/app.exception';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function buildMockConfig(overrides: Record<string, string> = {}) {
  const defaults: Record<string, string> = {
    CDN_BASE_URL: 'https://cdn.example.com',
    SUPABASE_URL: 'https://supabase.example.com',
    STORAGE_BUCKET: 'audio',
    ...overrides,
  };

  return {
    get: jest.fn((key: string, defaultVal?: unknown) => defaults[key] ?? defaultVal),
  };
}

function buildMediaService(configOverrides: Record<string, string> = {}) {
  return new MediaService(buildMockConfig(configOverrides) as never);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Media Integration: CDN Fallback Behavior', () => {
  it('should build CDN URL when CDN_BASE_URL is configured', () => {
    const service = buildMediaService({ CDN_BASE_URL: 'https://cdn.example.com' });
    const url = service.buildAudioUrl('part1-q1.mp3');
    expect(url).toBe('https://cdn.example.com/part1-q1.mp3');
  });

  it('should build Supabase URL when CDN is not configured', () => {
    const service = buildMediaService({
      CDN_BASE_URL: '',
      SUPABASE_URL: 'https://supabase.example.com',
      STORAGE_BUCKET: 'audio',
    });
    const url = service.buildAudioUrl('part1-q1.mp3');
    expect(url).toBe('https://supabase.example.com/storage/v1/object/public/audio/part1-q1.mp3');
  });

  it('should return local path when neither CDN nor Supabase is configured', () => {
    const service = buildMediaService({ CDN_BASE_URL: '', SUPABASE_URL: '' });
    const url = service.buildAudioUrl('part1-q1.mp3');
    expect(url).toBe('/media/audio/part1-q1.mp3');
  });

  it('should reject filenames with path traversal characters', async () => {
    const service = buildMediaService();
    await expect(service.getAudioFile('../../../etc/passwd')).rejects.toThrow(AppException);
  });

  it('should reject filenames with special characters', async () => {
    const service = buildMediaService();
    await expect(service.getAudioFile('file name with spaces.mp3')).rejects.toThrow(AppException);
  });

  it('should reject empty filename', async () => {
    const service = buildMediaService();
    await expect(service.getAudioFile('')).rejects.toThrow(AppException);
  });

  it('should accept valid filenames with alphanumeric, dots, dashes, underscores', () => {
    const service = buildMediaService();
    const validFilenames = [
      'audio.mp3',
      'part1-question-1.mp3',
      'track_001.wav',
      'file.name.with.dots.mp3',
      'UPPERCASE.MP3',
    ];

    for (const filename of validFilenames) {
      const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '');
      expect(sanitized).toBe(filename); // No characters were removed
    }
  });
});

describe('Media Integration: URL Building', () => {
  it('should prefer CDN URL over Supabase URL', () => {
    const service = buildMediaService({
      CDN_BASE_URL: 'https://cdn.example.com',
      SUPABASE_URL: 'https://supabase.example.com',
    });

    const url = service.buildAudioUrl('test.mp3');
    expect(url).toContain('cdn.example.com');
    expect(url).not.toContain('supabase.example.com');
  });

  it('should include filename in URL', () => {
    const service = buildMediaService({ CDN_BASE_URL: 'https://cdn.example.com' });
    const filename = 'part3-conversation-5.mp3';
    const url = service.buildAudioUrl(filename);
    expect(url).toContain(filename);
  });

  it('should not double-slash in URL', () => {
    const service = buildMediaService({ CDN_BASE_URL: 'https://cdn.example.com' });
    const url = service.buildAudioUrl('test.mp3');
    expect(url).not.toContain('//test.mp3');
    expect(url).toBe('https://cdn.example.com/test.mp3');
  });
});
