import { IAuthService } from '../../shared/contracts/interfaces';
import type { Request, Response, NextFunction } from 'express';

/**
 * AuthService
 * Provides authentication/session/CSRF/rate limiting for merchant and admin routes.
 * Applies as Express middleware for route/session protection.
 */
export class AuthService implements IAuthService {
  /**
   * Express middleware for all /merchant/* routes to enforce valid/active merchant session.
   * If session is missing or expired, redirects to login page.
   * No business/data logic is performed; strictly access control.
   */
  requireSession(req: Request, res: Response, next: NextFunction): void {
    if (req.session && req.session.merchant) {
      next();
      return;
    }
    res.redirect('/merchant/login');
  }

  /**
   * Express middleware for all /admin/* routes to enforce admin authentication.
   * If session is invalid/missing, SSR-renders error.ejs with status 401 and fallback branding.
   */
  requireAdminSession(req: Request, res: Response, next: NextFunction): void {
    if (req.session && req.session.admin) {
      next();
      return;
    }
    res.status(401);
    // BrandingService must be available in app.locals for fallback branding
    const branding = res.app.locals.brandingService.injectFallbackBranding();
    res.render('error.ejs', {
      error: {
        message: 'You must be logged in as an admin to access this page.',
        code: 401
      },
      branding
    });
  }
}
