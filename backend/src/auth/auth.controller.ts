import {
  Controller,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
  Get,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import type { JwtPayload } from './strategies/jwt.strategy';
import type { OAuthProfile } from './strategies/google.strategy';
import { buildSuccessResponse } from '../common/response.helper';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.authService.register(dto);
    return buildSuccessResponse(user);
  }

  @Public()
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ipAddress = this.getIpAddress(req);
    const userAgent = req.headers['user-agent'];
    const result = await this.authService.login(dto, ipAddress, userAgent);
    return buildSuccessResponse(result);
  }

  @Public()
  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto) {
    const tokens = await this.authService.refresh(dto.refreshToken);
    return buildSuccessResponse(tokens);
  }

  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto, @CurrentUser() _user: JwtPayload) {
    await this.authService.logout(dto.refreshToken);
    return buildSuccessResponse({ message: 'Logged out successfully' });
  }

  @Public()
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.authService.forgotPassword(dto.email);
    return buildSuccessResponse({
      message: 'If the email exists, a reset link has been sent',
    });
  }

  @Public()
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.newPassword);
    return buildSuccessResponse({ message: 'Password reset successfully' });
  }

  // ─── OAuth ───────────────────────────────────────────────────────────────────

  @Public()
  @Get('oauth/google')
  @UseGuards(AuthGuard('google'))
  googleAuth(): void {
    // Passport handles the redirect
  }

  @Public()
  @Get('oauth/google/callback')
  @UseGuards(AuthGuard('google'))
  async googleCallback(@Req() req: Request & { user: OAuthProfile }) {
    const ipAddress = this.getIpAddress(req);
    const userAgent = req.headers['user-agent'];
    const result = await this.authService.oauthLogin(req.user, ipAddress, userAgent);
    return buildSuccessResponse(result);
  }

  @Public()
  @Get('oauth/facebook')
  @UseGuards(AuthGuard('facebook'))
  facebookAuth(): void {
    // Passport handles the redirect
  }

  @Public()
  @Get('oauth/facebook/callback')
  @UseGuards(AuthGuard('facebook'))
  async facebookCallback(@Req() req: Request & { user: OAuthProfile }) {
    const ipAddress = this.getIpAddress(req);
    const userAgent = req.headers['user-agent'];
    const result = await this.authService.oauthLogin(req.user, ipAddress, userAgent);
    return buildSuccessResponse(result);
  }

  @Public()
  @Post('oauth/:provider')
  async oauthLogin(
    @Param('provider') _provider: string,
    @Req() req: Request & { user?: OAuthProfile },
  ) {
    // This endpoint is for direct OAuth token exchange (e.g., mobile apps)
    // The actual OAuth flow uses the GET endpoints above
    if (!req.user) {
      const ipAddress = this.getIpAddress(req);
      const userAgent = req.headers['user-agent'];
      const result = await this.authService.oauthLogin(req.user!, ipAddress, userAgent);
      return buildSuccessResponse(result);
    }
    return buildSuccessResponse({ message: 'OAuth flow initiated' });
  }

  private getIpAddress(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress ?? req.ip ?? 'unknown';
  }
}
