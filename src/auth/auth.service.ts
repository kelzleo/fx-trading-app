import {
  Injectable, BadRequestException, UnauthorizedException,
  ConflictException, Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { WalletService } from '../wallet/wallet.service';
import { MailService } from '../mail/mail.service';
import { OtpToken } from './entities/otp-token.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(OtpToken)
    private readonly otpRepo: Repository<OtpToken>,
    private readonly usersService: UsersService,
    private readonly walletService: WalletService,
    private readonly mailService: MailService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already registered');

    const hashed = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.save({
      email: dto.email,
      password: hashed,
      firstName: dto.firstName,
      lastName: dto.lastName,
    });

    await this.walletService.createWallet(user.id);
    await this.sendOtp(user.id, user.email, user.firstName);

    return { message: 'Registration successful. Check your email for OTP.' };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) throw new BadRequestException('User not found');

    const tokenRecord = await this.otpRepo.findOne({
      where: { userId: user.id, otp: dto.otp, used: false },
      order: { createdAt: 'DESC' },
    });

    if (!tokenRecord) throw new BadRequestException('Invalid OTP');
    if (new Date() > tokenRecord.expiresAt) throw new BadRequestException('OTP expired');

    await this.otpRepo.update(tokenRecord.id, { used: true });
    await this.usersService.update(user.id, { isEmailVerified: true });

    const token = this.signToken(user.id, user.email, user.role);
    return { message: 'Email verified successfully', access_token: token };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) throw new UnauthorizedException('Invalid credentials');

    if (!user.isEmailVerified) {
      await this.sendOtp(user.id, user.email, user.firstName);
      throw new UnauthorizedException('Email not verified. A new OTP has been sent.');
    }

    if (!user.isActive) throw new UnauthorizedException('Account suspended. Contact support.');

    const token = this.signToken(user.id, user.email, user.role);
    return {
      access_token: token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    };
  }

  async resendOtp(email: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) throw new BadRequestException('User not found');
    if (user.isEmailVerified) throw new BadRequestException('Email already verified');
    await this.sendOtp(user.id, user.email, user.firstName);
    return { message: 'OTP resent successfully' };
  }

  private async sendOtp(userId: string, email: string, firstName: string) {
    await this.otpRepo.update({ userId, used: false }, { used: true });
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.otpRepo.save({ userId, otp, expiresAt });
    await this.mailService.sendOtpEmail(email, otp, firstName);
  }

  private signToken(userId: string, email: string, role: string) {
    return this.jwtService.sign({ sub: userId, email, role });
  }
}