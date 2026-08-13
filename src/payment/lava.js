import crypto from "node:crypto";

export class LavaService {
  constructor(config) {
    this.config = config;
  }

  _hmacHex(messageBytes, secret) {
    return crypto.createHmac("sha256", secret).update(messageBytes).digest("hex");
  }

  async createInvoice(amountRubles, orderId) {
    if (!this.config.lavaEnabled) throw new Error("Lava is disabled.");

    const url = `${this.config.lavaBaseUrl}/business/invoice/create`;
    const payload = { sum: Number(parseFloat(amountRubles).toFixed(2)), orderId: String(orderId), shopId: this.config.lavaShopId };
    if (this.config.lavaWebhookUrl) payload.hookUrl = this.config.lavaWebhookUrl;

    const bodyBytes = Buffer.from(JSON.stringify(payload), "utf8");
    const signature = this._hmacHex(bodyBytes, this.config.lavaSecretKey);

    const response = await fetch(url, {
      method: "POST",
      headers: { "Accept": "application/json", "Content-Type": "application/json", "Signature": signature },
      body: bodyBytes
    });

    const data = await response.json();
    if (!response.ok || (data.status && data.status.toLowerCase() === "error")) {
      throw new Error(`Lava API error: ${data.error || data.message || "Unknown error"}`);
    }
    return data;
  }

  verifyWebhookSignature(rawBodyBytes, receivedSignature) {
    if (!receivedSignature || !this.config.lavaWebhookSecret) return false;
    
    const expectedRaw = this._hmacHex(rawBodyBytes, this.config.lavaWebhookSecret);
    if (crypto.timingSafeEqual(Buffer.from(expectedRaw.toLowerCase()), Buffer.from(receivedSignature.toLowerCase()))) return true;

    try {
      const payload = JSON.parse(rawBodyBytes.toString("utf8"));
      if (typeof payload === "object") {
         const withoutSig = Object.keys(payload).filter(k => k !== "signature").sort().reduce((obj, key) => { obj[key] = payload[key]; return obj; }, {});
         const canonical = JSON.stringify(withoutSig).replace(/":"/g, '":"').replace(/","/g, '","');
         const expectedCanonical = this._hmacHex(Buffer.from(canonical, "utf8"), this.config.lavaWebhookSecret);
         if (crypto.timingSafeEqual(Buffer.from(expectedCanonical.toLowerCase()), Buffer.from(receivedSignature.toLowerCase()))) return true;
      }
    } catch (e) { return false; }
    return false;
  }
}