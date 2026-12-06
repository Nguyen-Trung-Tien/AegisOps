import { Injectable } from '@nestjs/common';
import type {
  GrantRevocationContext,
  GrantRevocationPort,
} from '../application/ports/grant-revocation.port';

@Injectable()
export class NoopGrantRevocationAdapter implements GrantRevocationPort {
  async revokeActiveGrantsForAssetAndUser(
    _context: GrantRevocationContext,
  ): Promise<number> {
    // Phase 4 (JIT Access) will replace this adapter to revoke ACTIVE/SCHEDULED access_grants
    return 0;
  }
}
