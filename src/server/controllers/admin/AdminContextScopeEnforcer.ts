/**
 * /src/server/controllers/admin/AdminContextScopeEnforcer.ts
 *
 * Internal delegate for AdminRouteHandlers.
 * Enforces admin session/context and verifies all DTOs rendered in SSR/hydration are admin-scoped.
 */

import type { Request, Response } from 'express';

export class AdminContextScopeEnforcer {
  /**
   * Ensures that the current request is in admin context and, optionally,
   * that all DTOs provided are admin-scoped.
   * @param req Express request object.
   * @param res Express response object.
   * @param dataScopingTargets Optional array of DTOs to scope-check.
   * @throws Error if admin context is missing or scoping fails.
   */
  public enforceScope(
    req: Request,
    res: Response,
    dataScopingTargets?: any[]
  ): void {
    if (!req.session || !req.session.admin) {
      throw new Error('Admin context required');
    }
    if (dataScopingTargets && Array.isArray(dataScopingTargets)) {
      for (const target of dataScopingTargets) {
        if (Array.isArray(target)) {
          for (const dto of target) {
            if (!this.isAdminScopedDTO(dto, req.session.admin)) {
              throw new Error('DTO not admin-scoped');
            }
          }
        } else if (!this.isAdminScopedDTO(target, req.session.admin)) {
          throw new Error('DTO not admin-scoped');
        }
      }
    }
  }

  /**
   * Determines if a DTO is admin-scoped for the current admin session.
   * Implementation should be extended as needed for actual DTO contract.
   */
  private isAdminScopedDTO(dto: any, adminSession: any): boolean {
    if (dto && typeof dto === 'object' && 'adminId' in dto) {
      return dto.adminId === adminSession.id;
    }
    return false;
  }
}
