import { Injectable } from '@nestjs/common';

@Injectable()
export class TokenRevocationService {
  private readonly revokedTokens = new Map<string, number>();

  revoke(jti?: string, expSeconds?: number): void {
    if (!jti) {
      return;
    }
    this.pruneExpired();
    const expiresAtMs =
      typeof expSeconds === 'number'
        ? expSeconds * 1000
        : Date.now() + 12 * 60 * 60 * 1000;
    this.revokedTokens.set(jti, expiresAtMs);
  }

  isRevoked(jti?: string): boolean {
    if (!jti) {
      return true;
    }
    const expiresAtMs = this.revokedTokens.get(jti);
    if (expiresAtMs === undefined) {
      return false;
    }
    if (expiresAtMs <= Date.now()) {
      this.revokedTokens.delete(jti);
      return false;
    }
    return true;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [tokenId, expiresAtMs] of this.revokedTokens.entries()) {
      if (expiresAtMs <= now) {
        this.revokedTokens.delete(tokenId);
      }
    }
  }
}
