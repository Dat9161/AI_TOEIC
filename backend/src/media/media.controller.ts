import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MediaService } from './media.service';
import { Public } from '../auth/decorators/public.decorator';

@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  // ─── GET /media/audio/:filename ───────────────────────────────────────────────

  @Get('audio/:filename')
  @Public()
  async getAudio(
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const { buffer, contentType } = await this.mediaService.getAudioFile(filename);

    res.set({
      'Content-Type': contentType,
      'Content-Length': buffer.length,
      'Cache-Control': 'public, max-age=86400',
      'Accept-Ranges': 'bytes',
    });

    res.send(buffer);
  }
}
