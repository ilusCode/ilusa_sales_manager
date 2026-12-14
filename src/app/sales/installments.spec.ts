import { TestBed } from '@angular/core/testing';
import { CustomersService } from '../customers/customers.service';
import { open, TestApi } from '../data/test-api';
import { InventoryService } from '../inventory/inventory.service';
import { dueStatus } from './due';
import {
  addMonths,
  dueDay,
  installmentPlan,
  installments,
  isInstallments,
  nextInstallment,
} from './installments';
import { reminderText } from './reminder';
import { balance, Sale } from './sale';
import { SalesService } from './sales.service';

const sale = (data: Partial<Sale> = {}): Sale => ({
  id: 's',
  folio: 'V-0001',
  date: '2026-01-31T18:00:00',
  customer: { id: 'c', name: 'Ana' },
  lines: [],
  total: 100,
  paymentMethod: 'pending',
  installments: 3,
  ...data,
});
const paid = (amount: number, onSale = false) => ({
  id: String(amount),
  date: '2026-02-01T10:00:00',
  amount,
  paymentMethod: 'cash' as const,
  ...(onSale && { onSale: true as const }),
});

describe('installments', () => {
  it('fall on the same day of each following month, or the last one it has', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(installmentPlan(100, 3, '2026-01-31')).toEqual([
      { date: '2026-02-28', amount: 33.34 },
      { date: '2026-03-31', amount: 33.33 },
      { date: '2026-04-30', amount: 33.33 },
    ]);
    expect([1, 2, 6, 7, 2.5].map(isInstallments)).toEqual([false, true, true, false, false]);
  });

  it('split what was left owed, and what is paid covers them in order', () => {
    // 10 paid on the spot is not split; 50 paid later covers the first and part of the second.
    const plan = installments(sale({ payments: [paid(10, true), paid(50)] }));
    expect(plan.map((i) => [i.number, i.amount, i.paid])).toEqual([
      [1, 30, 30],
      [2, 30, 20],
      [3, 30, 0],
    ]);
    const owing = sale({ payments: [paid(10, true), paid(50)] });
    expect(nextInstallment(owing)).toMatchObject({ number: 2, date: '2026-03-31' });
    expect(dueDay(owing)).toBe('2026-03-31');
    expect(dueStatus(owing, '2026-04-01')).toBe('overdue');
    expect(reminderText([owing], 'en-US', '2026-03-20')).toContain(
      'falta por pagar $40.00 de tu compra V-0001; el pago 2 de 3, de $10.00, vence el 31',
    );
    const done = sale({ payments: [paid(100)] });
    expect([nextInstallment(done), dueDay(done), dueStatus(done, '2027-01-01')]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(installments(sale({ installments: undefined }))).toEqual([]);
  });
});

describe('SalesService with monthly payments', () => {
  beforeEach(() => open(new TestApi()));

  it('splits what is left owed, and paying more moves the next ones ahead', async () => {
    const inventory = TestBed.inject(InventoryService);
    const sales = TestBed.inject(SalesService);
    const customer = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const { id } = await inventory.add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 100,
      stock: 5,
      minStock: 0,
    });
    const input = {
      lines: [{ productId: id, quantity: 3 }],
      paymentMethod: 'pending' as const,
      customerId: customer.id,
    };
    const created = await sales.record({
      ...input,
      paidNow: [{ amount: 60, paymentMethod: 'card' }],
      installments: 3,
    });
    expect(created.installments).toBe(3);
    expect(installments(created).map((i) => i.amount)).toEqual([80, 80, 80]);

    // 100 pays the first one and 20 of the second.
    await sales.recordPayment(created.id, 100, 'cash');
    let now = sales.get(created.id)!;
    expect(nextInstallment(now)).toMatchObject({ number: 2, amount: 80, paid: 20 });
    expect(balance(now)).toBe(140);
    await expect(sales.setDueDate(created.id, '2027-01-01')).rejects.toThrow();
    await sales.recordPayment(created.id, 140, 'transfer');
    now = sales.get(created.id)!;
    expect([balance(now), nextInstallment(now)]).toEqual([0, undefined]);

    // Only what is left owed, from 2 to 6 months, and not with a due date.
    for (const wrong of [
      { ...input, installments: 7 },
      { ...input, installments: 1 },
      { ...input, installments: 3, dueDate: '2027-01-01' },
      { ...input, paymentMethod: 'cash' as const, installments: 3 },
    ]) {
      await expect(sales.record(wrong)).rejects.toThrow();
    }
  });
});
