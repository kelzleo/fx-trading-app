import {
  Injectable, Logger, InternalServerErrorException, Inject,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Cron, CronExpression } from '@nestjs/schedule';
import axios from 'axios';
import Decimal from 'decimal.js';

export const SUPPORTED_CURRENCIES = [
  'NGN', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF',
];

@Injectable()
export class FxService {
  private readonly logger = new Logger(FxService.name);
  private fallbackRates: Record<string, number> = {};

  constructor(
    private config: ConfigService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async refreshRates() {
    this.logger.log('Auto-refreshing FX rates...');
    await this.fetchAndCacheRates('NGN');
  }

  async getRates(baseCurrency = 'NGN'): Promise<Record<string, number>> {
    const cacheKey = `fx_rates_${baseCurrency}`;
    const cached = await this.cacheManager.get<Record<string, number>>(cacheKey);
    if (cached) {
      this.logger.log(`FX rates served from cache for base ${baseCurrency}`);
      return cached;
    }
    return this.fetchAndCacheRates(baseCurrency);
  }

  async getRate(from: string, to: string): Promise<number> {
    if (from === to) return 1;

    const ngnRates = await this.getRates('NGN');

    // ngnRates = { USD: 0.00065, EUR: 0.00060, ... } (1 NGN = X currency)
    const fromRate = from === 'NGN' ? 1 : ngnRates[from];
    const toRate = to === 'NGN' ? 1 : ngnRates[to];

    if (!fromRate || !toRate) {
      throw new InternalServerErrorException(
        `Exchange rate unavailable for ${from}/${to}`,
      );
    }

    // Cross rate via NGN
    return new Decimal(toRate).div(fromRate).toNumber();
  }

  convert(amount: number | string, rate: number): string {
    return new Decimal(amount).mul(rate).toDecimalPlaces(6).toString();
  }

  getSupportedCurrencies() {
    return SUPPORTED_CURRENCIES;
  }

  private async fetchAndCacheRates(base = 'NGN'): Promise<Record<string, number>> {
    try {
      const apiKey = this.config.get('FX_API_KEY');
      const apiUrl = this.config.get('FX_API_URL');
      const { data } = await axios.get(`${apiUrl}/${apiKey}/latest/${base}`, {
        timeout: 8000,
      });

      if (data.result !== 'success') throw new Error('FX API returned failure');

      const rates: Record<string, number> = {};
      for (const currency of SUPPORTED_CURRENCIES) {
        if (data.conversion_rates[currency]) {
          rates[currency] = data.conversion_rates[currency];
        }
      }

      await this.cacheManager.set(`fx_rates_${base}`, rates, 300);
      this.fallbackRates = rates;
      this.logger.log(`FX rates fetched and cached for base ${base}`);
      return rates;
    } catch (err) {
      this.logger.error('FX rate fetch failed', err.message);
      if (Object.keys(this.fallbackRates).length > 0) {
        this.logger.warn('Returning stale fallback FX rates');
        return this.fallbackRates;
      }
      throw new InternalServerErrorException(
        'FX rate service unavailable. Please try again later.',
      );
    }
  }
}