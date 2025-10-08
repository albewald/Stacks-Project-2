import { StatusStripDomRenderer } from './helpers/StatusStripDomRenderer';
import { StatusPollingBackoffManager } from './helpers/StatusPollingBackoffManager';
import { StatusStripStatusMapper } from './helpers/StatusStripStatusMapper';

export class StatusStripIsland {
  private static domRenderer = new StatusStripDomRenderer();
  private static backoffManager = new StatusPollingBackoffManager();

  static pollStatus(): void {
    const hydration = (window as any).__PAGE__;
    fetch(`/status/${hydration.invoiceId}`, { headers: { Accept: 'application/json' } })
      .then((response) => {
        StatusStripIsland.handleStatusResponse(response);
        StatusStripIsland.backoffManager.resetDelay();
      })
      .catch((err) => {
        StatusStripIsland.handleStatusError(err);
        StatusStripIsland.backoffManager.backoffAndRetry(StatusStripIsland.pollStatus.bind(StatusStripIsland));
      });
  }

  static handleVisibilityChange(): void {
    if (document.hidden) {
      StatusStripIsland.backoffManager.suspend();
    } else {
      const hydration = (window as any).__PAGE__;
      const currentStatus = StatusStripIsland.domRenderer.getCurrentStatus();
      const isTerminal = StatusStripStatusMapper.isTerminalStatus(currentStatus as string);
      StatusStripIsland.backoffManager.resume(StatusStripIsland.pollStatus.bind(StatusStripIsland), isTerminal);
    }
  }

  static handleBeforeUnload(): void {
    StatusStripIsland.backoffManager.clearPolling();
  }

  static handleStatusResponse(response: Response): void {
    response.json().then((dto) => {
      const status: string = dto.status;
      if (status !== StatusStripIsland.domRenderer.getCurrentStatus()) {
        StatusStripIsland.domRenderer.updateStatus(status);
      }
      StatusStripIsland.domRenderer.hideError();
      if (StatusStripStatusMapper.isTerminalStatus(status)) {
        StatusStripIsland.backoffManager.clearPolling();
      }
    }).catch(() => {
      StatusStripIsland.domRenderer.showError('Error parsing payment status. Retrying…');
    });
  }

  static handleStatusError(_error: any): void {
    StatusStripIsland.domRenderer.showError('Error fetching payment status. Retrying…');
    StatusStripIsland.backoffManager.backoffAndRetry(StatusStripIsland.pollStatus.bind(StatusStripIsland));
  }

  static handleHydration(hydration: { invoiceId: string }): void {
    if (!StatusStripIsland.domRenderer.validateAndInitHydration(hydration)) {
      StatusStripIsland.domRenderer.showError("Invalid status-strip configuration (missing invoiceId).");
      StatusStripIsland.backoffManager.clearPolling();
      return;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const hydration = (window as any).__PAGE__;
  StatusStripIsland.handleHydration(hydration);
  StatusStripIsland.pollStatus();
  StatusStripIsland.backoffManager.startPolling(StatusStripIsland.pollStatus.bind(StatusStripIsland));
});

document.addEventListener('visibilitychange', StatusStripIsland.handleVisibilityChange.bind(StatusStripIsland));
window.addEventListener('beforeunload', StatusStripIsland.handleBeforeUnload.bind(StatusStripIsland));
