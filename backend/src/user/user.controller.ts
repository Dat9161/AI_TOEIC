import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse } from '../common/response.helper';
import { UpdateUserDto } from './dto/update-user.dto';
import { ConfirmDeletionDto } from './dto/confirm-deletion.dto';
import { UserService } from './user.service';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // ─── GET /users/me ────────────────────────────────────────────────────────────

  @Get('me')
  async getMe(@CurrentUser() user: JwtPayload) {
    const profile = await this.userService.getProfile(user.sub);
    return buildSuccessResponse(profile);
  }

  // ─── PATCH /users/me ──────────────────────────────────────────────────────────

  @Patch('me')
  async updateMe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateUserDto,
  ) {
    const profile = await this.userService.updateProfile(user.sub, dto);
    return buildSuccessResponse(profile);
  }

  // ─── DELETE /users/me ─────────────────────────────────────────────────────────

  @Delete('me')
  async deleteMe(@CurrentUser() user: JwtPayload) {
    const result = await this.userService.initiateDeletion(user.sub);
    return buildSuccessResponse(result);
  }

  // ─── POST /users/me/confirm-deletion ─────────────────────────────────────────

  @Post('me/confirm-deletion')
  async confirmDeletion(@Body() dto: ConfirmDeletionDto) {
    const result = await this.userService.confirmDeletion(dto.token);
    return buildSuccessResponse(result);
  }

  // ─── GET /users/me/export ─────────────────────────────────────────────────────

  @Get('me/export')
  async exportData(
    @CurrentUser() user: JwtPayload,
    @Query('format') format: string,
    @Res() res: Response,
  ) {
    const exportFormat = format === 'csv' ? 'csv' : 'json';
    const data = await this.userService.exportData(user.sub, exportFormat);

    if (exportFormat === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="my-data.csv"');
      res.send(data as string);
      return;
    }

    res.json(buildSuccessResponse(data));
  }
}
