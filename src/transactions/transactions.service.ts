import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus } from './entities/transaction.entity';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
  ) {}

  async getUserTransactions(
    userId: string,
    filters: {
      type?: TransactionType;
      status?: TransactionStatus;
      currency?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const { type, status, currency, page = 1, limit = 20 } = filters;

    const query = this.txRepo
      .createQueryBuilder('tx')
      .where('tx.userId = :userId', { userId })
      .orderBy('tx.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (type) query.andWhere('tx.type = :type', { type });
    if (status) query.andWhere('tx.status = :status', { status });
    if (currency) {
      query.andWhere(
        '(tx.fromCurrency = :currency OR tx.toCurrency = :currency)',
        { currency: currency.toUpperCase() },
      );
    }

    const [transactions, total] = await query.getManyAndCount();

    return {
      transactions: transactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        status: tx.status,
        from: { currency: tx.fromCurrency, amount: parseFloat(tx.fromAmount) },
        to: { currency: tx.toCurrency, amount: parseFloat(tx.toAmount) },
        rateUsed: tx.rateUsed ? parseFloat(tx.rateUsed) : null,
        reference: tx.reference,
        description: tx.description,
        createdAt: tx.createdAt,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}