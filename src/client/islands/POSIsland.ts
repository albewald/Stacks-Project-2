import { DrawerContentRenderer } from './helpers/DrawerContentRenderer';
import { POSElementBinder } from './helpers/POSElementBinder';
import { QRCodeUtility } from '../../shared/utils/QRCodeUtility';

export const POSIsland = (() => {
  let currentDrawerType: 'invoice' | 'subscription' | null = null;
  let currentDrawerId: string | null = null;

  function handleHydration(hydration: { storeId: string; [key: string]: any }): void {
    if (!hydration || typeof hydration.storeId !== 'string' || !hydration.storeId) {
      disablePOSUI('Missing or invalid hydration (storeId required)');
      return;
    }
    enablePOSUI();
    POSElementBinder.bindAllPOSEventHandlers({
      onFormSubmit: handleFormSubmit,
      onNewSaleClick: handleNewSaleClick,
      onCopyLinkClick: handleCopyLinkClick,
      onShowQRClick: handleShowQRClick,
      onDrawerToggle: handleDrawerToggle,
      onInvoiceRowClick: handleInvoiceRowClick,
      onSubscriptionRowClick: handleSubscriptionRowClick,
    });
    if ((hydration as any).magicLink) {
      drawQRCode();
    }
  }

  function handleCopyLinkClick(event: MouseEvent): void {
    event.preventDefault();
    const magicLink = (window as any).__PAGE__ && (window as any).__PAGE__.magicLink;
    navigator.clipboard.writeText(magicLink).then(() => {
      showCopyFeedback('Link copied!');
    });
  }

  function handleShowQRClick(event: MouseEvent): void {
    event.preventDefault();
    drawQRCode();
    const qrCanvas = document.getElementById('qr');
    if (qrCanvas) qrCanvas.style.display = '';
  }

  function handleNewSaleClick(event: MouseEvent): void {
    event.preventDefault();
    resetPOSUI();
  }

  function handleFormSubmit(form: HTMLFormElement, event: Event): void {
    event.preventDefault();
    const amountInput = form.querySelector('input[name="amount"]') as HTMLInputElement;
    const ttlInput = form.querySelector('input[name="ttl"]') as HTMLInputElement;
    const memoInput = form.querySelector('input[name="memo"]') as HTMLInputElement;
    const storeId = (window as any).__PAGE__ && (window as any).__PAGE__.storeId;
    const amount = amountInput && amountInput.value ? Number(amountInput.value) : 0;
    const ttl = ttlInput && ttlInput.value ? Number(ttlInput.value) : 0;
    const memo = memoInput && typeof memoInput.value === 'string' ? memoInput.value : '';
    disablePOSForm('Processing…');
    fetch(`/merchant/stores/${storeId}/prepare-invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ amount, ttl, memo })
    })
      .then(res => res.json())
      .then(dto => {
        if (dto && dto.magicLink) {
          (window as any).__PAGE__.magicLink = dto.magicLink;
          drawQRCode();
          showPaymentCard(dto);
        } else {
          showPOSFormError('Failed to create invoice.');
          enablePOSForm();
        }
      })
      .catch(() => {
        showPOSFormError('Network or validation error.');
        enablePOSForm();
      });
  }

  function handleInvoiceRowClick(event: MouseEvent): void {
    event.preventDefault();
    const row = event.currentTarget as HTMLElement;
    const invoiceId = row && row.dataset && row.dataset.invoiceId;
    currentDrawerType = 'invoice';
    currentDrawerId = invoiceId;
    const drawer = document.getElementById('detail-drawer') as HTMLElement;
    DrawerContentRenderer.renderInvoiceContent(invoiceId, drawer, (window as any).__PAGE__, closeDrawer);
    openDrawer();
  }

  function handleSubscriptionRowClick(event: MouseEvent): void {
    event.preventDefault();
    const row = event.currentTarget as HTMLElement;
    const subscriptionId = row && row.dataset && row.dataset.subscriptionId;
    currentDrawerType = 'subscription';
    currentDrawerId = subscriptionId;
    const drawer = document.getElementById('detail-drawer') as HTMLElement;
    DrawerContentRenderer.renderSubscriptionContent(subscriptionId, drawer, (window as any).__PAGE__, closeDrawer);
    openDrawer();
  }

  function drawQRCode(): void {
    const qrCanvas = document.getElementById('qr') as HTMLCanvasElement;
    const magicLink = (window as any).__PAGE__ && (window as any).__PAGE__.magicLink;
    QRCodeUtility.draw(qrCanvas, magicLink);
    qrCanvas.style.display = '';
  }

  function handleDrawerToggle(event: MouseEvent): void {
    event.preventDefault();
    const drawer = document.getElementById('detail-drawer');
    if (drawer.classList.contains('open')) {
      closeDrawer();
    } else if (currentDrawerType && currentDrawerId) {
      if (currentDrawerType === 'invoice') {
        DrawerContentRenderer.renderInvoiceContent(currentDrawerId, drawer, (window as any).__PAGE__, closeDrawer);
      } else if (currentDrawerType === 'subscription') {
        DrawerContentRenderer.renderSubscriptionContent(currentDrawerId, drawer, (window as any).__PAGE__, closeDrawer);
      }
      openDrawer();
    }
  }

  function updateUIForTerminal(status: string): void {
    clearPOSPolling();
    if (status === 'paid') {
      showPaidBanner();
      enableNewSale();
    } else if (status === 'expired' || status === 'canceled') {
      showExpiredBanner();
      enableNewSale();
    }
  }

  function closeDrawer(): void {
    const drawer = document.getElementById('detail-drawer');
    drawer.classList.remove('open');
    drawer.style.display = 'none';
    currentDrawerType = null;
    currentDrawerId = null;
  }

  function openDrawer(): void {
    const drawer = document.getElementById('detail-drawer');
    drawer.classList.add('open');
    drawer.style.display = '';
  }

  function resetPOSUI(): void {
    hidePaymentCard();
    enablePOSForm();
    clearPOSFormFields();
    hidePaidBanner();
    hideExpiredBanner();
    hidePOSFormError();
  }

  function enablePOSUI(): void {
    const posRoot = document.getElementById('pos-root');
    posRoot.removeAttribute('aria-disabled');
    enablePOSForm();
  }

  function disablePOSUI(message: string): void {
    const posRoot = document.getElementById('pos-root');
    posRoot.setAttribute('aria-disabled', 'true');
    showPOSFormError(message);
    disablePOSForm();
  }

  function disablePOSForm(message?: string): void {
    const form = document.getElementById('new-sale-form') as HTMLFormElement;
    form.querySelectorAll('input,button').forEach((el: any) => (el.disabled = true));
    if (message) showPOSFormError(message);
  }

  function enablePOSForm(): void {
    const form = document.getElementById('new-sale-form') as HTMLFormElement;
    form.querySelectorAll('input,button').forEach((el: any) => (el.disabled = false));
    hidePOSFormError();
  }

  function clearPOSFormFields(): void {
    const form = document.getElementById('new-sale-form') as HTMLFormElement;
    form.reset();
    const amount = form.querySelector('input[name="amount"]') as HTMLInputElement;
    const ttl = form.querySelector('input[name="ttl"]') as HTMLInputElement;
    const hydration = (window as any).__PAGE__;
    if (typeof hydration.defaultAmountSats === 'number') amount.value = String(hydration.defaultAmountSats);
    if (typeof hydration.defaultTtlSeconds === 'number') ttl.value = String(hydration.defaultTtlSeconds);
  }

  function showPaymentCard(dto: any): void {
    const paymentCard = document.getElementById('payment-card');
    paymentCard.style.display = '';
    const form = document.getElementById('new-sale-form');
    form.style.display = 'none';
  }

  function hidePaymentCard(): void {
    const paymentCard = document.getElementById('payment-card');
    paymentCard.style.display = 'none';
    const form = document.getElementById('new-sale-form');
    form.style.display = '';
  }

  function showPaidBanner(): void {
    let paidBanner = document.getElementById('paid-banner');
    if (!paidBanner) {
      paidBanner = document.createElement('div');
      paidBanner.id = 'paid-banner';
      paidBanner.className = 'banner paid';
      paidBanner.textContent = 'Paid ✓';
      const root = document.getElementById('pos-root');
      root.appendChild(paidBanner);
    }
    paidBanner.style.display = '';
  }

  function showExpiredBanner(): void {
    let expBanner = document.getElementById('expired-banner');
    if (!expBanner) {
      expBanner = document.createElement('div');
      expBanner.id = 'expired-banner';
      expBanner.className = 'banner expired';
      expBanner.textContent = 'Not Paid / Expired';
      const root = document.getElementById('pos-root');
      root.appendChild(expBanner);
    }
    expBanner.style.display = '';
  }

  function hidePaidBanner(): void {
    const paidBanner = document.getElementById('paid-banner');
    if (paidBanner) paidBanner.style.display = 'none';
  }

  function hideExpiredBanner(): void {
    const expBanner = document.getElementById('expired-banner');
    if (expBanner) expBanner.style.display = 'none';
  }

  function enableNewSale(): void {
    const btn = document.getElementById('new-sale');
    btn.removeAttribute('disabled');
  }

  function showCopyFeedback(msg: string): void {
    let feedback = document.getElementById('copy-feedback');
    if (!feedback) {
      feedback = document.createElement('div');
      feedback.id = 'copy-feedback';
      feedback.className = 'feedback copy';
      const root = document.getElementById('pos-root');
      root.appendChild(feedback);
    }
    feedback.textContent = msg;
    feedback.style.display = '';
    setTimeout(() => {
      feedback.style.display = 'none';
    }, 1400);
  }

  function showPOSFormError(msg: string): void {
    let err = document.getElementById('pos-form-error');
    if (!err) {
      err = document.createElement('div');
      err.id = 'pos-form-error';
      err.className = 'form-error';
      const form = document.getElementById('new-sale-form');
      form.parentNode.insertBefore(err, form);
    }
    err.textContent = msg;
    err.style.display = '';
  }

  function hidePOSFormError(): void {
    const err = document.getElementById('pos-form-error');
    if (err) err.style.display = 'none';
  }

  let pollingIntervalId: number | null = null;
  function clearPOSPolling(): void {
    if (pollingIntervalId !== null) {
      clearInterval(pollingIntervalId);
      pollingIntervalId = null;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    handleHydration((window as any).__PAGE__);
  });

  return {
    handleHydration,
    handleCopyLinkClick,
    handleShowQRClick,
    handleNewSaleClick,
    handleInvoiceRowClick,
    handleSubscriptionRowClick,
    drawQRCode,
    handleDrawerToggle,
    updateUIForTerminal,
  };
})();
