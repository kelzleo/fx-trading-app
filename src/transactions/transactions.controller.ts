import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TransactionsService } from './transactions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../users/entities/user.entity';
import { TransactionType, TransactionStatus } from './entities/transaction.entity';

@ApiTags('Transactions')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly txService: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'Get your transaction history with optional filters' })
  @ApiQuery({ name: 'type', enum: TransactionType, required: false })
  @ApiQuery({ name: 'status', enum: TransactionStatus, required: false })
  @ApiQuery({ name: 'currency', required: false, example: 'NGN' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  getTransactions(
    @GetUser() user: User,
    @Query('type') type?: TransactionType,
    @Query('status') status?: TransactionStatus,
    @Query('currency') currency?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.txService.getUserTransactions(user.id, {
      type, status, currency, page, limit,
    });
  }
}