import QRCode from 'qrcode';

export const QRCodeUtility = {
  draw(canvas: HTMLCanvasElement, url: string): void {
    QRCode.toCanvas(canvas, url, { width: 256, margin: 1 }, () => {});
  }
};
