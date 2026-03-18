import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FxService, SUPPORTED_CURRENCIES } from './fx.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('FX Rates')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('fx')
export class FxController {
  constructor(private readonly fxService: FxService) {}

  @Get('rates')
  @ApiOperation({ summary: 'Get live FX rates (default base: NGN)' })
  @ApiQuery({ name: 'base', required: false, example: 'NGN' })
  async getRates(@Query('base') base: string = 'NGN') {
    const rates = await this.fxService.getRates(base.toUpperCase());
    return {
      base: base.toUpperCase(),
      rates,
      supportedCurrencies: SUPPORTED_CURRENCIES,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('currencies')
  @ApiOperation({ summary: 'Get list of all supported currencies' })
  getCurrencies() {
    return { currencies: this.fxService.getSupportedCurrencies() };
  }
}