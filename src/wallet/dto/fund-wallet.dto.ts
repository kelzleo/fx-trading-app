import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsString, IsIn } from 'class-validator';
import { SUPPORTED_CURRENCIES } from '../../fx/fx.service';

export class FundWalletDto {
  @ApiProperty({ example: 50000, description: 'Amount to fund' })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiProperty({ example: 'NGN', description: 'Currency to fund in' })
  @IsString()
  @IsIn(SUPPORTED_CURRENCIES)
  currency: string;
}