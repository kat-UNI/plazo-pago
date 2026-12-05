import QRCode from "qrcode";

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 256,
    margin: 1,
    color: { dark: "#1e1b4b", light: "#ffffff" },
  });
}
