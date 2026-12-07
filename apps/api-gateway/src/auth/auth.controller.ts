import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { LoginRateLimitGuard } from '../common/login-rate-limit.guard';
import { AuthService, ChangePasswordBodyDto, LoginDto } from './auth.service';
import {
  AUTH_COOKIE_NAME,
  extractCookieValue,
  getAuthCookieOptions,
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from './jwt.config';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(LoginRateLimitGuard)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: any,
  ) {
    const { accessToken, refreshToken, user } = await this.authService.login(dto);
    res.cookie(AUTH_COOKIE_NAME, accessToken, getAuthCookieOptions());
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return { user };
  }

  @Post('refresh')
  async refresh(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const refreshToken = extractCookieValue(req, REFRESH_COOKIE_NAME);
    const { accessToken, refreshToken: nextRefreshToken, user } =
      await this.authService.refresh(refreshToken);
    res.cookie(AUTH_COOKIE_NAME, accessToken, getAuthCookieOptions());
    res.cookie(REFRESH_COOKIE_NAME, nextRefreshToken, getRefreshCookieOptions());
    return { user };
  }

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  async changePassword(
    @Req() req: any,
    @Body() dto: ChangePasswordBodyDto,
    @Res({ passthrough: true }) res: any,
  ) {
    const { accessToken, refreshToken, user } =
      await this.authService.changePassword(req.user.id, dto);
    res.cookie(AUTH_COOKIE_NAME, accessToken, getAuthCookieOptions());
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return { user };
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const refreshToken = extractCookieValue(req, REFRESH_COOKIE_NAME);
    const { maxAge: _accessMaxAge, ...clearAccessOpts } = getAuthCookieOptions();
    const { maxAge: _refreshMaxAge, ...clearRefreshOpts } = getRefreshCookieOptions();
    res.clearCookie(AUTH_COOKIE_NAME, clearAccessOpts);
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshOpts);
    return this.authService.logout(req.user?.jti, req.user?.exp, refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: any) {
    const { jti: _jti, exp: _exp, ...profile } = req.user;
    return profile;
  }
}
