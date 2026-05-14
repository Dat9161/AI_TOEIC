import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import * as https from 'https';
import * as http from 'http';

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly cdnBaseUrl: string;
  private readonly supabaseUrl: string;
  private readonly storageBucket: string;
  private readonly cdnTimeoutMs = 3000;

  constructor(private readonly configService: ConfigService) {
    this.cdnBaseUrl = this.configService.get<string>('CDN_BASE_URL', '');
    this.supabaseUrl = this.configService.get<string>('SUPABASE_URL', '');
    this.storageBucket = this.configService.get<string>('STORAGE_BUCKET', 'audio');
  }

  // ─── Fetch audio file with CDN + fallback ────────────────────────────────────

  async getAudioFile(filename: string): Promise<{ buffer: Buffer; contentType: string }> {
    // Sanitize filename to prevent path traversal
    const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!sanitized || sanitized !== filename) {
      throw new AppException('INVALID_FILENAME', 'Invalid filename', 400);
    }

    // Try CDN first
    if (this.cdnBaseUrl) {
      const cdnUrl = `${this.cdnBaseUrl}/${sanitized}`;
      try {
        const result = await this.fetchWithTimeout(cdnUrl, this.cdnTimeoutMs);
        return result;
      } catch (err) {
        this.logger.warn(`CDN fetch failed for ${sanitized}, falling back to origin: ${String(err)}`);
      }
    }

    // Fallback to Supabase origin
    if (this.supabaseUrl) {
      const originUrl = `${this.supabaseUrl}/storage/v1/object/public/${this.storageBucket}/${sanitized}`;
      try {
        const result = await this.fetchWithTimeout(originUrl, 10000);
        return result;
      } catch (err) {
        this.logger.error(`Origin fetch failed for ${sanitized}: ${String(err)}`);
      }
    }

    throw new AppException('AUDIO_NOT_FOUND', 'Audio file not found', 404);
  }

  // ─── Build audio URL for preloading ──────────────────────────────────────────

  buildAudioUrl(filename: string): string {
    if (this.cdnBaseUrl) {
      return `${this.cdnBaseUrl}/${filename}`;
    }
    if (this.supabaseUrl) {
      return `${this.supabaseUrl}/storage/v1/object/public/${this.storageBucket}/${filename}`;
    }
    return `/media/audio/${filename}`;
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

  private fetchWithTimeout(
    url: string,
    timeoutMs: number,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const protocol = parsedUrl.protocol === 'https:' ? https : http;

      const req = protocol.get(url, (res) => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          res.resume();
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const contentType = res.headers['content-type'] ?? 'audio/mpeg';
          resolve({ buffer, contentType });
        });
        res.on('error', reject);
      });

      req.setTimeout(timeoutMs, () => {
        req.destroy();
        reject(new Error(`Timeout after ${timeoutMs}ms for ${url}`));
      });

      req.on('error', reject);
    });
  }
}
