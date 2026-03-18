import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../users/entities/user.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { WalletBalance } from '../wallet/entities/wallet-balance.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Wallet) private readonly walletRepo: Repository<Wallet>,
    @InjectRepository(WalletBalance) private readonly balanceRepo: Repository<WalletBalance>,
    @InjectRepository(Transaction) private readonly txRepo: Repository<Transaction>,
  ) {}

  async getAllUsers(page = 1, limit = 20) {
    const [users, total] = await this.userRepo.findAndCount({
      select: ['id', 'email', 'firstName', 'lastName', 'role', 'isEmailVerified', 'isActive', 'createdAt'],
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });
    return { users, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async getUserById(id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      select: ['id', 'email', 'firstName', 'lastName', 'role', 'isEmailVerified', 'isActive', 'createdAt'],
    });
    if (!user) throw new NotFoundException('User not found');
    const wallet = await this.walletRepo.findOne({ where: { userId: id }, relations: ['balances'] });
    return { user, wallet };
  }

  async suspendUser(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.userRepo.update(id, { isActive: false });
    return { message: `User ${user.email} has been suspended` };
  }

  async activateUser(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.userRepo.update(id, { isActive: true });
    return { message: `User ${user.email} has been activated` };
  }

  async promoteToAdmin(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.userRepo.update(id, { role: UserRole.ADMIN });
    return { message: `User ${user.email} promoted to admin` };
  }

  async getAllTransactions(page = 1, limit = 20, type?: TransactionType, status?: TransactionStatus) {
    const query = this.txRepo.createQueryBuilder('tx')
      .leftJoinAndSelect('tx.user', 'user')
      .orderBy('tx.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (type) query.andWhere('tx.type = :type', { type });
    if (status) query.andWhere('tx.status = :status', { status });

    const [transactions, total] = await query.getManyAndCount();
    return { transactions, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async getDashboardStats() {
    const totalUsers = await this.userRepo.count();
    const verifiedUsers = await this.userRepo.count({ where: { isEmailVerified: true } });
    const activeUsers = await this.userRepo.count({ where: { isActive: true } });
    const totalTransactions = await this.txRepo.count();
    const successfulTx = await this.txRepo.count({ where: { status: TransactionStatus.SUCCESS } });
    const failedTx = await this.txRepo.count({ where: { status: TransactionStatus.FAILED } });

    const byType = await this.txRepo
      .createQueryBuilder('tx')
      .select('tx.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('tx.type')
      .getRawMany();

    const topCurrencies = await this.txRepo
      .createQueryBuilder('tx')
      .select('tx.fromCurrency', 'currency')
      .addSelect('COUNT(*)', 'count')
      .groupBy('tx.fromCurrency')
      .orderBy('count', 'DESC')
      .limit(5)
      .getRawMany();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const recentTx = await this.txRepo
      .createQueryBuilder('tx')
      .where('tx.createdAt >= :date', { date: sevenDaysAgo })
      .getCount();

    return {
      users: { total: totalUsers, verified: verifiedUsers, active: activeUsers },
      transactions: { total: totalTransactions, successful: successfulTx, failed: failedTx, last7Days: recentTx, byType },
      topCurrencies,
    };
  }

  async getWalletOverview() {
    const balances = await this.balanceRepo
      .createQueryBuilder('wb')
      .select('wb.currency', 'currency')
      .addSelect('SUM(CAST(wb.balance AS DECIMAL))', 'totalBalance')
      .addSelect('COUNT(*)', 'walletCount')
      .groupBy('wb.currency')
      .orderBy('"totalBalance"', 'DESC')
      .getRawMany();
    return { balances };
  }
}