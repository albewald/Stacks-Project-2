import express from 'express';
import session from 'express-session';
import type {
  IBrandingService,
  IBridgeClient,
  IHydrationInjector,
  IMerchantRouteHandlers,
  IPublicRouteHandlers,
  IAdminRouteHandlers,
  IAuthService,
  IErrorMiddleware,
  ISSRViewRenderer,
  IInvoiceService,
  ISubscriptionService,
  IStoreService,
  IMagicLinkService,
} from '../../shared/contracts/interfaces';
import { CSRFandSecurityMiddleware } from './middleware/CSRFandSecurityMiddleware';
import { StaticAssetMiddleware } from './middleware/StaticAssetMiddleware';
import { ExpressCSPHashManager } from './middleware/ExpressCSPHashManager';
import { BrandingSSRInjector } from '../utils/BrandingSSRInjector';

export class ExpressApp {
  public app: express.Express;

  constructor(deps: {
    brandingService: IBrandingService;
    bridgeClient: IBridgeClient;
    hydrationInjector: IHydrationInjector;
    ssrViewRenderer: ISSRViewRenderer;
    merchantRouteHandlers: IMerchantRouteHandlers;
    publicRouteHandlers: IPublicRouteHandlers;
    adminRouteHandlers: IAdminRouteHandlers;
    authService: IAuthService;
    errorMiddleware: IErrorMiddleware;
    invoiceService: IInvoiceService;
    subscriptionService: ISubscriptionService;
    storeService: IStoreService;
    magicLinkService: IMagicLinkService;
    sessionOptions: session.SessionOptions;
  }) {
    this.app = express();

    // Attach references for utilities/delegates to app.locals for delegates/middleware
    this.app.locals.brandingService = deps.brandingService;
    this.app.locals.bridgeClient = deps.bridgeClient;
    this.app.locals.hydrationInjector = deps.hydrationInjector;
    this.app.locals.ssrViewRenderer = deps.ssrViewRenderer;
    this.app.locals.invoiceService = deps.invoiceService;
    this.app.locals.subscriptionService = deps.subscriptionService;
    this.app.locals.storeService = deps.storeService;
    this.app.locals.magicLinkService = deps.magicLinkService;

    // Parse JSON and urlencoded forms for all requests
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Session middleware (must precede CSRF)
    this.app.use(session(deps.sessionOptions));

    // Static assets under /static/*
    this.app.use('/static', StaticAssetMiddleware);

    // Register global CSP hash middleware (must come before any SSR)
    this.helmetCSPMiddleware();

    // Register CSRF exemption logic before all route registrations
    this.csrfExemptionMiddleware();

    // Set cache-control headers on all SSR admin and merchant responses
    this.app.use(['/admin/*', '/merchant/*'], (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      next();
    });

    // --- Public routes ---
    const publicRouter = express.Router();
    publicRouter.post(
      '/checkout/:storeId',
      CSRFandSecurityMiddleware.disableCsrf(),
      (req, res, next) => deps.publicRouteHandlers.handleCheckoutPost(req, res, next)
    );
    publicRouter.get(
      '/w/:storeId/:invoiceId',
      CSRFandSecurityMiddleware.disableCsrf(),
      (req, res, next) => deps.publicRouteHandlers.handleMagicLinkGet(req, res, next)
    );
    publicRouter.get(
      '/status/:invoiceId',
      CSRFandSecurityMiddleware.disableCsrf(),
      (req, res, next) => deps.publicRouteHandlers.handleStatusGet(req, res, next)
    );
    publicRouter.get(
      '/invoice/:invoiceId',
      CSRFandSecurityMiddleware.disableCsrf(),
      (req, res, next) => deps.publicRouteHandlers.handleInvoiceGet(req, res, next)
    );
    publicRouter.get(
      '/',
      (req, res, next) => deps.publicRouteHandlers.handleLandingGet(req, res, next)
    );
    this.app.use(publicRouter);

    // --- Merchant routes ---
    const merchantRouter = express.Router();
    merchantRouter.use(deps.authService.requireSession.bind(deps.authService));
    merchantRouter.get('*', (req, res, next) =>
      deps.merchantRouteHandlers.handleMerchantGet(req, res, next)
    );
    merchantRouter.post('*', (req, res, next) =>
      deps.merchantRouteHandlers.handleMerchantPost(req, res, next)
    );
    this.app.use('/merchant', merchantRouter);

    // --- Admin routes ---
    const adminRouter = express.Router();
    adminRouter.use(deps.authService.requireAdminSession.bind(deps.authService));
    adminRouter.get('*', (req, res, next) =>
      deps.adminRouteHandlers.handleAdminGet(req, res, next)
    );
    adminRouter.post('*', (req, res, next) =>
      deps.adminRouteHandlers.handleSettingsPost(req, res, next)
    );
    this.app.use('/admin', adminRouter);

    // --- Global error middleware (must be last) ---
    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      deps.errorMiddleware.handleError(err, req, res, next);
    });
  }

  /**
   * Configures global CSRF protection using csurf middleware,
   * but programmatically excludes public routes from CSRF checks.
   */
  public csrfExemptionMiddleware(): void {
    this.app.use((req, res, next) => {
      const path = req.path;
      if (
        /^\/checkout\/[^/]+$/.test(path) ||
        /^\/status\/[^/]+$/.test(path) ||
        /^\/w\/[^/]+\/[^/]+$/.test(path) ||
        /^\/invoice\/[^/]+$/.test(path)
      ) {
        return CSRFandSecurityMiddleware.disableCsrf()(req, res, next);
      }
      return CSRFandSecurityMiddleware.csrfProtection()(req, res, next);
    });
  }

  /**
   * Ensures that CSP headers are correctly set for all SSR responses using
   * the ExpressCSPHashManager delegate.
   */
  public helmetCSPMiddleware(): void {
    this.app.use(ExpressCSPHashManager.middleware());
  }
}
