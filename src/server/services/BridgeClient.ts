import axios, { AxiosInstance } from 'axios';
import type { IBridgeClient } from '../../shared/contracts/interfaces';
import type { InvoiceDTO, Branding, SubscriptionDTO } from '../../shared/models/dto';

type MappedBridgeError = { message: string; code?: string | number };

type BridgeClientOptions = {
  baseUrl: string;
  apiKey?: string;
  adminKey?: string;
  timeoutMs?: number;
  network?: string;
};

export class BridgeClient implements IBridgeClient {
  private axios: AxiosInstance;
  private apiKey?: string;
  private adminKey?: string;
  private network?: string;

  constructor(options: BridgeClientOptions) {
    this.apiKey = options.apiKey;
    this.adminKey = options.adminKey;
    this.network = options.network;
    this.axios = axios.create({
      baseURL: options.baseUrl,
      timeout: options.timeoutMs || 6000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  async prepareInvoice(storeId: string, data: object): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/prepare-invoice`,
        data,
        this.apiKey ? { headers: { 'X-API-Key': this.apiKey } } : undefined
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async fetchInvoice(invoiceId: string): Promise<any> {
    try {
      const res = await this.axios.get(
        `/api/v1/invoices/${invoiceId}`,
        this.apiKey ? { headers: { 'X-API-Key': this.apiKey } } : undefined
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async getPublicProfile(storeId: string): Promise<any> {
    try {
      const res = await this.axios.get(
        `/api/v1/stores/${storeId}/public-profile`
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async getProfile(storeId: string): Promise<any> {
    try {
      const res = await this.axios.get(
        `/api/v1/stores/${storeId}/profile`,
        this.apiKey ? { headers: { 'X-API-Key': this.apiKey } } : undefined
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async cancelInvoiceCreateTx(storeId: string, invoiceId: string, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/invoices/${invoiceId}/cancel/create-tx`,
        {},
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async cancelInvoiceDTO(storeId: string, invoiceId: string, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/invoices/${invoiceId}/cancel`,
        {},
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async createRefundTx(storeId: string, invoiceId: string, amount: number, memo: string, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/invoices/${invoiceId}/refund/create-tx`,
        { amount, memo },
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async archiveInvoice(storeId: string, invoiceId: string, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/invoices/${invoiceId}/archive`,
        {},
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async createSubscriptionInvoice(storeId: string, subscriptionId: string, ttl_seconds: number, memo: string, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/subscriptions/${subscriptionId}/prepare-invoice`,
        { ttl_seconds, memo },
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async createSubscription(storeId: string, dto: object, apiKey: string): Promise<any> {
    try {
      const res = await this.axios.post(
        `/api/v1/stores/${storeId}/subscriptions`,
        dto,
        { headers: { 'X-API-Key': apiKey } }
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async patchStoreActivate(storeId: string, active: boolean): Promise<{ active: boolean }> {
    if (!storeId || typeof storeId !== 'string') {
      throw { message: 'Invalid storeId for activation', code: 400 };
    }
    if (typeof active !== 'boolean') {
      throw { message: 'Invalid activation flag', code: 400 };
    }
    try {
      const res = await this.axios.patch(
        `/api/admin/stores/${storeId}/activate`,
        { active },
        this.adminKey ? { headers: { 'X-API-Key': this.adminKey } } : undefined
      );
      if (!res.data || typeof res.data.active !== 'boolean') {
        throw { message: 'Malformed response from Bridge (activate)', code: 502 };
      }
      return { active: res.data.active };
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async fetchStoreProfile(storeId: string): Promise<any> {
    try {
      const res = await this.axios.get(
        `/api/v1/stores/${storeId}/profile`,
        this.apiKey ? { headers: { 'X-API-Key': this.apiKey } } : undefined
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  async fetchPublicProfile(storeId: string): Promise<any> {
    try {
      const res = await this.axios.get(
        `/api/v1/stores/${storeId}/public-profile`
      );
      return this.normalizeBridgeResponse(res.data);
    } catch (err) {
      throw this.mapBridgeError(err);
    }
  }

  normalizeBridgeResponse(res: any): InvoiceDTO | SubscriptionDTO | Branding | object {
    // Invoice normalization (InvoiceDTO)
    if (
      res &&
      (typeof res.invoiceId === 'string' || typeof res.id === 'string') &&
      typeof res.amountSats === 'number'
    ) {
      return {
        invoiceId: typeof res.invoiceId === 'string' ? res.invoiceId : res.id,
        storeId: typeof res.storeId === 'string' ? res.storeId : '',
        status: res.status,
        amountSats: res.amountSats,
        usdAtCreate: res.usdAtCreate,
        quoteExpiresAt: res.quoteExpiresAt,
        merchantPrincipal: res.merchantPrincipal,
        payer: Object.prototype.hasOwnProperty.call(res, 'payer') ? res.payer : null,
        txId: Object.prototype.hasOwnProperty.call(res, 'txId') ? res.txId : null,
        memo: Object.prototype.hasOwnProperty.call(res, 'memo') ? res.memo : null,
        subscriptionId: Object.prototype.hasOwnProperty.call(res, 'subscriptionId') ? res.subscriptionId : null,
        createdAt: Object.prototype.hasOwnProperty.call(res, 'createdAt') ? res.createdAt : null,
        refundAmount: Object.prototype.hasOwnProperty.call(res, 'refundAmount') ? res.refundAmount : null,
        refundTxId: Object.prototype.hasOwnProperty.call(res, 'refundTxId') ? res.refundTxId : null,
        store: res.store
          ? {
              displayName: res.store.displayName,
              logoUrl: res.store.logoUrl,
              brandColor: res.store.brandColor,
            }
          : undefined,
      } as InvoiceDTO;
    }
    // Branding normalization
    if (
      res &&
      typeof res.displayName === 'string'
    ) {
      return {
        displayName: res.displayName,
        logoUrl: typeof res.logoUrl === 'string' ? res.logoUrl : null,
        brandColor: typeof res.brandColor === 'string' ? res.brandColor : null,
        supportEmail: typeof res.supportEmail === 'string' ? res.supportEmail : null,
        supportUrl: typeof res.supportUrl === 'string' ? res.supportUrl : null,
        active: typeof res.active === 'boolean' ? res.active : undefined,
        deactivationReason: typeof res.deactivationReason === 'string' ? res.deactivationReason : null,
      } as Branding;
    }
    // SubscriptionDTO normalization
    if (
      res &&
      typeof res.subscriptionId === 'string' &&
      typeof res.amountSats === 'number'
    ) {
      return {
        subscriptionId: res.subscriptionId,
        storeId: res.storeId,
        status: res.status,
        amountSats: res.amountSats,
        intervalBlocks: res.intervalBlocks,
        subscriberPrincipal: res.subscriberPrincipal,
        nextDue: res.nextDue,
        lastBilled: res.lastBilled,
        mode: res.mode,
      } as SubscriptionDTO;
    }
    // Fallback: return as plain object (never leak extraneous fields)
    return {};
  }

  mapBridgeError(error: any): MappedBridgeError {
    let code: string | number | undefined = undefined;
    let message: string = 'An unexpected error occurred.';
    if (axios.isAxiosError(error)) {
      const resp = error.response;
      code = resp?.status;
      if (resp?.status === 401 || resp?.status === 403) {
        message = 'Session expired or unauthorized.';
      } else if (resp?.status === 404) {
        message = 'Resource not found.';
      } else if (resp?.status === 409) {
        message = 'Invalid operation (conflict).';
      } else if (resp?.status === 422) {
        message = 'Validation failed.';
      } else if (resp?.status === 500) {
        message = 'Server error. Please try again later.';
      } else if (resp && resp.data && typeof resp.data.message === 'string') {
        message = resp.data.message;
      }
    } else if (error && typeof error.code !== 'undefined') {
      code = error.code;
      message = typeof error.message === 'string' ? error.message : 'An unexpected error occurred.';
    } else if (error instanceof Error && typeof error.message === 'string') {
      message = error.message;
    }
    return { message, code };
  }
}

export { BridgeClient };
