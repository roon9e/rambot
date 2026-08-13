export class PlategaService {
  constructor(config) {
    this.config = config;
    this.apiVersion = this.config.plategaApiVersion === "v2" ? "v2" : "v1";
  }

  _sanitizeDescription(description, maxBytes = 64) {
    if (!description) return '';
    let buf = Buffer.from(description, 'utf8');
    if (buf.length <= maxBytes) return description;
    return buf.subarray(0, maxBytes).toString('utf8').replace(/\uFFFD/g, '');
  }

  async _request(method, endpoint, body = null) {
    if (!this.config.plategaEnabled) throw new Error("Platega is not configured");

    const url = `${this.config.plategaBaseUrl}${endpoint}`;
    const headers = {
      'X-MerchantId': this.config.plategaMerchantId || '',
      'X-Secret': this.config.plategaSecret || '',
      'Content-Type': 'application/json',
    };

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let data = {};
    try { data = JSON.parse(text); } catch (e) { /* non-json response */ }

    if (!response.ok) {
      throw new Error(`Platega API error (${response.status}): ${data.message || data.error || 'Unknown'}`);
    }
    return data;
  }

  async createPayment(amount, orderId, methodCode = 11, description = "Balance Topup") {
    const endpoint = this.apiVersion === 'v2' ? '/v2/transaction/process' : '/transaction/process';
    const body = {
      paymentMethod: methodCode,
      paymentDetails: { amount: Number(parseFloat(amount).toFixed(2)), currency: "RUB" },
      description: this._sanitizeDescription(description, 64),
      payload: orderId
    };

    if (this.config.plategaReturnUrl) body.return = this.config.plategaReturnUrl;

    const data = await this._request('POST', endpoint, body);
    
    // Returns `url` in v2, `redirect` in v1
    const redirectUrl = data.url || data.redirect;
    if (!redirectUrl) throw new Error("Platega API returned no redirect URL");

    return { transactionId: data.transactionId || data.id, redirectUrl, status: data.status };
  }
}