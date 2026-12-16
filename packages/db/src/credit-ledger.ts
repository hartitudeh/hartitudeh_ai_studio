import type { PoolClient } from 'pg';
import { AppError, InsufficientCreditsError, type CreditTransactionType } from '@hartitudeh/shared';
import { getSupabaseAdmin, query, withTransaction } from './client.ts';

export interface CreditWalletRow {
  id: string;
  user_id: string;
  balance: number;
  reserved_balance: number;
  lifetime_purchased: number;
  lifetime_used: number;
  created_at: string;
  updated_at: string;
}

export interface CreditTransactionRow {
  id: string;
  user_id: string;
  wallet_id: string;
  type: CreditTransactionType;
  amount: number;
  balance_after: number;
  idempotency_key: string | null;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export const CreditLedgerService = {
  async isUnlimitedAdmin(userId: string): Promise<boolean> {
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) return false;
      const { data } = await sb
        .from('users')
        .select('role, status')
        .eq('id', userId)
        .maybeSingle();
      return Boolean(data && data.status === 'active' && (data.role === 'admin' || data.role === 'super_admin'));
    }
    const res = await query<{ role: string; status: string }>(
      'SELECT role, status FROM users WHERE id = $1',
      [userId]
    );
    const row = res.rows[0];
    return Boolean(row && row.status === 'active' && (row.role === 'admin' || row.role === 'super_admin'));
  },

  async getWallet(userId: string): Promise<CreditWalletRow> {
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data } = await sb.from('credit_wallets').select('*').eq('user_id', userId).maybeSingle();
      if (data) return data as CreditWalletRow;
      const { data: created, error } = await sb
        .from('credit_wallets')
        .upsert({ user_id: userId, balance: 50, reserved_balance: 0 }, { onConflict: 'user_id' })
        .select('*')
        .single();
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      return created as CreditWalletRow;
    }

    const res = await query<CreditWalletRow>(
      'SELECT * FROM credit_wallets WHERE user_id = $1',
      [userId]
    );
    if (!res.rows[0]) {
      const created = await query<CreditWalletRow>(
        `INSERT INTO credit_wallets (user_id, balance, reserved_balance)
         VALUES ($1, 50, 0)
         ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
         RETURNING *`,
        [userId]
      );
      return created.rows[0];
    }
    return res.rows[0];
  },

  async getHistory(userId: string, limit = 50, offset = 0): Promise<CreditTransactionRow[]> {
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data, error } = await sb
        .from('credit_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      return (data ?? []) as CreditTransactionRow[];
    }

    const res = await query<CreditTransactionRow>(
      `SELECT * FROM credit_transactions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return res.rows;
  },

  /**
   * Atomically reserves credits before starting a generation job.
   * Uses row-level lock (FOR UPDATE) + idempotency key to prevent negative balances & duplicate deductions.
   */
  async reserveCredits(params: {
    userId: string;
    amount: number;
    idempotencyKey: string;
    referenceType: string;
    referenceId: string;
    description: string;
  }): Promise<CreditWalletRow> {
    if (params.amount <= 0 || (await this.isUnlimitedAdmin(params.userId))) {
      return this.getWallet(params.userId);
    }

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data, error } = await sb.rpc('reserve_user_credits', {
        p_user_id: params.userId,
        p_amount: params.amount,
        p_idempotency_key: params.idempotencyKey,
        p_reference_type: params.referenceType,
        p_reference_id: params.referenceId,
        p_description: params.description,
      });
      if (error) {
        const match = error.message.match(/INSUFFICIENT_CREDITS:\s*available\s+(\d+),\s*required\s+(\d+)/i);
        if (match) {
          throw new InsufficientCreditsError(Number(match[1]), Number(match[2]));
        }
        throw new AppError('DB_ERROR', error.message, 500);
      }
      return data as CreditWalletRow;
    }

    return withTransaction(async (client) => {
      const existing = await client.query<CreditTransactionRow>(
        'SELECT * FROM credit_transactions WHERE idempotency_key = $1',
        [params.idempotencyKey]
      );
      if (existing.rows[0]) {
        const w = await client.query<CreditWalletRow>(
          'SELECT * FROM credit_wallets WHERE id = $1',
          [existing.rows[0].wallet_id]
        );
        return w.rows[0];
      }

      const walletRes = await client.query<CreditWalletRow>(
        'SELECT * FROM credit_wallets WHERE user_id = $1 FOR UPDATE',
        [params.userId]
      );
      const wallet = walletRes.rows[0];
      if (!wallet) {
        throw new Error(`Credit wallet not found for user ${params.userId}`);
      }
      if (wallet.balance < params.amount) {
        throw new InsufficientCreditsError(wallet.balance, params.amount);
      }

      const updated = await client.query<CreditWalletRow>(
        `UPDATE credit_wallets
         SET balance = balance - $1,
             reserved_balance = reserved_balance + $1
         WHERE id = $2
         RETURNING *`,
        [params.amount, wallet.id]
      );

      await client.query(
        `INSERT INTO credit_transactions (
          user_id, wallet_id, type, amount, balance_after,
          idempotency_key, reference_type, reference_id, description
        ) VALUES ($1, $2, 'reserve', $3, $4, $5, $6, $7, $8)`,
        [
          params.userId,
          wallet.id,
          -params.amount,
          updated.rows[0].balance,
          params.idempotencyKey,
          params.referenceType,
          params.referenceId,
          params.description,
        ]
      );

      return updated.rows[0];
    });
  },

  /**
   * Settles reserved credits once a job completes. If actualCredits < reservedCredits, refunds the remainder.
   */
  async settleReservedCredits(params: {
    userId: string;
    reservedCredits: number;
    actualCredits: number;
    idempotencyKey: string;
    referenceType: string;
    referenceId: string;
    description: string;
  }): Promise<CreditWalletRow> {
    if (params.reservedCredits <= 0 || (await this.isUnlimitedAdmin(params.userId))) {
      return this.getWallet(params.userId);
    }
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: existing } = await sb
        .from('credit_transactions')
        .select('wallet_id')
        .eq('idempotency_key', params.idempotencyKey)
        .maybeSingle();
      if (existing) return this.getWallet(params.userId);

      const wallet = await this.getWallet(params.userId);
      const safeReserved = Math.min(params.reservedCredits, wallet.reserved_balance);
      const safeActual = Math.min(params.actualCredits, safeReserved);
      const refundDiff = Math.max(0, safeReserved - safeActual);

      const { data: updated, error } = await sb
        .from('credit_wallets')
        .update({
          reserved_balance: wallet.reserved_balance - safeReserved,
          balance: wallet.balance + refundDiff,
          lifetime_used: wallet.lifetime_used + safeActual,
        })
        .eq('id', wallet.id)
        .select('*')
        .single();
      if (error) throw new AppError('DB_ERROR', error.message, 500);

      await sb.from('credit_transactions').insert({
        user_id: params.userId,
        wallet_id: wallet.id,
        type: 'deduct',
        amount: -safeActual,
        balance_after: updated.balance,
        idempotency_key: params.idempotencyKey,
        reference_type: params.referenceType,
        reference_id: params.referenceId,
        description: params.description,
      });

      if (refundDiff > 0) {
        await sb.from('credit_transactions').insert({
          user_id: params.userId,
          wallet_id: wallet.id,
          type: 'refund',
          amount: refundDiff,
          balance_after: updated.balance,
          idempotency_key: `${params.idempotencyKey}:diff_refund`,
          reference_type: params.referenceType,
          reference_id: params.referenceId,
          description: `Unused credit refund (${refundDiff} credits)`,
        });
      }
      return updated as CreditWalletRow;
    }
    return withTransaction(async (client) => {
      const existing = await client.query<CreditTransactionRow>(
        'SELECT * FROM credit_transactions WHERE idempotency_key = $1',
        [params.idempotencyKey]
      );
      if (existing.rows[0]) {
        const w = await client.query<CreditWalletRow>(
          'SELECT * FROM credit_wallets WHERE id = $1',
          [existing.rows[0].wallet_id]
        );
        return w.rows[0];
      }

      const walletRes = await client.query<CreditWalletRow>(
        'SELECT * FROM credit_wallets WHERE user_id = $1 FOR UPDATE',
        [params.userId]
      );
      const wallet = walletRes.rows[0];
      const safeReserved = Math.min(params.reservedCredits, wallet.reserved_balance);
      const safeActual = Math.min(params.actualCredits, safeReserved);
      const refundDiff = Math.max(0, safeReserved - safeActual);

      const updated = await client.query<CreditWalletRow>(
        `UPDATE credit_wallets
         SET reserved_balance = reserved_balance - $1,
             balance = balance + $2,
             lifetime_used = lifetime_used + $3
         WHERE id = $4
         RETURNING *`,
        [safeReserved, refundDiff, safeActual, wallet.id]
      );

      await client.query(
        `INSERT INTO credit_transactions (
          user_id, wallet_id, type, amount, balance_after,
          idempotency_key, reference_type, reference_id, description
        ) VALUES ($1, $2, 'deduct', $3, $4, $5, $6, $7, $8)`,
        [
          params.userId,
          wallet.id,
          -safeActual,
          updated.rows[0].balance,
          params.idempotencyKey,
          params.referenceType,
          params.referenceId,
          params.description,
        ]
      );

      if (refundDiff > 0) {
        await client.query(
          `INSERT INTO credit_transactions (
            user_id, wallet_id, type, amount, balance_after,
            idempotency_key, reference_type, reference_id, description
          ) VALUES ($1, $2, 'refund', $3, $4, $5, $6, $7, $8)`,
          [
            params.userId,
            wallet.id,
            refundDiff,
            updated.rows[0].balance,
            `${params.idempotencyKey}:diff_refund`,
            params.referenceType,
            params.referenceId,
            `Unused credit refund (${refundDiff} credits)`,
          ]
        );
      }

      return updated.rows[0];
    });
  },

  /**
   * Refunds all reserved credits when a generation job fails or is cancelled (SRS Sections 8 & 10).
   */
  async refundReservedCredits(params: {
    userId: string;
    reservedCredits: number;
    idempotencyKey: string;
    referenceType: string;
    referenceId: string;
    reason: string;
  }): Promise<CreditWalletRow> {
    if (params.reservedCredits <= 0) {
      return this.getWallet(params.userId);
    }

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: existing } = await sb
        .from('credit_transactions')
        .select('wallet_id')
        .eq('idempotency_key', params.idempotencyKey)
        .maybeSingle();
      if (existing) return this.getWallet(params.userId);

      const wallet = await this.getWallet(params.userId);
      const refundAmount = Math.min(params.reservedCredits, wallet.reserved_balance);
      const { data: updated, error } = await sb
        .from('credit_wallets')
        .update({
          reserved_balance: wallet.reserved_balance - refundAmount,
          balance: wallet.balance + refundAmount,
        })
        .eq('id', wallet.id)
        .select('*')
        .single();
      if (error) throw new AppError('DB_ERROR', error.message, 500);

      if (refundAmount > 0) {
        await sb.from('credit_transactions').insert({
          user_id: params.userId,
          wallet_id: wallet.id,
          type: 'refund',
          amount: refundAmount,
          balance_after: updated.balance,
          idempotency_key: params.idempotencyKey,
          reference_type: params.referenceType,
          reference_id: params.referenceId,
          description: params.reason,
        });
      }
      return updated as CreditWalletRow;
    }

    return withTransaction(async (client) => {
      const existing = await client.query<CreditTransactionRow>(
        'SELECT * FROM credit_transactions WHERE idempotency_key = $1',
        [params.idempotencyKey]
      );
      if (existing.rows[0]) {
        const w = await client.query<CreditWalletRow>(
          'SELECT * FROM credit_wallets WHERE id = $1',
          [existing.rows[0].wallet_id]
        );
        return w.rows[0];
      }

      const walletRes = await client.query<CreditWalletRow>(
        'SELECT * FROM credit_wallets WHERE user_id = $1 FOR UPDATE',
        [params.userId]
      );
      const wallet = walletRes.rows[0];
      const refundAmount = Math.min(params.reservedCredits, wallet.reserved_balance);

      const updated = await client.query<CreditWalletRow>(
        `UPDATE credit_wallets
         SET reserved_balance = reserved_balance - $1,
             balance = balance + $1
         WHERE id = $2
         RETURNING *`,
        [refundAmount, wallet.id]
      );

      if (refundAmount > 0) {
        await client.query(
          `INSERT INTO credit_transactions (
            user_id, wallet_id, type, amount, balance_after,
            idempotency_key, reference_type, reference_id, description
          ) VALUES ($1, $2, 'refund', $3, $4, $5, $6, $7, $8)`,
          [
            params.userId,
            wallet.id,
            refundAmount,
            updated.rows[0].balance,
            params.idempotencyKey,
            params.referenceType,
            params.referenceId,
            params.reason,
          ]
        );
      }

      return updated.rows[0];
    });
  },

  /**
   * Grants credits (subscription activation, credit pack purchase, promotional, or admin adjustment).
   */
  async grantCredits(
    params: {
      userId: string;
      amount: number;
      type: 'subscription_allocation' | 'credit_purchase' | 'promotional' | 'admin_adjustment';
      idempotencyKey: string;
      referenceType?: string;
      referenceId?: string;
      description: string;
    },
    externalClient?: PoolClient
  ): Promise<CreditWalletRow> {
    if (!process.env.DATABASE_URL && !externalClient) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: existing } = await sb
        .from('credit_transactions')
        .select('wallet_id')
        .eq('idempotency_key', params.idempotencyKey)
        .maybeSingle();
      if (existing) return this.getWallet(params.userId);

      const wallet = await this.getWallet(params.userId);
      const newBalance = wallet.balance + params.amount;
      if (newBalance < 0) {
        throw new InsufficientCreditsError(wallet.balance, Math.abs(params.amount));
      }
      const purchaseDelta =
        params.type === 'credit_purchase' || params.type === 'subscription_allocation'
          ? Math.max(0, params.amount)
          : 0;
      const { data: updated, error } = await sb
        .from('credit_wallets')
        .update({
          balance: newBalance,
          lifetime_purchased: wallet.lifetime_purchased + purchaseDelta,
        })
        .eq('id', wallet.id)
        .select('*')
        .single();
      if (error) throw new AppError('DB_ERROR', error.message, 500);

      await sb.from('credit_transactions').insert({
        user_id: params.userId,
        wallet_id: wallet.id,
        type: params.type,
        amount: params.amount,
        balance_after: updated.balance,
        idempotency_key: params.idempotencyKey,
        reference_type: params.referenceType ?? null,
        reference_id: params.referenceId ?? null,
        description: params.description,
      });
      return updated as CreditWalletRow;
    }
    const run = async (client: PoolClient) => {
      const existing = await client.query<CreditTransactionRow>(
        'SELECT * FROM credit_transactions WHERE idempotency_key = $1',
        [params.idempotencyKey]
      );
      if (existing.rows[0]) {
        const w = await client.query<CreditWalletRow>(
          'SELECT * FROM credit_wallets WHERE id = $1',
          [existing.rows[0].wallet_id]
        );
        return w.rows[0];
      }

      const walletRes = await client.query<CreditWalletRow>(
        'SELECT * FROM credit_wallets WHERE user_id = $1 FOR UPDATE',
        [params.userId]
      );
      const wallet = walletRes.rows[0];
      if (!wallet) {
        throw new Error(`Wallet not found for user ${params.userId}`);
      }

      const newBalance = wallet.balance + params.amount;
      if (newBalance < 0) {
        throw new InsufficientCreditsError(wallet.balance, Math.abs(params.amount));
      }

      const purchaseDelta =
        params.type === 'credit_purchase' || params.type === 'subscription_allocation'
          ? Math.max(0, params.amount)
          : 0;

      const updated = await client.query<CreditWalletRow>(
        `UPDATE credit_wallets
         SET balance = $1,
             lifetime_purchased = lifetime_purchased + $2
         WHERE id = $3
         RETURNING *`,
        [newBalance, purchaseDelta, wallet.id]
      );

      await client.query(
        `INSERT INTO credit_transactions (
          user_id, wallet_id, type, amount, balance_after,
          idempotency_key, reference_type, reference_id, description
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          params.userId,
          wallet.id,
          params.type,
          params.amount,
          updated.rows[0].balance,
          params.idempotencyKey,
          params.referenceType ?? null,
          params.referenceId ?? null,
          params.description,
        ]
      );

      return updated.rows[0];
    };

    return externalClient ? run(externalClient) : withTransaction(run);
  },
};
