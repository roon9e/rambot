export class StarsService {
  constructor(config, bot) {
    this.config = config;
    this.bot = bot;
  }

  async sendStarsInvoice(ctx, amountRubles, orderId) {
    const starsRequired = Math.ceil(amountRubles / this.config.starsRate);
    const title = `Top up balance`;
    const description = `Top up your account balance by ${amountRubles} RUB`;
    
    await ctx.api.sendInvoice(
      ctx.chat.id, 
      title, 
      description, 
      `stars|${orderId}|${amountRubles}`, // payload
      "XTR", 
      [{ label: title, amount: starsRequired }]
    );
  }

  // Pre-checkout logic resides in bot.js bound to the `pre_checkout_query` event
}