import {
  Controller, Get, Post, Body, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../users/entities/user.entity';
import { FundWalletDto } from './dto/fund-wallet.dto';
import { ConvertCurrencyDto } from './dto/convert-currency.dto';
import { TransferDto } from './dto/transfer.dto';

@ApiTags('Wallet')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get()
  @ApiOperation({ summary: 'Get your wallet balances across all currencies' })
  getWallet(@GetUser() user: User) {
    return this.walletService.getWallet(user.id);
  }

  @Post('fund')
  @ApiOperation({ summary: 'Fund your wallet in any supported currency' })
  fundWallet(@GetUser() user: User, @Body() dto: FundWalletDto) {
    return this.walletService.fundWallet(user.id, dto);
  }

  @Post('convert')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Convert between any two supported currencies' })
  convert(@GetUser() user: User, @Body() dto: ConvertCurrencyDto) {
    return this.walletService.convertCurrency(user.id, dto);
  }

  @Post('trade')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trade NGN ↔ foreign currency (must involve NGN)' })
  trade(@GetUser() user: User, @Body() dto: ConvertCurrencyDto) {
    return this.walletService.trade(user.id, dto);
  }

  @Post('transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transfer funds to another user in any supported currency' })
  transfer(@GetUser() user: User, @Body() dto: TransferDto) {
    return this.walletService.transfer(user.id, dto);
  }
}