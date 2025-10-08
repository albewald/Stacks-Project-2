import type { IBridgeClient } from '../../shared/contracts/interfaces';
import type { InvoiceDTO } from '../../shared/models/dto';

export class InvoiceService {
  private bridgeClient: IBridgeClient;

  constructor(bridgeClient: IBridgeClient) {
    this.bridgeClient = bridgeClient;
  }

  async createInvoice(
    storeId: string,
    amount: number,
    ttl: number,
    memo: string
  ): Promise<InvoiceDTO> {
    const dto = await this.bridgeClient.prepareInvoice(storeId, { amount, ttl, memo });
    // Assumes bridgeClient.normalizeBridgeResponse already returns the DTO shape.
    return dto as InvoiceDTO;
  }

  async fetchInvoice(invoiceId: string): Promise<InvoiceDTO> {
    const dto = await this.bridgeClient.fetchInvoice(invoiceId);
    return dto as InvoiceDTO;
  }

  async fetchFilteredInvoices(storeId: string, filterParams: object): Promise<InvoiceDTO[]> {
    if (typeof (this.bridgeClient as any).fetchFilteredInvoices === "function") {
      const dtos = await (this.bridgeClient as any).fetchFilteredInvoices(storeId, filterParams);
      return Array.isArray(dtos) ? (dtos as InvoiceDTO[]) : [];
    }
    return [];
  }
}
