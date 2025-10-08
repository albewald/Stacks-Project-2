import type {
  IBridgeClient,
  IBrandingService,
  IHydrationInjector,
  ISSRViewRenderer,
  IErrorMiddleware,
  IAuthService,
  IInvoiceService,
  ISubscriptionService,
  IStoreService
} from '../../shared/contracts/interfaces';
import { InputValidationDelegate } from './merchant/InputValidationDelegate';
import { ApiKeyRevealStateManager } from './merchant/ApiKeyRevealStateManager';
import { HydrationObjectBuilder } from './merchant/HydrationObjectBuilder';
import { BrandingContextFetcher } from './merchant/BrandingContextFetcher';

export class MerchantRouteHandlers {
  private bridgeClient: IBridgeClient;
  private brandingService: IBrandingService;
  private hydrationInjector: IHydrationInjector;
  private ssrViewRenderer: typeof import('../../server/views/SSRViewRenderer').SSRViewRenderer;
  private errorMiddleware: IErrorMiddleware;
  private authService: IAuthService;
  private invoiceService: IInvoiceService;
  private subscriptionService: ISubscriptionService;
  private storeService: IStoreService;
  private inputValidator: InputValidationDelegate;
  private apiKeyRevealStateManager: ApiKeyRevealStateManager;
  private hydrationBuilder: HydrationObjectBuilder;
  private brandingFetcher: BrandingContextFetcher;

  constructor(deps: {
    bridgeClient: IBridgeClient,
    brandingService: IBrandingService,
    hydrationInjector: IHydrationInjector,
    ssrViewRenderer: typeof import('../../server/views/SSRViewRenderer').SSRViewRenderer,
    errorMiddleware: IErrorMiddleware,
    authService: IAuthService,
    invoiceService: IInvoiceService,
    subscriptionService: ISubscriptionService,
    storeService: IStoreService,
    inputValidator: InputValidationDelegate,
    apiKeyRevealStateManager: ApiKeyRevealStateManager,
    hydrationBuilder: HydrationObjectBuilder,
    brandingFetcher: BrandingContextFetcher
  }) {
    this.bridgeClient = deps.bridgeClient;
    this.brandingService = deps.brandingService;
    this.hydrationInjector = deps.hydrationInjector;
    this.ssrViewRenderer = deps.ssrViewRenderer;
    this.errorMiddleware = deps.errorMiddleware;
    this.authService = deps.authService;
    this.invoiceService = deps.invoiceService;
    this.subscriptionService = deps.subscriptionService;
    this.storeService = deps.storeService;
    this.inputValidator = deps.inputValidator;
    this.apiKeyRevealStateManager = deps.apiKeyRevealStateManager;
    this.hydrationBuilder = deps.hydrationBuilder;
    this.brandingFetcher = deps.brandingFetcher;
  }

  public async handleMerchantGet(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.params.storeId || req.session.storeId;
      const branding = await this.brandingService.fetchBranding(storeId);
      branding.brandColor = this.inputValidator.sanitizeBrandColor(branding.brandColor);
      res.locals.branding = branding;
      this.setNoCacheHeaders(req, res, () => {});
      let hydration: object | undefined = undefined;
      if (req.path.endsWith('/pos')) {
        hydration = this.hydrationBuilder.buildPosHydration(storeId);
      }
      res.render('merchant/pos.ejs', {
        branding,
        hydration
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleMerchantPost(req: any, res: any, next: any): Promise<void> {
    try {
      const { amount, ttl, memo } = this.inputValidator.validateInvoiceInput(req.body);
      const invoice = await this.invoiceService.createInvoice(
        req.session.storeId,
        amount,
        ttl,
        memo
      );
      const hydration = this.hydrationBuilder.buildInvoiceHydration(invoice.invoiceId);
      res.render('merchant/invoice.ejs', {
        branding: res.locals.branding,
        invoice,
        hydration
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleCancelInvoice(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const invoiceId = req.body.invoiceId || req.params.invoiceId;
      let result = await this.bridgeClient.cancelInvoiceCreateTx(storeId, invoiceId, req.session.apiKey);
      if (!result || !result.unsignedCall) {
        result = await this.bridgeClient.cancelInvoiceDTO(storeId, invoiceId, req.session.apiKey);
      }
      const updatedInvoice = await this.invoiceService.fetchInvoice(invoiceId);
      res.render('merchant/invoice-canceled.ejs', {
        branding: res.locals.branding,
        invoice: updatedInvoice
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleRefundInvoice(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const invoiceId = req.body.invoiceId || req.params.invoiceId;
      const refundAmount = Number(req.body.amount);
      const refundMemo = typeof req.body.memo === 'string' ? req.body.memo : '';
      const result = await this.bridgeClient.createRefundTx(
        storeId,
        invoiceId,
        refundAmount,
        refundMemo,
        req.session.apiKey
      );
      const updatedInvoice = await this.invoiceService.fetchInvoice(invoiceId);
      res.render('merchant/invoice-refunded.ejs', {
        branding: res.locals.branding,
        invoice: updatedInvoice
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleArchiveInvoice(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const invoiceId = req.body.invoiceId || req.params.invoiceId;
      await this.bridgeClient.archiveInvoice(storeId, invoiceId, req.session.apiKey);
      res.render('merchant/invoice-archived.ejs', {
        branding: res.locals.branding
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleGenerateInvoiceNow(req: any, res: any, next: any): Promise<void> {
    try {
      const validated = this.inputValidator.validateInvoiceInput(req.body);
      const invoice = await this.bridgeClient.createSubscriptionInvoice(
        req.session.storeId,
        req.body.subscriptionId,
        validated.ttl,
        validated.memo,
        req.session.apiKey
      );
      const hydration = this.hydrationBuilder.buildInvoiceHydration(invoice.invoiceId);
      res.render('merchant/invoice-success.ejs', {
        branding: res.locals.branding,
        invoice,
        hydration
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleSendEmail(req: any, res: any, next: any): Promise<void> {
    try {
      res.render('merchant/send-email-success.ejs', {
        branding: res.locals.branding
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleCreateSubscription(req: any, res: any, next: any): Promise<void> {
    try {
      const dto = this.inputValidator.validateSubscriptionInput(req.body);
      const sub = await this.subscriptionService.createSubscription(
        req.session.storeId,
        dto,
        req.session.apiKey
      );
      res.render('merchant/subscription-created.ejs', {
        branding: res.locals.branding,
        subscription: sub
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleCancelSubscription(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const subscriptionId = req.body.subscriptionId || req.params.subscriptionId;
      const canceled = await this.subscriptionService.cancelSubscription(storeId, subscriptionId);
      const subs = await this.subscriptionService.fetchSubscriptions(storeId);
      res.render('merchant/subscription-canceled.ejs', {
        branding: res.locals.branding,
        canceled,
        subscriptions: subs
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleManageSubscriptionGet(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const subscriptionId = req.params.subscriptionId;
      const subscription = await this.subscriptionService.fetchSubscriptionDetail(storeId, subscriptionId);
      const branding = await this.brandingService.fetchBranding(storeId);
      res.render('merchant/manage-subscription.ejs', {
        branding,
        subscription
      });
    } catch (err) {
      next(err);
    }
  }

  public async handlePrepareInvoicePost(req: any, res: any, next: any): Promise<void> {
    try {
      const { amount, ttl, memo } = this.inputValidator.validateInvoiceInput(req.body);
      const invoice = await this.invoiceService.createInvoice(
        req.session.storeId,
        amount,
        ttl,
        memo
      );
      const hydration = this.hydrationBuilder.buildInvoiceHydration(invoice.invoiceId);
      res.render('merchant/pos-payment.ejs', {
        branding: res.locals.branding,
        invoice,
        hydration
      });
    } catch (err) {
      next(err);
    }
  }

  public async handleSaveBrandingProfile(req: any, res: any, next: any): Promise<void> {
    try {
      const validatedProfile = this.inputValidator.validateBrandingProfileInput(req.body);
      await (this.brandingService as any).saveBrandingProfile(req.session.storeId, validatedProfile);
      const branding = await this.brandingFetcher.fetchPublicBrandingOrFallback(req.session.storeId, this.brandingService);
      res.render('merchant/branding.ejs', { branding });
    } catch (err) {
      next(err);
    }
  }

  public async handleRotateApiKeys(req: any, res: any, next: any): Promise<void> {
    try {
      const { apiKey, hmacSecret } = await this.storeService.rotateApiKeys(req.session.storeId);
      const result = this.apiKeyRevealStateManager.handleApiKeysRevealAndMask(
        req,
        res.locals.branding,
        apiKey,
        hmacSecret
      );
      res.render('merchant/api-keys.ejs', result);
    } catch (err) {
      next(err);
    }
  }

  public async handleFilterSubmit(req: any, res: any, next: any): Promise<void> {
    try {
      const storeId = req.session.storeId;
      const filterParams = req.body || req.query || {};
      let filtered: any[] = [];
      if (req.path.includes('subscriptions')) {
        filtered = await this.subscriptionService.fetchFilteredSubscriptions(storeId, filterParams);
      } else {
        filtered = await this.invoiceService.fetchFilteredInvoices(storeId, filterParams);
      }
      res.render('merchant/ledger-filtered.ejs', {
        branding: res.locals.branding,
        list: filtered
      });
    } catch (err) {
      next(err);
    }
  }

  public setNoCacheHeaders(_req: any, res: any, next: any): void {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    if (typeof next === 'function') next();
  }

  public async refetchAfterAction(action: string, req: any, res: any): Promise<void> {
    const storeId = req.session.storeId;
    const invoiceId = req.params.invoiceId || req.body.invoiceId;
    const subscriptionId = req.params.subscriptionId || req.body.subscriptionId;

    if (action === 'invoice') {
      const invoice = await this.invoiceService.fetchInvoice(invoiceId);
      res.render('merchant/invoice.ejs', {
        branding: res.locals.branding,
        invoice
      });
      return;
    }
    if (action === 'subscription') {
      const subscription = await this.subscriptionService.fetchSubscriptionDetail(storeId, subscriptionId);
      res.render('merchant/subscription.ejs', {
        branding: res.locals.branding,
        subscription
      });
      return;
    }
    if (action === 'branding') {
      const branding = await this.brandingService.fetchBranding(storeId);
      res.render('merchant/branding.ejs', { branding });
      return;
    }
    res.render('merchant/unknown-action.ejs', { branding: res.locals.branding });
  }

  public handleApiKeysMaskOnReload(req: any, res: any, next: any): void {
    const result = this.apiKeyRevealStateManager.handleApiKeysRevealAndMask(req, res.locals.branding);
    res.render('merchant/api-keys.ejs', result);
  }

  public async refetchPublicProfileAfterSave(storeId: string, req: any, res: any): Promise<void> {
    res.locals.branding = await this.brandingFetcher.fetchPublicBrandingOrFallback(storeId, this.brandingService);
  }
}
