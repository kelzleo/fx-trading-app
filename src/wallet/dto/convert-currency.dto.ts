import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsString, IsIn } from 'class-validator';
import { SUPPORTED_CURRENCIES } from '../../fx/fx.service';

export class ConvertCurrencyDto {
  @ApiProperty({ example: 1000 })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiProperty({ example: 'NGN' })
  @IsString()
  @IsIn(SUPPORTED_CURRENCIES)
  fromCurrency: string;

  @ApiProperty({ example: 'USD' })
  @IsString()
  @IsIn(SUPPORTED_CURRENCIES)
  toCurrency: string;
}