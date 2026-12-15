import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, model } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import {
  PaidNow,
  PAYMENT_METHODS,
  PaymentMethod,
  SALE_PAYMENT_METHODS,
  sum,
  toCents,
} from '../sale';

/** How something is charged on screen: a single method, several at once, or left pending. */
export const CHARGE_METHODS = {
  cash: SALE_PAYMENT_METHODS.cash,
  card: SALE_PAYMENT_METHODS.card,
  transfer: SALE_PAYMENT_METHODS.transfer,
  combined: 'Combinado',
  pending: SALE_PAYMENT_METHODS.pending,
} as const;
export type ChargeMethod = keyof typeof CHARGE_METHODS;

/** One of the amounts typed in; `NaN` while it is empty. */
export interface PaymentRow {
  paymentMethod: PaymentMethod;
  amount: number;
}

/**
 * `combined`: several methods that together pay all that is owed. `partial`: an optional part paid
 * now of what is left pending, less than what is owed.
 */
export type SplitMode = 'combined' | 'partial';

export function newRows(mode: SplitMode): PaymentRow[] {
  return mode === 'combined'
    ? [
        { paymentMethod: 'cash', amount: Number.NaN },
        { paymentMethod: 'card', amount: Number.NaN },
      ]
    : [{ paymentMethod: 'cash', amount: Number.NaN }];
}

/** The amounts that were typed in. */
export function paidNowOf(rows: readonly PaymentRow[]): PaidNow[] {
  return rows.filter((r) => !Number.isNaN(r.amount)).map((r) => ({ ...r }));
}

/** What is still to be covered (negative if it is too much), in pesos. */
export function leftToPay(rows: readonly PaymentRow[], owed: number): number {
  return (toCents(owed) - toCents(sum(paidNowOf(rows).map((p) => p.amount)))) / 100;
}

/** What is wrong with the amounts; empty if they can be charged. */
export function splitProblem(rows: readonly PaymentRow[], owed: number, mode: SplitMode): string {
  const paid = paidNowOf(rows);
  if (paid.some((p) => !(toCents(p.amount) > 0))) return 'Escribe cantidades mayores que cero.';
  const left = leftToPay(rows, owed);
  if (mode === 'partial') {
    return left > 0 ? '' : 'Si paga todo, elige cómo paga en lugar de «Pendiente de pago».';
  }
  if (!paid.length) return 'Escribe cuánto se paga con cada forma.';
  return left === 0 ? '' : left > 0 ? 'Todavía falta dinero.' : 'Las cantidades pasan del total.';
}

let nextId = 0;

/** Amounts paid with several methods at once, or a part paid now of what is left pending. */
@Component({
  selector: 'app-split-payment',
  imports: [CurrencyPipe, IconButton],
  templateUrl: './split-payment.html',
  styleUrl: './split-payment.scss',
})
export class SplitPayment {
  /** What is to be paid. */
  readonly owed = input.required<number>();
  readonly mode = input.required<SplitMode>();
  readonly rows = model.required<PaymentRow[]>();

  protected readonly id = `split-payment-${nextId++}`;
  protected readonly methods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly entered = computed(() => paidNowOf(this.rows()).length > 0);
  protected readonly left = computed(() => leftToPay(this.rows(), this.owed()));
  protected readonly problem = computed(() =>
    this.mode() === 'partial' && !this.entered()
      ? ''
      : splitProblem(this.rows(), this.owed(), this.mode()),
  );

  protected setMethod(index: number, paymentMethod: string): void {
    this.change(index, { paymentMethod: paymentMethod as PaymentMethod });
  }

  protected setAmount(index: number, amount: number): void {
    this.change(index, { amount });
  }

  /** Puts in this row what is still missing. */
  protected fill(index: number): void {
    const others = this.rows().filter((_, i) => i !== index);
    this.change(index, { amount: leftToPay(others, this.owed()) });
  }

  protected add(): void {
    const used = new Set(this.rows().map((r) => r.paymentMethod));
    const paymentMethod = this.methods.find(([m]) => !used.has(m))?.[0] ?? 'cash';
    this.rows.update((rows) => [...rows, { paymentMethod, amount: Number.NaN }]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected methodName(method: PaymentMethod): string {
    return PAYMENT_METHODS[method];
  }

  protected isNumber(value: number): boolean {
    return !Number.isNaN(value);
  }

  private change(index: number, values: Partial<PaymentRow>): void {
    this.rows.update((rows) => rows.map((r, i) => (i === index ? { ...r, ...values } : r)));
  }
}
