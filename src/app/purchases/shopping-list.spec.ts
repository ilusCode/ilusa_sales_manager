import { Product } from '../inventory/product';
import { shoppingItem } from './shopping-list.service';

const product = (stock: number, minStock: number) => ({ stock, minStock }) as Product;

describe('shoppingItem', () => {
  it('suggests what the orders lack and what is needed to be above the minimum', () => {
    // 3 there, 6 asked for: 3 for the orders, and 2 to be left with more than 1.
    expect(shoppingItem(product(3, 1), 6)).toMatchObject({ forOrders: 3, low: true, suggested: 5 });
    expect(shoppingItem(product(1, 1), 0)).toMatchObject({ forOrders: 0, low: true, suggested: 1 });
    expect(shoppingItem(product(0, 0), 0)).toMatchObject({ low: true, suggested: 1 });
    expect(shoppingItem(product(5, 1), 2)).toMatchObject({
      forOrders: 0,
      low: false,
      suggested: 0,
    });
    expect(shoppingItem(product(-2, 0), 1)).toMatchObject({ forOrders: 1, suggested: 2 });
  });
});
