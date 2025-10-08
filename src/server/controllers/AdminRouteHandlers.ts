import type {
  IBridgeClient,
  IBrandingService,
  IHydrationInjector,
  ISSRViewRenderer,
  IErrorMiddleware,
  IAuthService,
} from '../../shared/contracts/interfaces';
import { StoreCreationValidator } from './admin/StoreCreationValidator';
import { SecretFieldOmitter } from './admin/SecretFieldOmitter';
import { AdminContextScopeEnforcer } from './admin/AdminContextScopeEnforcer';
import { BrandingCssVariableInjector } from './admin/BrandingCssVariableInjector';

export class AdminRouteHandlers {
  private bridgeClient: IBridgeClient;
  private brandingService: IBrandingService;
  private hydrationInjector: IHydrationInjector;
  private ssrViewRenderer: ISSRViewRenderer;
  private errorMiddleware: IErrorMiddleware;
  private authService: IAuthService;
  private storeCreationValidator: StoreCreationValidator;
  private secretFieldOmitter: SecretFieldOmitter;
  private adminContextScopeEnforcer: AdminContextScopeEnforcer;
  private brandingCssVariableInjector: BrandingCssVariableInjector;

  constructor(deps: {
    bridgeClient: IBridgeClient;
    brandingService: IBrandingService;
    hydrationInjector: IHydrationInjector;
    ssrViewRenderer: ISSRViewRenderer;
    errorMiddleware: IErrorMiddleware;
    authService: IAuthService;
    storeCreationValidator: StoreCreationValidator;
    secretFieldOmitter: SecretFieldOmitter;
    adminContextScopeEnforcer: AdminContextScopeEnforcer;
    brandingCssVariableInjector: BrandingCssVariableInjector;
  }) {
    this.bridgeClient = deps.bridgeClient;
    this.brandingService = deps.brandingService;
    this.hydrationInjector = deps.hydrationInjector;
    this.ssrViewRenderer = deps.ssrViewRenderer;
    this.errorMiddleware = deps.errorMiddleware;
    this.authService = deps.authService;
    this.storeCreationValidator = deps.storeCreationValidator;
    this.secretFieldOmitter = deps.secretFieldOmitter;
    this.adminContextScopeEnforcer = deps.adminContextScopeEnforcer;
    this.brandingCssVariableInjector = deps.brandingCssVariableInjector;
  }

  async handleLoginPost(req, res, next): Promise<void> {
    try {
      const { username, password } = req.body;
      if (typeof username !== 'string' || typeof password !== 'string') {
        res.status(400);
        const branding = await this.brandingService.fetchBranding('');
        return res.render('error.ejs', {
          error: { message: 'Missing credentials.', code: 400 },
          branding,
        });
      }
      const expectedUser = process.env.ADMIN_USER || 'admin';
      const expectedPass = process.env.ADMIN_PASS || '';
      if (
        username === expectedUser &&
        (expectedPass ? password === expectedPass : true)
      ) {
        req.session.admin = { id: 'admin', name: username };
        return res.redirect('/admin');
      }
      const branding = await this.brandingService.fetchBranding('');
      res.status(401);
      return res.render('error.ejs', {
        error: { message: 'Invalid credentials.', code: 401 },
        branding,
      });
    } catch (err) {
      next(err);
    }
  }

  async handleStoresPost(req, res, next): Promise<void> {
    try {
      const stores = await this.bridgeClient.listStores();
      const existingPrincipals = stores.map((s) => s.principal);
      const newStoreDTO = this.storeCreationValidator.validateAndBuildStoreDTO(
        req.body,
        existingPrincipals
      );
      await this.bridgeClient.createStore(newStoreDTO);
      const newStores = await this.bridgeClient.listStores();
      const branding = await this.brandingService.fetchBranding('');
      this.enforceAdminContextDataScopes(req, res, [newStores]);
      res.render('admin/stores.ejs', {
        branding,
        stores: newStores,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleRotateKeysPost(req, res, next): Promise<void> {
    try {
      const { storeId } = req.params;
      if (typeof storeId !== 'string') throw new Error('Invalid storeId');
      const branding = await this.brandingService.fetchBranding(storeId);
      const keys = await this.bridgeClient.rotateApiKeys(storeId);
      if (req.session) req.session.latestApiKeys = { ...keys, revealed: true };
      res.render('admin/keys.ejs', {
        branding,
        apiKey: keys.apiKey,
        hmacSecret: keys.hmacSecret,
        oneTimeReveal: true,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleTokenConfigPost(req, res, next): Promise<void> {
    try {
      const { contractAddress, contractName } = req.body;
      if (
        typeof contractAddress !== 'string' ||
        typeof contractName !== 'string'
      ) {
        throw { status: 400, message: 'Invalid contract address or name' };
      }
      const result = await this.bridgeClient.setSbtcTokenConfig({
        contractAddress,
        contractName,
      });
      const branding = await this.brandingService.fetchBranding('');
      const hydration = { unsignedCall: result.unsignedCall };
      res.render('admin/token.ejs', {
        branding,
        hydrationScript: this.hydrationInjector.inject(hydration),
        unsignedCall: result.unsignedCall,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleBootstrapPost(req, res, next): Promise<void> {
    try {
      const result = await this.bridgeClient.bootstrap();
      const branding = await this.brandingService.fetchBranding('');
      const hydration = { unsignedCall: result.unsignedCall };
      res.render('admin/bootstrap.ejs', {
        branding,
        hydrationScript: this.hydrationInjector.inject(hydration),
        unsignedCall: result.unsignedCall,
        bootstrapState: result.bootstrapState,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleSyncOnchainPost(req, res, next): Promise<void> {
    try {
      const { storeId } = req.params;
      if (typeof storeId !== 'string') throw new Error('Invalid storeId');
      const result = await this.bridgeClient.syncOnchain(storeId);
      const branding = await this.brandingService.fetchBranding(storeId);
      const hydration = { unsignedCalls: result.unsignedCalls };
      res.render('admin/sync.ejs', {
        branding,
        hydrationScript: this.hydrationInjector.inject(hydration),
        unsignedCalls: result.unsignedCalls,
        syncState: result.syncState,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handlePollerRestartPost(req, res, next): Promise<void> {
    try {
      const result = await this.bridgeClient.restartPoller();
      const branding = await this.brandingService.fetchBranding('');
      res.render('admin/poller.ejs', {
        branding,
        pollerStatus: result.pollerStatus,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleWebhooksRetryPost(req, res, next): Promise<void> {
    try {
      const { webhookLogId } = req.body;
      if (typeof webhookLogId !== 'string' || !webhookLogId)
        throw new Error('Invalid webhookLogId');
      await this.bridgeClient.retryWebhook(webhookLogId);
      const branding = await this.brandingService.fetchBranding('');
      const webhooks = await this.bridgeClient.fetchWebhooks();
      res.render('admin/webhooks.ejs', {
        branding,
        webhooks,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleAdminGet(req, res, next): Promise<void> {
    try {
      this.enforceAdminContextDataScopes(req, res);
      const path = req.path;
      let viewName = 'admin/admin-home.ejs';
      let viewProps: Record<string, any> = {};
      if (/^\/admin\/stores/.test(path)) {
        const stores = await this.bridgeClient.listStores();
        viewName = 'admin/stores.ejs';
        viewProps.stores = stores;
      } else if (/^\/admin\/keys/.test(path)) {
        viewName = 'admin/keys.ejs';
      } else if (/^\/admin\/token/.test(path)) {
        viewName = 'admin/token.ejs';
      } else if (/^\/admin\/bootstrap/.test(path)) {
        viewName = 'admin/bootstrap.ejs';
      } else if (/^\/admin\/sync/.test(path)) {
        viewName = 'admin/sync.ejs';
      } else if (/^\/admin\/poller/.test(path)) {
        viewName = 'admin/poller.ejs';
      } else if (/^\/admin\/webhooks/.test(path)) {
        const webhooks = await this.bridgeClient.fetchWebhooks();
        viewName = 'admin/webhooks.ejs';
        viewProps.webhooks = webhooks;
      }
      const branding = await this.brandingService.fetchBranding('');
      this.enforceAdminContextDataScopes(req, res, [viewProps.stores]);
      viewProps.branding = branding;
      viewProps.brandCssStyle = this.brandingCssVariableInjector.generateBrandCssVariableStyle(
        branding.brandColor,
        '#0070f3'
      );
      res.render(viewName, viewProps);
    } catch (err) {
      next(err);
    }
  }

  async handleStoreActivatePatch(req, res, next): Promise<void> {
    try {
      const { storeId } = req.params;
      const { active } = req.body;
      if (typeof storeId !== 'string' || typeof active !== 'boolean') {
        throw { status: 400, message: 'Invalid storeId or activation flag' };
      }
      await this.bridgeClient.patchStoreActivate(storeId, active);
      const branding = await this.brandingService.fetchBranding('');
      const stores = await this.bridgeClient.listStores();
      this.enforceAdminContextDataScopes(req, res, [stores]);
      res.render('admin/stores.ejs', {
        branding,
        stores,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  async handleSettingsPost(req, res, next): Promise<void> {
    try {
      const { brandColor, displayName, logoUrl, supportEmail, supportUrl } = req.body;
      const brandingUpdate = {
        brandColor:
          typeof brandColor === 'string' &&
          /^#[0-9A-Fa-f]{6}$/.test(brandColor)
            ? brandColor
            : '#0070f3',
        displayName: typeof displayName === 'string' ? displayName.trim() : '',
        logoUrl: typeof logoUrl === 'string' ? logoUrl.trim() : null,
        supportEmail:
          typeof supportEmail === 'string' ? supportEmail.trim() : null,
        supportUrl:
          typeof supportUrl === 'string' ? supportUrl.trim() : null,
      };
      await this.bridgeClient.updateSettings(brandingUpdate);
      const branding = await this.brandingService.fetchBranding('');
      res.render('admin/settings.ejs', {
        branding,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }

  omitSecretsFromViewPropsAndHydration(props: Record<string, any>): Record<string, any> {
    return this.secretFieldOmitter.omitSecretsFromProps(props);
  }

  enforceAdminContextDataScopes(req, res, dtos?: any[]): void {
    this.adminContextScopeEnforcer.enforceScope(req, res, dtos);
  }

  async handleWebhooksGet(req, res, next): Promise<void> {
    try {
      const branding = await this.brandingService.fetchBranding('');
      const filters = {};
      if (req.query.status) filters['status'] = req.query.status;
      if (req.query.storeId) filters['storeId'] = req.query.storeId;
      const webhooks = await this.bridgeClient.fetchWebhooks(filters);
      res.render('admin/webhooks.ejs', {
        branding,
        webhooks,
        brandCssStyle: this.brandingCssVariableInjector.generateBrandCssVariableStyle(
          branding.brandColor,
          '#0070f3'
        ),
      });
    } catch (err) {
      next(err);
    }
  }
}
