import { MagicLinkBlobParser } from './helpers/MagicLinkBlobParser';
import { QRCodeRenderer } from './helpers/QRCodeRenderer';

export const MagicLinkIsland = (() => {
  let walletOpenInProgress = false;
  let countdownInterval: number | null = null;
  let countdownExpiry: number | null = null;

  function getHydration(): any {
    return (window as any).__PAGE__;
  }

  function showErrorUI(message: string): void {
    const errorEl = document.getElementById('magiclink-error');
    errorEl.textContent = message;
    errorEl.style.display = '';
    disableWalletUI();
  }

  function hideErrorUI(): void {
    const errorEl = document.getElementById('magiclink-error');
    errorEl.textContent = '';
    errorEl.style.display = 'none';
  }

  function disableWalletUI(): void {
    const openWalletBtn = document.getElementById('open-wallet') as HTMLButtonElement;
    openWalletBtn.disabled = true;
    openWalletBtn.style.display = '';
  }

  function enableWalletUI(): void {
    const openWalletBtn = document.getElementById('open-wallet') as HTMLButtonElement;
    openWalletBtn.disabled = false;
    openWalletBtn.style.display = '';
  }

  function setWalletInProgressState(): void {
    const openWalletBtn = document.getElementById('open-wallet') as HTMLButtonElement;
    openWalletBtn.disabled = true;
  }

  function updateCountdownDisplay(secondsLeft: number): void {
    const el = document.getElementById('countdown');
    if (secondsLeft > 0) {
      const min = Math.floor(secondsLeft / 60);
      const sec = secondsLeft % 60;
      el.textContent = `${min}:${sec < 10 ? '0' : ''}${sec}`;
      el.style.display = '';
    } else {
      el.textContent = 'Expired';
      el.style.display = '';
    }
  }

  function startCountdown(expiryTimestamp: number): void {
    countdownExpiry = expiryTimestamp;
    clearCountdown();
    const tick = () => {
      const now = Date.now();
      const secondsLeft = Math.floor((expiryTimestamp - now) / 1000);
      updateCountdownDisplay(secondsLeft);
      if (secondsLeft <= 0) {
        clearCountdown();
        showErrorUI('This payment link has expired.');
        disableWalletUI();
      }
    };
    tick();
    countdownInterval = window.setInterval(tick, 1000);
  }

  function clearCountdown(): void {
    if (countdownInterval !== null) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  async function openWallet(): Promise<void> {
    if (walletOpenInProgress) return;
    walletOpenInProgress = true;
    hideErrorUI();
    setWalletInProgressState();
    const hydration = getHydration();
    let unsignedCall: any;
    try {
      unsignedCall = MagicLinkBlobParser.parseAndValidate(hydration.u).unsignedCall;
    } catch (err: any) {
      showErrorUI(err && err.message ? err.message : 'Malformed or expired payment link.');
      walletOpenInProgress = false;
      return;
    }
    if (!(window as any).StacksConnect) {
      showErrorUI('Wallet integration not available.');
      walletOpenInProgress = false;
      return;
    }
    (window as any).StacksConnect.request('stx_callContract', unsignedCall)
      .then(handleWalletBroadcastSuccess)
      .catch(handleWalletBroadcastError);
  }

  function handleDOMContentLoaded(): void {
    const hydration = getHydration();
    try {
      MagicLinkBlobParser.parseAndValidate(hydration.u);
    } catch (err: any) {
      showErrorUI(err && err.message ? err.message : 'This link is invalid or expired.');
      disableWalletUI();
      return;
    }
    setupAutoWalletOrButton();
    drawQRCode();
    if (hydration.quoteExpiresAt) {
      startCountdown(new Date(hydration.quoteExpiresAt).getTime());
    }
    bindButtons();
  }

  function handleBeforeUnload(): void {
    walletOpenInProgress = false;
    clearCountdown();
  }

  function drawQRCode(): void {
    const hydration = getHydration();
    const qrCanvas = document.getElementById('qr') as HTMLCanvasElement;
    QRCodeRenderer.draw(qrCanvas, hydration.magicLink);
  }

  function handleWalletBroadcastSuccess(res: any): void {
    walletOpenInProgress = false;
    const txid = res && (res.txid || res.txId);
    const hydration = getHydration();
    const txidEl = document.getElementById('txid');
    txidEl.textContent = txid || '';
    txidEl.style.display = '';
    const confirmEl = document.getElementById('magiclink-confirm');
    confirmEl.style.display = '';
    if (hydration && hydration.returnUrl && txid) {
      window.location.href = `${hydration.returnUrl}${hydration.returnUrl.includes('?') ? '&' : '?'}txid=${encodeURIComponent(txid)}`;
    }
  }

  function handleWalletBroadcastError(_err: any): void {
    walletOpenInProgress = false;
    showErrorUI('Payment failed, please try again.');
    enableWalletUI();
  }

  function handleHydration(hydration: { invoiceId: string; magicLink: string; returnUrl?: string | null; connectConfig?: Record<string, unknown>; u: string; quoteExpiresAt?: string | number; }): void {
    let parsed;
    try {
      parsed = MagicLinkBlobParser.parseAndValidate(hydration.u);
    } catch (err: any) {
      showErrorUI(err && err.message ? err.message : 'This link is invalid or expired.');
      disableWalletUI();
      return;
    }
    if (hydration.quoteExpiresAt) {
      startCountdown(new Date(hydration.quoteExpiresAt).getTime());
    }
  }

  function handleCopyLinkClick(): void {
    const hydration = getHydration();
    navigator.clipboard.writeText(hydration.magicLink).then(() => {
      const copyBtn = document.getElementById('copy-link');
      const prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = prev || 'Copy Link';
      }, 1200);
    });
  }

  function handleShowQRClick(): void {
    drawQRCode();
    const qrCanvas = document.getElementById('qr');
    qrCanvas.style.display = '';
  }

  function setupAutoWalletOrButton(): void {
    const openWalletBtn = document.getElementById('open-wallet') as HTMLButtonElement;
    openWalletBtn.onclick = openWallet;
    openWalletBtn.disabled = false;
    openWalletBtn.style.display = '';
    if (typeof (window as any).StacksConnect === 'object') {
      openWallet();
    }
  }

  function bindButtons(): void {
    const copyBtn = document.getElementById('copy-link');
    copyBtn.onclick = handleCopyLinkClick;
    const showQRBtn = document.getElementById('show-qr');
    showQRBtn.onclick = handleShowQRClick;
  }

  document.addEventListener('DOMContentLoaded', handleDOMContentLoaded);
  window.addEventListener('beforeunload', handleBeforeUnload);

  return {
    openWallet,
    handleDOMContentLoaded,
    handleBeforeUnload,
    drawQRCode,
    handleWalletBroadcastSuccess,
    handleWalletBroadcastError,
    handleHydration,
    handleCopyLinkClick,
    handleShowQRClick,
  };
})();
