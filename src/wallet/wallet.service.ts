import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import Decimal from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';
import { Wallet } from './entities/wallet.entity';
import { WalletBalance } from './entities/wallet-balance.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';
import { FxService } from '../fx/fx.service';
import { FundWalletDto } from './dto/fund-wallet.dto';
import { ConvertCurrencyDto } from './dto/convert-currency.dto';
import { TransferDto } from './dto/transfer.dto';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepo: Repository<Wallet>,
    @InjectRepository(WalletBalance)
    private readonly balanceRepo: Repository<WalletBalance>,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    private readonly fxService: FxService,
    private readonly dataSource: DataSource,
  ) {}

  async createWallet(userId: string): Promise<Wallet> {
    const wallet = this.walletRepo.create({ userId });
    const saved = await this.walletRepo.save(wallet);
    await this.balanceRepo.save({
      walletId: saved.id,
      currency: 'NGN',
      balance: '0',
    });
    return saved;
  }

  async getWallet(userId: string) {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: ['balances'],
    });
    if (!wallet) throw new NotFoundException('Wallet not found');

    return {
      walletId: wallet.id,
      balances: wallet.balances.map((b) => ({
        currency: b.currency,
        balance: parseFloat(b.balance),
      })),
    };
  }

  async fundWallet(userId: string, dto: FundWalletDto) {
    const reference = uuidv4();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const wallet = await manager.findOne(Wallet, { where: { userId } });
      if (!wallet) throw new NotFoundException('Wallet not found');

      let balance = await manager.findOne(WalletBalance, {
        where: { walletId: wallet.id, currency: dto.currency.toUpperCase() },
      });

      if (!balance) {
        balance = manager.create(WalletBalance, {
          walletId: wallet.id,
          currency: dto.currency.toUpperCase(),
          balance: '0',
        });
      }

      balance.balance = new Decimal(balance.balance).plus(dto.amount).toString();
      await manager.save(WalletBalance, balance);

      const tx = manager.create(Transaction, {
        userId,
        type: TransactionType.FUND,
        status: TransactionStatus.SUCCESS,
        fromCurrency: dto.currency.toUpperCase(),
        toCurrency: dto.currency.toUpperCase(),
        fromAmount: dto.amount.toString(),
        toAmount: dto.amount.toString(),
        rateUsed: '1',
        reference,
        description: `Wallet funded with ${dto.amount} ${dto.currency.toUpperCase()}`,
      });
      await manager.save(Transaction, tx);

      return {
        message: 'Wallet funded successfully',
        currency: dto.currency.toUpperCase(),
        amountFunded: dto.amount,
        newBalance: parseFloat(balance.balance),
        reference,
      };
    });
  }

  async convertCurrency(userId: string, dto: ConvertCurrencyDto) {
    const from = dto.fromCurrency.toUpperCase();
    const to = dto.toCurrency.toUpperCase();
    if (from === to) throw new BadRequestException('Cannot convert to the same currency');

    const rate = await this.fxService.getRate(from, to);
    const toAmount = this.fxService.convert(dto.amount, rate);
    const reference = uuidv4();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const wallet = await manager.findOne(Wallet, { where: { userId } });
      if (!wallet) throw new NotFoundException('Wallet not found');

      const fromBalance = await manager.findOne(WalletBalance, {
        where: { walletId: wallet.id, currency: from },
        lock: { mode: 'pessimistic_write' },
      });

      if (!fromBalance || new Decimal(fromBalance.balance).lt(dto.amount)) {
        throw new BadRequestException(
          `Insufficient ${from} balance. Available: ${fromBalance?.balance ?? 0}`,
        );
      }

      fromBalance.balance = new Decimal(fromBalance.balance).minus(dto.amount).toString();
      await manager.save(WalletBalance, fromBalance);

      let toBalance = await manager.findOne(WalletBalance, {
        where: { walletId: wallet.id, currency: to },
        lock: { mode: 'pessimistic_write' },
      });

      if (!toBalance) {
        toBalance = manager.create(WalletBalance, {
          walletId: wallet.id,
          currency: to,
          balance: '0',
        });
      }

      toBalance.balance = new Decimal(toBalance.balance).plus(toAmount).toString();
      await manager.save(WalletBalance, toBalance);

      const tx = manager.create(Transaction, {
        userId,
        type: TransactionType.CONVERT,
        status: TransactionStatus.SUCCESS,
        fromCurrency: from,
        toCurrency: to,
        fromAmount: dto.amount.toString(),
        toAmount,
        rateUsed: rate.toString(),
        reference,
        description: `Converted ${dto.amount} ${from} → ${toAmount} ${to} @ rate ${rate}`,
      });
      await manager.save(Transaction, tx);

      return {
        message: 'Conversion successful',
        from: { currency: from, amount: dto.amount },
        to: { currency: to, amount: parseFloat(toAmount) },
        rate,
        reference,
      };
    });
  }

  async trade(userId: string, dto: ConvertCurrencyDto) {
    const from = dto.fromCurrency.toUpperCase();
    const to = dto.toCurrency.toUpperCase();

    if (from !== 'NGN' && to !== 'NGN') {
      throw new BadRequestException('At least one currency must be NGN for a trade');
    }
    if (from === to) throw new BadRequestException('Cannot trade the same currency');

    const rate = await this.fxService.getRate(from, to);
    const toAmount = this.fxService.convert(dto.amount, rate);
    const reference = uuidv4();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const wallet = await manager.findOne(Wallet, { where: { userId } });
      if (!wallet) throw new NotFoundException('Wallet not found');

      const fromBalance = await manager.findOne(WalletBalance, {
        where: { walletId: wallet.id, currency: from },
        lock: { mode: 'pessimistic_write' },
      });

      if (!fromBalance || new Decimal(fromBalance.balance).lt(dto.amount)) {
        throw new BadRequestException(
          `Insufficient ${from} balance. Available: ${fromBalance?.balance ?? 0}`,
        );
      }

      fromBalance.balance = new Decimal(fromBalance.balance).minus(dto.amount).toString();
      await manager.save(WalletBalance, fromBalance);

      let toBalance = await manager.findOne(WalletBalance, {
        where: { walletId: wallet.id, currency: to },
        lock: { mode: 'pessimistic_write' },
      });

      if (!toBalance) {
        toBalance = manager.create(WalletBalance, {
          walletId: wallet.id,
          currency: to,
          balance: '0',
        });
      }

      toBalance.balance = new Decimal(toBalance.balance).plus(toAmount).toString();
      await manager.save(WalletBalance, toBalance);

      const tx = manager.create(Transaction, {
        userId,
        type: TransactionType.TRADE,
        status: TransactionStatus.SUCCESS,
        fromCurrency: from,
        toCurrency: to,
        fromAmount: dto.amount.toString(),
        toAmount,
        rateUsed: rate.toString(),
        reference,
        description: `Traded ${dto.amount} ${from} → ${toAmount} ${to}`,
      });
      await manager.save(Transaction, tx);

      return {
        message: 'Trade executed successfully',
        from: { currency: from, amount: dto.amount },
        to: { currency: to, amount: parseFloat(toAmount) },
        rate,
        reference,
      };
    });
  }

  async transfer(senderId: string, dto: TransferDto) {
    const currency = dto.currency.toUpperCase();
    const reference = uuidv4();

    if (senderId === dto.recipientId) {
      throw new BadRequestException('Cannot transfer to yourself');
    }

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const senderWallet = await manager.findOne(Wallet, {
        where: { userId: senderId },
      });
      if (!senderWallet) throw new NotFoundException('Sender wallet not found');

      const recipientWallet = await manager.findOne(Wallet, {
        where: { userId: dto.recipientId },
      });
      if (!recipientWallet) throw new NotFoundException('Recipient wallet not found');

      const senderBalance = await manager.findOne(WalletBalance, {
        where: { walletId: senderWallet.id, currency },
        lock: { mode: 'pessimistic_write' },
      });

      if (!senderBalance || new Decimal(senderBalance.balance).lt(dto.amount)) {
        throw new BadRequestException(
          `Insufficient ${currency} balance. Available: ${senderBalance?.balance ?? 0}`,
        );
      }

      senderBalance.balance = new Decimal(senderBalance.balance)
        .minus(dto.amount)
        .toString();
      await manager.save(WalletBalance, senderBalance);

      let recipientBalance = await manager.findOne(WalletBalance, {
        where: { walletId: recipientWallet.id, currency },
        lock: { mode: 'pessimistic_write' },
      });

      if (!recipientBalance) {
        recipientBalance = manager.create(WalletBalance, {
          walletId: recipientWallet.id,
          currency,
          balance: '0',
        });
      }

      recipientBalance.balance = new Decimal(recipientBalance.balance)
        .plus(dto.amount)
        .toString();
      await manager.save(WalletBalance, recipientBalance);

      const senderTx = manager.create(Transaction, {
        userId: senderId,
        type: TransactionType.TRANSFER,
        status: TransactionStatus.SUCCESS,
        fromCurrency: currency,
        toCurrency: currency,
        fromAmount: dto.amount.toString(),
        toAmount: dto.amount.toString(),
        rateUsed: '1',
        reference,
        description: `Transfer of ${dto.amount} ${currency} to user ${dto.recipientId}`,
      });
      await manager.save(Transaction, senderTx);

      const recipientTx = manager.create(Transaction, {
        userId: dto.recipientId,
        type: TransactionType.TRANSFER,
        status: TransactionStatus.SUCCESS,
        fromCurrency: currency,
        toCurrency: currency,
        fromAmount: dto.amount.toString(),
        toAmount: dto.amount.toString(),
        rateUsed: '1',
        reference,
        description: `Received ${dto.amount} ${currency} from user ${senderId}`,
      });
      await manager.save(Transaction, recipientTx);

      return {
        message: 'Transfer successful',
        reference,
        from: { userId: senderId, currency, amount: dto.amount },
        to: { userId: dto.recipientId, currency, amount: dto.amount },
      };
    });
  }
}