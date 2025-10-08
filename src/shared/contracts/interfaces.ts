/**
 * Canonical source for all TypeScript interfaces and DI contracts
 * referenced throughout the codebase.
 * Exports interfaces for all services, middleware, and utility contracts per Static Report.
 * Imported throughout the server/client modules; never redefined elsewhere.
 */

import type { Branding, InvoiceDTO, MagicLinkPayload, SubscriptionDTO } from "../models/dto";

// IBrandingService: Responsible for retrieving/sanitizing/injecting branding
export interface IBrandingService {
  fetchBranding(storeId: string): Promise<Branding>;
  sanitizeBrandColor(brandColor: string | null | undefined): string;
  injectFallbackBranding(): Branding;
}

// IErrorMiddleware: Global error handler for Express
export interface IErrorMiddleware {
  handleError(
    err: Error,
    req: Express.Request,
    res: Express.Response,
    next: Express.NextFunction
  ): void;
}

// ISSRViewRenderer: EJS/SSR template rendering contract
export interface ISSRViewRenderer {
  renderFormWithCSRFToken(req: Express.Request): string;
  injectStaticAssetLinks(islands?: string[]): string;
  renderPartialWithContext(partial: string, context: Record<string, any>): string;
  setTitleFromBrandingOrOverride(title: string | undefined, branding: Branding): string;
}

// IBridgeClient: Adapter for all Bridge API calls
export interface IBridgeClient {
  prepareInvoice(storeId: string, data: object): Promise<any>;
  fetchInvoice(invoiceId: string): Promise<any>;
  getPublicProfile(storeId: string): Promise<any>;
  getProfile(storeId: string): Promise<any>;
  cancelInvoiceCreateTx(storeId: string, invoiceId: string, apiKey: string): Promise<any>;
  cancelInvoiceDTO(storeId: string, invoiceId: string, apiKey: string): Promise<any>;
  createRefundTx(storeId: string, invoiceId: string, amount: number, memo: string, apiKey: string): Promise<any>;
  archiveInvoice(storeId: string, invoiceId: string, apiKey: string): Promise<any>;
  createSubscriptionInvoice(storeId: string, subscriptionId: string, ttl_seconds: number, memo: string, apiKey: string): Promise<any>;
  createSubscription(storeId: string, dto: object, apiKey: string): Promise<any>;
  patchStoreActivate(storeId: string, active: boolean): Promise<{ active: boolean }>;
  fetchStoreProfile(storeId: string): Promise<any>;
  fetchPublicProfile(storeId: string): Promise<any>;
  normalizeBridgeResponse(res: any): any;
  mapBridgeError(error: any): { message: string; code?: string | number };
}

// IHydrationInjector: Injects hydration objects into SSR templates
export interface IHydrationInjector {
  inject(hydrationObject: Record<string, any>): string;
}

// IMerchantRouteHandlers: Merchant SSR endpoints & actions
export interface IMerchantRouteHandlers {
  handleMerchantGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleMerchantPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleCancelInvoice(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleRefundInvoice(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleArchiveInvoice(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleGenerateInvoiceNow(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleSendEmail(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleCreateSubscription(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleCancelSubscription(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleManageSubscriptionGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handlePrepareInvoicePost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleSaveBrandingProfile(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleRotateApiKeys(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleFilterSubmit(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  setNoCacheHeaders(req: Express.Request, res: Express.Response, next: Express.NextFunction): void;
  refetchAfterAction(action: string, req: Express.Request, res: Express.Response): Promise<void>;
  handleApiKeysMaskOnReload(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  refetchPublicProfileAfterSave(storeId: string, req: Express.Request, res: Express.Response): Promise<void>;
}

// IAdminRouteHandlers: Admin SSR endpoints & actions
export interface IAdminRouteHandlers {
  handleLoginPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleStoresPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleRotateKeysPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleTokenConfigPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleBootstrapPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleSyncOnchainPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handlePollerRestartPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleWebhooksRetryPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleAdminGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleStoreActivatePatch(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleSettingsPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  omitSecretsFromViewPropsAndHydration(props: object): object;
  enforceAdminContextDataScopes(req: Express.Request, res: Express.Response): void;
  handleWebhooksGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
}

// IPublicRouteHandlers: Public SSR endpoints & actions
export interface IPublicRouteHandlers {
  handleCheckoutPost(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleMagicLinkGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleStatusGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleInvoiceGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  handleLandingGet(req: Express.Request, res: Express.Response, next: Express.NextFunction): Promise<void>;
  setNoCacheHeaders(res: Express.Response): void;
}

// IExpressApp: Express app-wide middleware contracts
export interface IExpressApp {
  csrfExemptionMiddleware(): void;
  helmetCSPMiddleware(): void;
}

// IInvoiceService: Invoice business logic
export interface IInvoiceService {
  createInvoice(storeId: string, amount: number, ttl: number, memo: string): Promise<InvoiceDTO>;
  fetchInvoice(invoiceId: string): Promise<InvoiceDTO>;
  fetchFilteredInvoices(storeId: string, filterParams: object): Promise<InvoiceDTO[]>;
}

// ISubscriptionService: Subscription business logic
export interface ISubscriptionService {
  createSubscription(storeId: string, dto: object, apiKey: string): Promise<SubscriptionDTO>;
  cancelSubscription(storeId: string, subscriptionId: string): Promise<SubscriptionDTO>;
  fetchSubscriptions(storeId: string): Promise<SubscriptionDTO[]>;
  fetchSubscriptionDetail(storeId: string, subscriptionId: string): Promise<SubscriptionDTO>;
  fetchFilteredSubscriptions(storeId: string, filterParams: object): Promise<SubscriptionDTO[]>;
}

// IStoreService: Store/key rotation logic
export interface IStoreService {
  rotateApiKeys(storeId: string): Promise<{ apiKey: string; hmacSecret: string }>;
}

// IMagicLinkService: Magic-link parsing & validation
export interface IMagicLinkService {
  validateAndParse(
    u_blob: string,
    context: { storeId: string; invoiceId: string }
  ): Promise<{ payload: MagicLinkPayload; invoice: InvoiceDTO }>;
}

// IAuthService: Session and admin authentication control
export interface IAuthService {
  requireSession(
    req: Express.Request,
    res: Express.Response,
    next: Express.NextFunction
  ): void;
  requireAdminSession(
    req: Express.Request,
    res: Express.Response,
    next: Express.NextFunction
  ): void;
}

// NoCacheHeaderSetter: Utility for setting response headers
export interface NoCacheHeaderSetter {
  set(res: Express.Response): void;
}

// BrandColorSanitizer: Utility for sanitizing brandColor with regex and fallback
export interface BrandColorSanitizer {
  sanitize(brandColor: string | undefined): string;
}

// BrandingSSRInjector: Utility for SSR branding context injection
export interface BrandingSSRInjector {
  injectBranding(res: Express.Response, storeId?: string): Promise<void>;
}
